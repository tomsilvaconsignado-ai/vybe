import React, { useSyncExternalStore } from 'react';
import { assinarRestricao, servicoRestrito } from '../../lib/restricao';

/** Aviso em tela cheia quando o servidor está bloqueado (resposta 402), no lugar de erros soltos. */
export const ServicoIndisponivel: React.FC = () => {
  const restrito = useSyncExternalStore(assinarRestricao, servicoRestrito);
  if (!restrito) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-fundo flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="vy-indisponivel">
      <div className="max-w-md w-full bg-painel border border-purple-800/40 rounded-3xl p-8 text-center space-y-4">
        <h2 id="vy-indisponivel" className="text-xl font-bold text-white">O Vybelog está temporariamente indisponível</h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          Atingimos o limite do nosso servidor neste período e estamos trabalhando para voltar.
          Não é preciso criar outra conta nem trocar a senha. Tente novamente mais tarde.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-fuchsia-600 via-pink-600 to-orange-600 cursor-pointer"
        >
          Tentar de novo
        </button>
      </div>
    </div>
  );
};
