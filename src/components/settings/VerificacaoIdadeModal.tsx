// Verificação de idade (exigida só para a videochamada): termo, foto do documento, selfie ao vivo
// segurando o documento, checagem automática no aparelho e envio para análise humana.
import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, FileImage, Loader2, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { enviarVerificacao } from '../../lib/verificacaoIdade';
import { preCarregarTriagem, triar } from '../../lib/triagemRosto';

type Passo = 'termo' | 'documento' | 'selfie' | 'enviando' | 'pronto';

/** Redesenha a foto (no máximo 2000 px, JPEG): arquivo leve e sem metadados */
async function reduzir(origem: Blob, nome: string): Promise<File> {
  const bitmap = await createImageBitmap(origem);
  const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Não foi possível processar a foto.');
  return new File([blob], nome, { type: 'image/jpeg' });
}

export const VerificacaoIdadeModal: React.FC<{ onClose: () => void; onEnviado: () => void }> = ({ onClose, onEnviado }) => {
  const { currentUser } = useApp();
  const [passo, setPasso] = useState<Passo>('termo');
  const [aceite, setAceite] = useState(false);
  const [documento, setDocumento] = useState<File | null>(null);
  const [docPrevia, setDocPrevia] = useState<string | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [selfiePrevia, setSelfiePrevia] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [camAtiva, setCamAtiva] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const fluxo = useRef<MediaStream | null>(null);

  const desligarCamera = () => {
    fluxo.current?.getTracks().forEach(t => t.stop());
    fluxo.current = null;
    setCamAtiva(false);
  };
  useEffect(() => () => desligarCamera(), []);
  useEffect(() => () => { if (docPrevia) URL.revokeObjectURL(docPrevia); }, [docPrevia]);
  useEffect(() => () => { if (selfiePrevia) URL.revokeObjectURL(selfiePrevia); }, [selfiePrevia]);

  const escolherDocumento = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const pronto = await reduzir(f, 'documento.jpg');
      setDocumento(pronto);
      setDocPrevia(URL.createObjectURL(pronto));
      setErro(null);
    } catch {
      setErro('Não conseguimos abrir essa foto. Tente tirar outra.');
    }
  };

  const ligarCamera = async () => {
    setErro(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false });
      fluxo.current = s;
      setCamAtiva(true);
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); } });
    } catch {
      setErro('Não foi possível abrir a câmera. Permita o acesso à câmera no navegador e tente de novo.');
    }
  };

  const fotografar = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', 0.9));
    desligarCamera();
    if (!blob) return;
    const f = await reduzir(blob, 'selfie.jpg');
    setSelfie(f);
    setSelfiePrevia(URL.createObjectURL(f));
  };

  const enviar = async () => {
    if (!documento || !selfie) return;
    setPasso('enviando');
    setErro(null);
    const triagem = await triar(documento, selfie, true);
    const falha = await enviarVerificacao(currentUser.id, documento, selfie, triagem);
    if (falha) {
      setErro(falha);
      setPasso('selfie');
      return;
    }
    setPasso('pronto');
    onEnviado();
  };

  const botao = 'w-full py-3 rounded-xl font-bold text-sm text-white fundo-neon disabled:opacity-50 cursor-pointer';
  const secundario = 'w-full py-2.5 rounded-xl text-sm font-semibold text-zinc-300 bg-white/[0.06] hover:bg-white/[0.1] cursor-pointer';

  return (
    <div className="modal-overlay fixed inset-0 z-[80] bg-black/90 backdrop-blur-md flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-idade">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-painel border border-purple-800/40 rounded-3xl p-5 space-y-4 relative">
        {passo !== 'enviando' && (
          <button type="button" onClick={() => { desligarCamera(); onClose(); }} className="absolute top-4 right-4 text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        )}
        <div className="pr-8">
          <h3 id="titulo-idade" className="text-lg font-bold text-white">Verificar minha idade</h3>
          <p className="text-xs text-zinc-400">Exigido só para usar a videochamada.</p>
        </div>

        {passo === 'termo' && (
          <>
            <ul className="space-y-2.5 text-[13px] text-zinc-300 leading-snug">
              <li className="flex gap-2.5"><FileImage className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />Você envia uma foto de um documento oficial com foto (RG, CNH ou passaporte).</li>
              <li className="flex gap-2.5"><Camera className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />Depois tira uma selfie pela câmera, ao vivo, segurando o mesmo documento.</li>
              <li className="flex gap-2.5"><ShieldCheck className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />Nosso sistema de verificação confere as fotos com segurança. Elas não ficam visíveis para outros membros, e nada aparece no seu perfil.</li>
              <li className="flex gap-2.5"><CheckCircle2 className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />As fotos são apagadas assim que a análise termina, ou em 30 dias se ela não acontecer. Guardamos só que sua idade foi verificada e quando.</li>
            </ul>
            <label className="flex gap-3 items-start p-3 rounded-2xl border border-white/[0.08] cursor-pointer">
              <input type="checkbox" checked={aceite} onChange={e => setAceite(e.target.checked)} className="mt-0.5 w-4 h-4 accent-fuchsia-500 shrink-0" />
              <span className="text-[12px] text-zinc-300 leading-snug">
                Autorizo o Vybelog a usar estas imagens, que incluem dados biométricos, só para confirmar que tenho 18 anos ou mais,
                como exige a lei (LGPD, art. 11, e Lei 15.211/2025). Posso pedir a exclusão a qualquer momento.
              </span>
            </label>
            <button type="button" disabled={!aceite} onClick={() => { preCarregarTriagem(); setPasso('documento'); }} className={botao}>Começar</button>
          </>
        )}

        {passo === 'documento' && (
          <>
            <p className="text-[13px] text-zinc-300">Foto da frente do documento, com a foto e a data de nascimento bem legíveis, sem reflexo.</p>
            {docPrevia ? (
              <img src={docPrevia} alt="Prévia do documento" className="w-full max-h-[40vh] object-contain rounded-2xl bg-black" />
            ) : (
              <div className="h-40 rounded-2xl border-2 border-dashed border-purple-700/50 flex items-center justify-center text-purple-200">
                <FileImage className="w-8 h-8" />
              </div>
            )}
            <label className={secundario + ' flex items-center justify-center gap-2'}>
              <Camera className="w-4 h-4" />
              {docPrevia ? 'Tirar outra foto' : 'Fotografar o documento'}
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={escolherDocumento} />
            </label>
            {erro && <p className="text-[13px] text-rose-300" role="alert">{erro}</p>}
            <button type="button" disabled={!documento} onClick={() => { setErro(null); setPasso('selfie'); }} className={botao}>Continuar</button>
          </>
        )}

        {passo === 'selfie' && (
          <>
            <p className="text-[13px] text-zinc-300">Segure o documento ao lado do rosto, com o rosto inteiro e a foto do documento visíveis.</p>
            {selfiePrevia ? (
              <img src={selfiePrevia} alt="Prévia da selfie" className="w-full max-h-[45vh] object-contain rounded-2xl bg-black" />
            ) : camAtiva ? (
              <video ref={video} playsInline muted className="w-full max-h-[45vh] rounded-2xl bg-black object-contain -scale-x-100" />
            ) : (
              <div className="h-40 rounded-2xl border-2 border-dashed border-purple-700/50 flex items-center justify-center text-purple-200">
                <Camera className="w-8 h-8" />
              </div>
            )}
            {erro && <p className="text-[13px] text-rose-300" role="alert">{erro}</p>}
            {selfiePrevia ? (
              <>
                <button type="button" onClick={() => { setSelfie(null); setSelfiePrevia(null); ligarCamera(); }} className={secundario + ' flex items-center justify-center gap-2'}>
                  <RotateCcw className="w-4 h-4" />Tirar de novo
                </button>
                <button type="button" onClick={enviar} className={botao}>Enviar para análise</button>
              </>
            ) : camAtiva ? (
              <button type="button" onClick={fotografar} className={botao}>Tirar foto</button>
            ) : (
              <button type="button" onClick={ligarCamera} className={botao}>Abrir a câmera</button>
            )}
            <button type="button" onClick={() => { desligarCamera(); setPasso('documento'); }} className="w-full text-[13px] text-zinc-400 hover:text-white cursor-pointer">Voltar ao documento</button>
          </>
        )}

        {passo === 'enviando' && (
          <div className="py-10 flex flex-col items-center gap-3 text-center" aria-live="polite">
            <Loader2 className="w-8 h-8 text-fuchsia-300 animate-spin" />
            <p className="text-sm text-zinc-200">Conferindo e enviando as fotos…</p>
            <p className="text-xs text-zinc-500">Pode levar até 30 segundos.</p>
          </div>
        )}

        {passo === 'pronto' && (
          <div className="py-6 flex flex-col items-center gap-3 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            <p className="text-base font-bold text-white">Pedido enviado</p>
            <p className="text-[13px] text-zinc-300">Suas fotos estão em verificação. Você recebe um aviso quando terminar.</p>
            <button type="button" onClick={onClose} className={botao}>Fechar</button>
          </div>
        )}
      </div>
    </div>
  );
};
