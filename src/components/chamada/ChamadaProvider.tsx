// Videochamada: toque de quem recebe, chamada em andamento e fim. Uma chamada por vez.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { supabase } from '../../lib/supabase';
import { TOQUE_MS, tocouDemais, type FimDaChamada } from '../../lib/chamada';
import {
  chamadaTocandoParaMim, encerrarChamada, iniciarChamada, Ligacao, ouvirChamada, ouvirMinhasChamadas,
  possoVideochamar, responderChamada, type Chamada
} from '../../lib/videochamada';
import { askConfirm, notify } from '../common/Feedback';
import { TelaDaChamada } from './TelaDaChamada';
import { ChamadaRecebida } from './ChamadaRecebida';

export interface Pessoa { id: string; displayName: string; username: string; avatarUrl?: string | null }
export type Fase = 'tocando' | 'conectando' | 'ao_vivo' | 'fim';
export interface ChamadaAtual { id: string; outro: Pessoa; liguei: boolean; fase: Fase; fim?: FimDaChamada; aoVivoDesde?: number }

const Contexto = createContext<{ ligar: (p: Pessoa) => void; emChamada: boolean }>({ ligar: () => {}, emChamada: false });
export const useChamada = () => useContext(Contexto);

async function pessoaDe(id: string): Promise<Pessoa> {
  const { data } = await supabase.from('profiles').select('id, username, display_name, avatar_url').eq('id', id).maybeSingle();
  return { id, username: data?.username ?? '', displayName: data?.display_name ?? 'Alguém', avatarUrl: data?.avatar_url ?? null };
}

async function abrirCameraEMicrofone(frontal = true): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: { facingMode: frontal ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
  });
}

export const ChamadaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isLoggedIn, setActiveTab, setReportModalTarget } = useApp();
  const eu = isLoggedIn ? currentUser.id : '';
  const [atual, setAtual] = useState<ChamadaAtual | null>(null);
  const [recebendo, setRecebendo] = useState<{ chamada: Chamada; pessoa: Pessoa } | null>(null);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remoto, setRemoto] = useState<MediaStream | null>(null);
  const [frontal, setFrontal] = useState(true);
  const ligacao = useRef<Ligacao | null>(null);
  const pararDeOuvir = useRef<(() => void) | null>(null);
  const relogioToque = useRef<number | null>(null);
  const atualRef = useRef<ChamadaAtual | null>(null);
  atualRef.current = atual;

  const limpar = useCallback(() => {
    ligacao.current?.fechar();
    ligacao.current = null;
    pararDeOuvir.current?.();
    pararDeOuvir.current = null;
    if (relogioToque.current) window.clearTimeout(relogioToque.current);
    relogioToque.current = null;
    setLocal(l => { l?.getTracks().forEach(t => t.stop()); return null; });
    setRemoto(null);
  }, []);

  // mostra o motivo do fim por alguns segundos e fecha a tela
  const terminar = useCallback((fim: FimDaChamada) => {
    limpar();
    setAtual(a => (a ? { ...a, fase: 'fim', fim } : a));
    window.setTimeout(() => setAtual(a => (a?.fase === 'fim' ? null : a)), 2500);
  }, [limpar]);

  const acompanhar = useCallback((id: string) => {
    pararDeOuvir.current = ouvirChamada(id, c => {
      if (c.status === 'aceita') setAtual(a => (a && a.fase === 'tocando' ? { ...a, fase: 'conectando' } : a));
      else if (c.status !== 'chamando' && atualRef.current?.fase !== 'fim') terminar(c.status === 'recusada' ? 'recusada' : c.status === 'perdida' ? 'perdida' : 'encerrada');
    });
  }, [terminar]);

  const conectar = useCallback(async (id: string, liguei: boolean, midia: MediaStream) => {
    const l = new Ligacao(id, eu, liguei, {
      remoto: setRemoto,
      estado: s => {
        if (s === 'connected') setAtual(a => (a && a.fase !== 'fim' && a.fase !== 'ao_vivo' ? { ...a, fase: 'ao_vivo', aoVivoDesde: Date.now() } : a));
        if (s === 'failed') { encerrarChamada(id); terminar('falhou'); }
      }
    });
    ligacao.current = l;
    await l.comecar(midia);
  }, [eu, terminar]);

  const ligar = useCallback(async (p: Pessoa) => {
    if (atualRef.current) { notify('Você já está em uma chamada.'); return; }
    const motivo = await possoVideochamar(p.id);
    if (motivo) {
      if (motivo.includes('Verifique sua idade')) {
        if (await askConfirm({ title: 'Verifique sua idade', message: 'A videochamada é só para maiores de 18 anos com idade verificada. Quer verificar agora?', confirmLabel: 'Ir para Configurações' })) setActiveTab('settings');
      } else notify(motivo);
      return;
    }
    let midia: MediaStream;
    try { midia = await abrirCameraEMicrofone(true); } catch {
      notify('Permita o acesso à câmera e ao microfone no navegador para fazer a videochamada.');
      return;
    }
    const { id, erro } = await iniciarChamada(p.id);
    if (!id) { midia.getTracks().forEach(t => t.stop()); notify(erro ?? 'Não foi possível chamar agora.'); return; }
    setFrontal(true);
    setLocal(midia);
    setAtual({ id, outro: p, liguei: true, fase: 'tocando' });
    acompanhar(id);
    relogioToque.current = window.setTimeout(() => {
      if (atualRef.current?.id === id && atualRef.current.fase === 'tocando') { encerrarChamada(id); terminar('perdida'); }
    }, TOQUE_MS);
    conectar(id, true, midia).catch(() => { encerrarChamada(id); terminar('falhou'); });
  }, [acompanhar, conectar, setActiveTab, terminar]);

  const atender = useCallback(async () => {
    if (!recebendo) return;
    const { chamada, pessoa } = recebendo;
    setRecebendo(null);
    let midia: MediaStream;
    try { midia = await abrirCameraEMicrofone(true); } catch {
      await responderChamada(chamada.id, false);
      notify('Permita o acesso à câmera e ao microfone no navegador para atender.');
      return;
    }
    const erro = await responderChamada(chamada.id, true);
    if (erro) { midia.getTracks().forEach(t => t.stop()); notify(erro); return; }
    setFrontal(true);
    setLocal(midia);
    setAtual({ id: chamada.id, outro: pessoa, liguei: false, fase: 'conectando' });
    acompanhar(chamada.id);
    conectar(chamada.id, false, midia).catch(() => { encerrarChamada(chamada.id); terminar('falhou'); });
  }, [recebendo, acompanhar, conectar, terminar]);

  const recusar = useCallback(async () => {
    if (!recebendo) return;
    const id = recebendo.chamada.id;
    setRecebendo(null);
    await responderChamada(id, false);
  }, [recebendo]);

  const desligar = useCallback(async () => {
    const a = atualRef.current;
    if (!a || a.fase === 'fim') return;
    terminar(a.fase === 'tocando' && a.liguei ? 'cancelada' : 'encerrada');
    await encerrarChamada(a.id);
  }, [terminar]);

  const trocarCamera = useCallback(async () => {
    if (!local) return;
    try {
      const nova = await navigator.mediaDevices.getUserMedia({ video: { facingMode: frontal ? 'environment' : 'user' } });
      const trilha = nova.getVideoTracks()[0];
      await ligacao.current?.trocarVideo(trilha);
      local.getVideoTracks().forEach(t => { t.stop(); local.removeTrack(t); });
      local.addTrack(trilha);
      setLocal(new MediaStream(local.getTracks()));
      setFrontal(f => !f);
    } catch {
      notify('Não foi possível trocar de câmera neste aparelho.');
    }
  }, [local, frontal]);

  const denunciar = useCallback(async () => {
    const a = atualRef.current;
    if (!a) return;
    await desligar();
    setAtual(null);
    setReportModalTarget({ targetType: 'profile', targetId: a.outro.id, reportedUserId: a.outro.id, reportedUserName: a.outro.username });
  }, [desligar, setReportModalTarget]);

  // chamadas chegando para mim
  useEffect(() => {
    if (!eu) return;
    const mostrar = async (c: Chamada) => {
      if (atualRef.current || c.status !== 'chamando' || tocouDemais(c.created_at)) return;
      setRecebendo({ chamada: c, pessoa: await pessoaDe(c.caller_id) });
    };
    chamadaTocandoParaMim(eu).then(c => { if (c) mostrar(c); });
    return ouvirMinhasChamadas(eu, mostrar);
  }, [eu]);

  // quem ligou desistiu, ou o toque acabou
  useEffect(() => {
    if (!recebendo) return;
    const id = recebendo.chamada.id;
    const parar = ouvirChamada(id, c => { if (c.status !== 'chamando') setRecebendo(r => (r?.chamada.id === id ? null : r)); });
    const restante = TOQUE_MS - (Date.now() - new Date(recebendo.chamada.created_at).getTime());
    const t = window.setTimeout(() => setRecebendo(r => (r?.chamada.id === id ? null : r)), Math.max(0, restante));
    return () => { parar(); window.clearTimeout(t); };
  }, [recebendo]);

  // fechou a aba ou saiu da conta: desliga
  useEffect(() => {
    const sair = () => { const a = atualRef.current; if (a && a.fase !== 'fim') encerrarChamada(a.id); };
    window.addEventListener('pagehide', sair);
    return () => window.removeEventListener('pagehide', sair);
  }, []);
  useEffect(() => { if (!eu && atualRef.current) { limpar(); setAtual(null); } }, [eu, limpar]);

  return (
    <Contexto.Provider value={{ ligar, emChamada: !!atual }}>
      {children}
      {recebendo && !atual && <ChamadaRecebida pessoa={recebendo.pessoa} onAtender={atender} onRecusar={recusar} />}
      {atual && (
        <TelaDaChamada
          chamada={atual} local={local} remoto={remoto}
          onDesligar={desligar} onTrocarCamera={trocarCamera} onDenunciar={denunciar}
        />
      )}
    </Contexto.Provider>
  );
};
