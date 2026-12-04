// Checagem automática no aparelho com a biblioteca Human (MIT), carregada só quando a pessoa abre a
// verificação. As imagens não saem do aparelho para isso. O resultado é só uma dica para quem analisa:
// se a biblioteca não carregar (aparelho fraco, sem rede), o pedido segue sem triagem.
import type { Triagem } from './idade';

const VERSAO = '3.3.6';
const BASE = `https://cdn.jsdelivr.net/npm/@vladmandic/human@${VERSAO}`;

interface Rosto { embedding?: number[]; age?: number }
interface HumanLike {
  load(): Promise<void>;
  detect(img: HTMLImageElement | HTMLCanvasElement): Promise<{ face: Rosto[] }>;
  match: { similarity(a: number[], b: number[]): number };
}

let carregando: Promise<HumanLike> | null = null;

function carregar(): Promise<HumanLike> {
  carregando ??= (async () => {
    const mod = await import(/* @vite-ignore */ `${BASE}/dist/human.esm.js`);
    const human = new mod.Human({
      modelBasePath: `${BASE}/models/`,
      backend: 'webgl',
      face: {
        enabled: true,
        detector: { rotation: true, maxDetected: 3 },
        mesh: { enabled: true }, iris: { enabled: false }, emotion: { enabled: false },
        description: { enabled: true }, antispoof: { enabled: false }, liveness: { enabled: false }
      },
      body: { enabled: false }, hand: { enabled: false }, object: { enabled: false },
      gesture: { enabled: false }, segmentation: { enabled: false }
    }) as HumanLike;
    await human.load();
    return human;
  })();
  carregando.catch(() => { carregando = null; });
  return carregando;
}

/** Começa a baixar os modelos em segundo plano enquanto a pessoa lê as instruções */
export function preCarregarTriagem() { carregar().catch(() => {}); }

function imagemDe(arquivo: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const img = new Image();
    const url = URL.createObjectURL(arquivo);
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('imagem')); };
    img.src = url;
  });
}

export async function triar(documento: Blob, selfie: Blob, vivo: boolean): Promise<Triagem> {
  const limite = new Promise<Triagem>(ok => setTimeout(() => ok({ vivo }), 30_000));
  const trabalho = (async (): Promise<Triagem> => {
    try {
      const human = await carregar();
      const [d, s] = await Promise.all([imagemDe(documento), imagemDe(selfie)]);
      const rd = await human.detect(d);
      const rs = await human.detect(s);
      const t: Triagem = { rostosDoc: rd.face.length, rostosSelfie: rs.face.length, vivo };
      // na selfie a pessoa segura o documento: o maior rosto é o dela, e o do documento também aparece
      const daPessoa = rs.face[0];
      if (daPessoa?.age) t.idadeEstimada = daPessoa.age;
      if (rd.face[0]?.embedding && daPessoa?.embedding) {
        t.semelhanca = human.match.similarity(rd.face[0].embedding, daPessoa.embedding);
      }
      return t;
    } catch {
      return { vivo };
    }
  })();
  return Promise.race([trabalho, limite]);
}
