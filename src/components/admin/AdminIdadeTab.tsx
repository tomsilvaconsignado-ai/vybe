// Verificação de idade: só o superadmin vê as fotos (links de 5 minutos), informa a data de
// nascimento do documento e aprova ou recusa. As fotos são apagadas logo depois da decisão.
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { decidirPedido, linksDasFotos, pedidosPendentes, type PedidoIdade } from '../../lib/verificacaoIdade';
import { datasConferem, idadeEm, resumoDaTriagem } from '../../lib/idade';
import { askConfirm, askText, notify } from '../common/Feedback';

const data = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export const AdminIdadeTab: React.FC = () => {
  const [pedidos, setPedidos] = useState<PedidoIdade[] | null>(null);
  const [aberto, setAberto] = useState<PedidoIdade | null>(null);
  const [fotos, setFotos] = useState<{ doc: string | null; selfie: string | null } | null>(null);
  const [nascimento, setNascimento] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = () => { pedidosPendentes().then(setPedidos); };
  useEffect(carregar, []);

  const abrir = async (p: PedidoIdade) => {
    setAberto(p);
    setNascimento('');
    setFotos(null);
    setFotos(await linksDasFotos(p));
  };

  const idade = nascimento ? idadeEm(nascimento) : null;
  const confere = nascimento && aberto ? datasConferem(nascimento, aberto.nascimento_cadastro) : null;

  const concluir = async (aprovar: boolean) => {
    if (!aberto) return;
    let motivo: string | null = null;
    if (aprovar) {
      if (!(await askConfirm({ title: 'Aprovar verificação?', message: `@${aberto.username} terá a videochamada liberada. As fotos serão apagadas.`, confirmLabel: 'Aprovar' }))) return;
    } else {
      motivo = await askText({ title: 'Motivo da recusa', message: 'A pessoa vai ler este texto.', placeholder: 'Ex.: documento ilegível', confirmLabel: 'Recusar', danger: true });
      if (!motivo?.trim()) return;
    }
    setSalvando(true);
    const erro = await decidirPedido(aberto.id, aprovar, aprovar ? nascimento : null, motivo);
    setSalvando(false);
    if (erro) { notify(erro); return; }
    notify(aprovar ? 'Verificação aprovada. As fotos foram apagadas.' : 'Verificação recusada. As fotos foram apagadas.');
    setAberto(null);
    setFotos(null);
    carregar();
  };

  if (pedidos === null) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 text-zinc-500 animate-spin" /></div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-white flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" />Verificação de idade</h2>
        <p className="text-xs text-zinc-400">Exigida só para a videochamada. Confira se o rosto da selfie é o do documento e se a pessoa tem 18 anos ou mais. Toda decisão fica na auditoria.</p>
      </div>

      {pedidos.length === 0 && !aberto && (
        <p className="p-6 text-center text-sm text-zinc-400 bg-painel border border-purple-900/30 rounded-2xl">Nenhum pedido esperando análise.</p>
      )}

      {!aberto && pedidos.length > 0 && (
        <ul className="bg-painel border border-purple-900/30 rounded-2xl divide-y divide-white/[0.06]">
          {pedidos.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => abrir(p)} className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-white/[0.03] cursor-pointer">
                {p.avatar_url ? <img src={p.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" /> : <span className="w-10 h-10 rounded-full bg-zinc-800" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-white truncate">{p.display_name} <span className="text-zinc-500 font-normal">@{p.username}</span></span>
                  <span className="block text-xs text-zinc-400">Enviado em {data(p.enviado_em)}{p.tentativas > 1 ? `, ${p.tentativas}º pedido` : ''}</span>
                </span>
                <span className="text-xs font-semibold text-fuchsia-300">Analisar</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {aberto && (
        <div className="p-4 bg-painel border border-purple-900/30 rounded-2xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-white">{aberto.display_name} <span className="text-zinc-500 font-normal">@{aberto.username}</span></p>
            <button type="button" onClick={() => { setAberto(null); setFotos(null); }} className="text-xs text-zinc-400 hover:text-white cursor-pointer">Voltar à lista</button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {(['doc', 'selfie'] as const).map(k => (
              <figure key={k} className="space-y-1">
                <figcaption className="text-xs text-zinc-400">{k === 'doc' ? 'Documento' : 'Selfie com o documento'}</figcaption>
                {fotos?.[k]
                  ? <a href={fotos[k]!} target="_blank" rel="noreferrer"><img src={fotos[k]!} alt={k === 'doc' ? 'Documento' : 'Selfie'} className="w-full max-h-[50vh] object-contain rounded-xl bg-black" /></a>
                  : <div className="h-48 rounded-xl bg-black/40 flex items-center justify-center text-xs text-zinc-500">{fotos ? 'Foto indisponível' : <Loader2 className="w-5 h-5 animate-spin" />}</div>}
              </figure>
            ))}
          </div>

          <div className="text-xs text-zinc-300 space-y-1">
            <p className="font-semibold text-zinc-200">Checagem automática (só uma dica)</p>
            {resumoDaTriagem(aberto.triagem).map(l => <p key={l} className={l.startsWith('Atenção') ? 'text-amber-300' : ''}>{l}</p>)}
            <p>Data de nascimento no cadastro: {aberto.nascimento_cadastro ? dataCurta(aberto.nascimento_cadastro) : 'não informada'}.</p>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-zinc-200">Data de nascimento no documento</span>
            <input type="date" value={nascimento} onChange={e => setNascimento(e.target.value)} max={new Date().toISOString().slice(0, 10)}
              className="w-full px-3 py-2 bg-zinc-900/80 border border-purple-900/30 rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-purple-500" />
          </label>
          {idade !== null && (
            <p className={`text-xs flex items-center gap-1.5 ${idade >= 18 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {idade >= 18 ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
              {idade} anos{idade < 18 ? ': menor de idade, recuse o pedido.' : '.'}
            </p>
          )}
          {confere === false && (
            <p className="text-xs text-amber-300 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" />A data do documento é diferente da informada no cadastro. Confira com atenção.</p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={salvando} onClick={() => concluir(false)} className="py-2.5 rounded-xl text-sm font-semibold text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer">Recusar</button>
            <button type="button" disabled={salvando || idade === null || idade < 18} onClick={() => concluir(true)} className="py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 cursor-pointer">Aprovar</button>
          </div>
        </div>
      )}
    </div>
  );
};
