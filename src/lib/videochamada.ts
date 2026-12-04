// Videochamada aparelho a aparelho (WebRTC). O Supabase só repassa os sinais de apresentação
// (tabela chamada_sinais, protegida por RLS); áudio e vídeo vão direto entre os dois, criptografados.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { servidoresIce } from './chamada';

export interface Chamada {
  id: string; caller_id: string; callee_id: string;
  status: 'chamando' | 'aceita' | 'recusada' | 'perdida' | 'encerrada' | 'cancelada';
  created_at: string; atendida_em: string | null;
}

export async function possoVideochamar(outro: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('posso_videochamar', { p_outro: outro });
  if (error) return 'Não foi possível verificar agora. Tente de novo.';
  return (data as string | null) ?? null;
}

export async function iniciarChamada(outro: string): Promise<{ id: string | null; erro: string | null }> {
  const { data, error } = await supabase.rpc('chamada_iniciar', { p_outro: outro });
  return error ? { id: null, erro: error.message } : { id: data as string, erro: null };
}

export async function responderChamada(id: string, aceitar: boolean): Promise<string | null> {
  const { error } = await supabase.rpc('chamada_responder', { p_id: id, p_aceitar: aceitar });
  return error?.message ?? null;
}

export async function encerrarChamada(id: string): Promise<void> {
  await supabase.rpc('chamada_encerrar', { p_id: id });
}

/** Chamada tocando para mim agora (ao abrir o app no meio do toque) */
export async function chamadaTocandoParaMim(eu: string): Promise<Chamada | null> {
  const { data } = await supabase.from('chamadas').select('*')
    .eq('callee_id', eu).eq('status', 'chamando').order('created_at', { ascending: false }).limit(1);
  return (data?.[0] as Chamada | undefined) ?? null;
}

export function ouvirMinhasChamadas(eu: string, aoChegar: (c: Chamada) => void): () => void {
  const canal = supabase.channel(`chamadas-${eu}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chamadas', filter: `callee_id=eq.${eu}` },
      p => aoChegar(p.new as Chamada))
    .subscribe();
  return () => { supabase.removeChannel(canal); };
}

export function ouvirChamada(id: string, aoMudar: (c: Chamada) => void): () => void {
  const canal = supabase.channel(`chamada-${id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chamadas', filter: `id=eq.${id}` },
      p => aoMudar(p.new as Chamada))
    .subscribe();
  return () => { supabase.removeChannel(canal); };
}

interface Sinal { id: string; tipo: 'offer' | 'answer' | 'ice'; dados: Record<string, unknown> }

/** Uma ligação: cuida da conexão entre os aparelhos e da troca de sinais. */
export class Ligacao {
  private pc: RTCPeerConnection;
  private canal: RealtimeChannel | null = null;
  private vistos = new Set<string>();
  private iceEmEspera: RTCIceCandidateInit[] = [];
  private fila: Promise<void> = Promise.resolve();
  private fechada = false;

  constructor(
    private chamadaId: string,
    private eu: string,
    private liguei: boolean,
    private ao: { remoto: (s: MediaStream) => void; estado: (s: RTCPeerConnectionState) => void }
  ) {
    this.pc = new RTCPeerConnection({ iceServers: servidoresIce(import.meta.env as Record<string, string | undefined>) });
    this.pc.ontrack = e => { if (e.streams[0]) this.ao.remoto(e.streams[0]); };
    this.pc.onicecandidate = e => { if (e.candidate) this.enviar('ice', e.candidate.toJSON() as Record<string, unknown>); };
    this.pc.onconnectionstatechange = () => this.ao.estado(this.pc.connectionState);
  }

  async comecar(local: MediaStream) {
    local.getTracks().forEach(t => this.pc.addTrack(t, local));
    await new Promise<void>(pronto => {
      this.canal = supabase.channel(`sinais-${this.chamadaId}-${this.eu}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chamada_sinais', filter: `chamada_id=eq.${this.chamadaId}` },
          p => { const s = p.new as Sinal & { de: string }; if (s.de !== this.eu) this.receber(s); })
        .subscribe(st => { if (st === 'SUBSCRIBED') pronto(); });
      setTimeout(pronto, 5000);
    });
    // sinais que chegaram antes de começar a ouvir (ex.: a oferta enviada enquanto tocava)
    const { data } = await supabase.from('chamada_sinais').select('id, tipo, dados')
      .eq('chamada_id', this.chamadaId).order('created_at');
    (data as Sinal[] | null)?.forEach(s => this.receber(s));

    if (this.liguei) {
      const oferta = await this.pc.createOffer();
      await this.pc.setLocalDescription(oferta);
      await this.enviar('offer', { type: oferta.type, sdp: oferta.sdp });
    }
  }

  /** Troca a câmera (frontal/traseira) sem derrubar a chamada */
  async trocarVideo(trilha: MediaStreamTrack) {
    const envio = this.pc.getSenders().find(s => s.track?.kind === 'video');
    await envio?.replaceTrack(trilha);
  }

  fechar() {
    if (this.fechada) return;
    this.fechada = true;
    if (this.canal) supabase.removeChannel(this.canal);
    this.pc.close();
  }

  private async enviar(tipo: Sinal['tipo'], dados: Record<string, unknown>) {
    if (this.fechada) return;
    await supabase.from('chamada_sinais').insert({ chamada_id: this.chamadaId, de: this.eu, tipo, dados });
  }

  // um sinal de cada vez, na ordem em que chegaram
  private receber(s: Sinal) {
    if (this.vistos.has(s.id)) return;
    this.vistos.add(s.id);
    this.fila = this.fila.then(() => this.tratar(s)).catch(() => {});
  }

  private async tratar(s: Sinal) {
    if (this.fechada) return;
    if (s.tipo === 'ice') {
      const c = s.dados as RTCIceCandidateInit;
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(c);
      else this.iceEmEspera.push(c);
      return;
    }
    if (s.tipo === 'offer' && !this.liguei && !this.pc.remoteDescription) {
      await this.pc.setRemoteDescription(s.dados as unknown as RTCSessionDescriptionInit);
      const resposta = await this.pc.createAnswer();
      await this.pc.setLocalDescription(resposta);
      await this.enviar('answer', { type: resposta.type, sdp: resposta.sdp });
    } else if (s.tipo === 'answer' && this.liguei && !this.pc.remoteDescription) {
      await this.pc.setRemoteDescription(s.dados as unknown as RTCSessionDescriptionInit);
    } else {
      return;
    }
    for (const c of this.iceEmEspera.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
  }
}
