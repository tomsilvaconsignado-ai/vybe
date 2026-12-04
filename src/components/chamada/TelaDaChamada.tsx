// Tela cheia da chamada: vídeo da outra pessoa, o seu no canto e os controles. Nada é gravado.
import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, ShieldAlert, SwitchCamera, Video, VideoOff } from 'lucide-react';
import { duracaoDaChamada, textoDoFim } from '../../lib/chamada';
import type { ChamadaAtual } from './ChamadaProvider';

const Video_: React.FC<{ fluxo: MediaStream | null; mudo?: boolean; className: string }> = ({ fluxo, mudo, className }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current && ref.current.srcObject !== fluxo) ref.current.srcObject = fluxo; }, [fluxo]);
  return <video ref={ref} autoPlay playsInline muted={mudo} className={className} />;
};

export const TelaDaChamada: React.FC<{
  chamada: ChamadaAtual; local: MediaStream | null; remoto: MediaStream | null;
  onDesligar: () => void; onTrocarCamera: () => void; onDenunciar: () => void;
}> = ({ chamada, local, remoto, onDesligar, onTrocarCamera, onDenunciar }) => {
  const [micLigado, setMicLigado] = useState(true);
  const [camLigada, setCamLigada] = useState(true);
  const [, setTique] = useState(0);
  const [variasCameras, setVariasCameras] = useState(false);

  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices?.().then(d => setVariasCameras(d.filter(x => x.kind === 'videoinput').length > 1)).catch(() => {});
  }, []);
  useEffect(() => {
    if (chamada.fase !== 'ao_vivo') return;
    const t = window.setInterval(() => setTique(n => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [chamada.fase]);
  useEffect(() => { local?.getAudioTracks().forEach(t => { t.enabled = micLigado; }); }, [local, micLigado]);
  useEffect(() => { local?.getVideoTracks().forEach(t => { t.enabled = camLigada; }); }, [local, camLigada]);

  const situacao =
    chamada.fase === 'fim' ? textoDoFim(chamada.fim ?? 'encerrada', chamada.liguei)
    : chamada.fase === 'tocando' ? 'Chamando…'
    : chamada.fase === 'conectando' ? 'Conectando…'
    : duracaoDaChamada((Date.now() - (chamada.aoVivoDesde ?? Date.now())) / 1000);

  const botao = 'w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-colors';
  const ativo = chamada.fase !== 'fim';

  return (
    <div className="fixed inset-0 z-[90] bg-black text-white" role="dialog" aria-modal="true" aria-label={`Videochamada com ${chamada.outro.displayName}`}>
      {remoto && chamada.fase === 'ao_vivo'
        ? <Video_ fluxo={remoto} className="absolute inset-0 w-full h-full object-cover" />
        : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            {chamada.outro.avatarUrl
              ? <img src={chamada.outro.avatarUrl} alt="" className="w-28 h-28 rounded-full object-cover" />
              : <span className="w-28 h-28 rounded-full fundo-neon flex items-center justify-center text-4xl font-bold">{chamada.outro.displayName.charAt(0)}</span>}
          </div>
        )}

      <div className="absolute top-0 inset-x-0 p-4 pt-[max(1rem,env(safe-area-inset-top))] bg-gradient-to-b from-black/70 to-transparent flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-bold truncate">{chamada.outro.displayName}</p>
          <p className="text-sm text-zinc-300" aria-live="polite">{situacao}</p>
        </div>
        {ativo && (
          <button type="button" onClick={onDenunciar} className="h-9 px-3 rounded-full bg-black/50 text-xs font-semibold text-rose-200 flex items-center gap-1.5 cursor-pointer" title="Desliga e abre a denúncia">
            <ShieldAlert className="w-4 h-4" />Denunciar
          </button>
        )}
      </div>

      {local && ativo && (
        <Video_ fluxo={local} mudo className={`absolute right-4 bottom-32 w-28 sm:w-40 aspect-[3/4] object-cover rounded-2xl border border-white/20 shadow-xl -scale-x-100 ${camLigada ? '' : 'opacity-0'}`} />
      )}

      {ativo && (
        <div className="absolute bottom-0 inset-x-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/80 to-transparent flex items-center justify-center gap-4">
          <button type="button" onClick={() => setMicLigado(v => !v)} className={`${botao} ${micLigado ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-black'}`} aria-label={micLigado ? 'Desligar microfone' : 'Ligar microfone'} aria-pressed={!micLigado}>
            {micLigado ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
          </button>
          <button type="button" onClick={() => setCamLigada(v => !v)} className={`${botao} ${camLigada ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-black'}`} aria-label={camLigada ? 'Desligar câmera' : 'Ligar câmera'} aria-pressed={!camLigada}>
            {camLigada ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
          </button>
          {variasCameras && (
            <button type="button" onClick={onTrocarCamera} className={`${botao} bg-white/15 hover:bg-white/25`} aria-label="Trocar de câmera">
              <SwitchCamera className="w-6 h-6" />
            </button>
          )}
          <button type="button" onClick={onDesligar} className={`${botao} bg-rose-600 hover:bg-rose-500`} aria-label="Desligar">
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
};
