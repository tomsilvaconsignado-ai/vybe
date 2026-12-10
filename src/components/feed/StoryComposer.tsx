import React, { useEffect, useState } from 'react';
import { X, Image, Users, Globe, BarChart3, MessageCircleQuestion } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { publishStory } from '../../lib/stories';
import { notify } from '../common/Feedback';
import { fitToFrame, FrameMode, MediaProcessingError } from '../../lib/media';
import { FrameModeToggle } from './FrameModeToggle';
import { AdesivoStory } from './AdesivoStory';
import { StorySticker } from '../../types';

import { erroDeTamanho } from '../../lib/limites';

const MAX_MB = 20;   // fotos; vídeos têm teto próprio em lib/limites

export const StoryComposer: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { currentUser, refreshStories } = useApp();
  const [source, setSource] = useState<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [frameMode, setFrameMode] = useState<FrameMode>('fill');
  const [framing, setFraming] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<'all' | 'connections'>('all');
  const [publishing, setPublishing] = useState(false);
  const [adesivo, setAdesivo] = useState<'nenhum' | 'enquete' | 'pergunta'>('nenhum');
  const [pergunta, setPergunta] = useState('');
  const [opcoes, setOpcoes] = useState<[string, string]>(['Sim', 'Não']);

  // adesivo pronto para publicar (sem texto não vale)
  const sticker: StorySticker | undefined =
    adesivo === 'enquete' && pergunta.trim() && opcoes[0].trim() && opcoes[1].trim()
      ? { tipo: 'enquete', pergunta: pergunta.trim(), opcoes: [opcoes[0].trim(), opcoes[1].trim()] }
      : adesivo === 'pergunta' && pergunta.trim() ? { tipo: 'pergunta', pergunta: pergunta.trim() } : undefined;
  const adesivoIncompleto = adesivo !== 'nenhum' && !sticker;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Fotos viram 1080x1920 já na prévia; vídeos vão como estão (o visualizador os encaixa em 9:16)
  useEffect(() => {
    if (!source) return;
    if (source.type.startsWith('video/')) {
      setFile(source);
      setPreview(URL.createObjectURL(source));
      return;
    }
    let cancelled = false;
    setFraming(true);
    fitToFrame(source, frameMode)
      .then(framed => {
        if (cancelled) return;
        setFile(framed);
        setPreview(URL.createObjectURL(framed));
      })
      .catch(err => {
        if (cancelled) return;
        notify(err instanceof MediaProcessingError ? err.message : 'Não foi possível processar a foto.');
      })
      .finally(() => { if (!cancelled) setFraming(false); });
    return () => { cancelled = true; };
  }, [source, frameMode]);

  const handlePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const grande = erroDeTamanho(picked, MAX_MB);
    if (grande) {
      notify(grande);
      return;
    }
    setSource(picked);
  };

  const handlePublish = async () => {
    if (!file) return;
    setPublishing(true);
    const error = await publishStory(currentUser.id, file, caption, audience, sticker);
    setPublishing(false);
    if (error) {
      notify(`Não foi possível publicar: ${error}`);
      return;
    }
    await refreshStories();
    onClose();
  };

  return (
    <div className="modal-overlay fixed inset-0 z-[70] bg-black/90 backdrop-blur-md flex items-start justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-sm my-auto bg-painel border border-purple-800/40 rounded-3xl p-5 space-y-4 relative">
        <button type="button" onClick={onClose} className="absolute top-4 right-4 text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar">
          <X className="w-5 h-5" />
        </button>
        <div>
          <h3 className="text-lg font-bold text-white">Novo story</h3>
          <p className="text-xs text-zinc-400">Some automaticamente em 24 horas.</p>
        </div>

        {preview ? (
          <div className="relative h-[50vh] aspect-[9/16] mx-auto rounded-2xl overflow-hidden bg-black">
            {file?.type.startsWith('video/') ? (
              <video src={preview} className="w-full h-full object-contain" autoPlay muted loop playsInline />
            ) : (
              <img src={preview} alt="Prévia" className={`w-full h-full object-cover ${framing ? 'opacity-50' : ''}`} />
            )}
            {adesivo !== 'nenhum' && (
              <div className="absolute inset-x-0 top-[48%] flex justify-center pointer-events-none scale-[0.8]">
                <AdesivoStory previa sticker={sticker ?? (adesivo === 'enquete'
                  ? { tipo: 'enquete', pergunta: pergunta || 'Sua pergunta', opcoes: [opcoes[0] || 'Opção 1', opcoes[1] || 'Opção 2'] }
                  : { tipo: 'pergunta', pergunta: pergunta || 'Me faça uma pergunta' })} />
              </div>
            )}
            <label className="absolute bottom-2 right-2 px-3 py-1.5 rounded-full bg-black/70 text-xs text-white cursor-pointer">
              Trocar
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4" className="hidden" onChange={handlePick} />
            </label>
          </div>
        ) : (
          <label className="flex flex-col items-center justify-center gap-2 h-[40vh] aspect-[9/16] mx-auto rounded-2xl border-2 border-dashed border-purple-700/50 text-purple-200 cursor-pointer hover:bg-purple-950/30">
            <Image className="w-8 h-8" />
            <span className="text-xs font-semibold">Escolher foto ou vídeo</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4" className="hidden" onChange={handlePick} />
          </label>
        )}

        {source && !source.type.startsWith('video/') && (
          <FrameModeToggle value={frameMode} onChange={setFrameMode} disabled={framing} />
        )}

        <input
          type="text"
          maxLength={200}
          value={caption}
          onChange={e => setCaption(e.target.value)}
          placeholder="Legenda (opcional). Use @usuario para marcar alguém"
          aria-label="Legenda do story. Use @usuario para marcar alguém"
          className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-purple-900/30 rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-purple-500"
        />

        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Adesivo">
            {([
              { id: 'nenhum', label: 'Sem adesivo', icon: null },
              { id: 'enquete', label: 'Enquete', icon: BarChart3 },
              { id: 'pergunta', label: 'Pergunta', icon: MessageCircleQuestion }
            ] as const).map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAdesivo(opt.id)}
                aria-pressed={adesivo === opt.id}
                className={`min-h-[40px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  adesivo === opt.id ? 'bg-purple-950 border-purple-500 text-white' : 'bg-zinc-900/40 border-zinc-800 text-zinc-400'
                }`}
              >
                {opt.icon && <opt.icon className="w-3.5 h-3.5" />}
                {opt.label}
              </button>
            ))}
          </div>
          {adesivo !== 'nenhum' && (
            <input
              type="text"
              maxLength={80}
              value={pergunta}
              onChange={e => setPergunta(e.target.value)}
              placeholder={adesivo === 'enquete' ? 'Pergunta da enquete' : 'Ex.: Me pergunte qualquer coisa'}
              aria-label={adesivo === 'enquete' ? 'Pergunta da enquete' : 'Texto da caixa de pergunta'}
              className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-purple-900/30 rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-purple-500"
            />
          )}
          {adesivo === 'enquete' && (
            <div className="grid grid-cols-2 gap-2">
              {[0, 1].map(i => (
                <input
                  key={i}
                  type="text"
                  maxLength={30}
                  value={opcoes[i]}
                  onChange={e => setOpcoes(o => (i === 0 ? [e.target.value, o[1]] : [o[0], e.target.value]))}
                  placeholder={`Opção ${i + 1}`}
                  aria-label={`Opção ${i + 1}`}
                  className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-purple-900/30 rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-purple-500"
                />
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {([
            { id: 'all', label: 'Todos os membros', icon: Globe },
            { id: 'connections', label: 'Só conexões', icon: Users }
          ] as const).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setAudience(opt.id)}
              className={`py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                audience === opt.id ? 'bg-purple-950 border-purple-500 text-white' : 'bg-zinc-900/40 border-zinc-800 text-zinc-400'
              }`}
            >
              <opt.icon className="w-3.5 h-3.5" />
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handlePublish}
          disabled={!file || framing || publishing || adesivoIncompleto}
          className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-fuchsia-600 via-pink-600 to-orange-600 disabled:opacity-50 cursor-pointer"
        >
          {publishing ? 'Publicando...' : 'Publicar story'}
        </button>
      </div>
    </div>
  );
};
