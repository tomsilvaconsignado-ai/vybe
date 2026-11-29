// Redução de tráfego do Supabase: limite de vídeo, aviso de serviço bloqueado e fotos guardadas no aparelho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { limiteEmMB, erroDeTamanho } from './limites';
import { criarFetchVigiado } from './restricao';

const MB = 1024 * 1024;

test('vídeo tem limite de 10 MB; foto mantém o limite da tela', () => {
  assert.equal(limiteEmMB('video/mp4', 20), 10);
  assert.equal(limiteEmMB('video/quicktime', 50), 10);
  assert.equal(limiteEmMB('image/jpeg', 50), 50);
  assert.equal(erroDeTamanho({ name: 'a.mp4', type: 'video/mp4', size: 10 * MB }, 20), null);
  assert.equal(erroDeTamanho({ name: 'a.mp4', type: 'video/mp4', size: 12.5 * MB }, 20), '"a.mp4" tem 12,5 MB; o limite é 10 MB.');
});

test('resposta 402 avisa que o serviço está bloqueado e devolve a resposta; as outras não avisam', async () => {
  let avisos = 0;
  const com = (status: number) => criarFetchVigiado(async () => new Response('{}', { status }), () => { avisos++; });
  assert.equal((await com(200)('https://x')).status, 200);
  assert.equal((await com(401)('https://x')).status, 401);
  assert.equal(avisos, 0);
  assert.equal((await com(402)('https://x')).status, 402);
  assert.equal(avisos, 1);
});

// ---- service worker (public/sw.js) executado de verdade, com rede e cache simulados ----
const FOTO = 'https://abc.supabase.co/storage/v1/object/public/public-media/u1/posts/a.v2.feed.jpg';

function carregarSW(rede: () => Response) {
  const guardados = new Map<string, Response>();
  const ouvintes: Record<string, (e: any) => void> = {};
  const pedidos: string[] = [];
  const cache = {
    match: async (u: string) => guardados.get(u)?.clone(),
    put: async (u: string, r: Response) => { guardados.set(u, r); },
    keys: async () => [...guardados.keys()],
    delete: async (u: string) => guardados.delete(u),
  };
  let agora = 1_000_000;
  const contexto = {
    self: { addEventListener: (n: string, f: (e: any) => void) => { ouvintes[n] = f; }, skipWaiting() {}, clients: {} },
    caches: { open: async () => cache },
    fetch: async (u: any) => { pedidos.push(String(u.url ?? u)); return rede(); },
    URL, Response, Headers, Date: { now: () => agora },
  };
  vm.runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), contexto);
  const pedir = async (url: string, destination = 'image', method = 'GET') => {
    let resposta: Promise<Response> | null = null;
    const esperas: Promise<unknown>[] = [];
    ouvintes.fetch?.({ request: { url, destination, method }, respondWith: (p: Promise<Response>) => { resposta = p; }, waitUntil: (p: Promise<unknown>) => { esperas.push(p); } });
    const r = resposta ? await (resposta as Promise<Response>) : null;
    await Promise.all(esperas);
    return r;
  };
  return { pedir, pedidos, guardados, passar: (ms: number) => { agora += ms; } };
}

test('a mesma foto pública só é baixada uma vez dentro de 7 dias', async () => {
  const sw = carregarSW(() => new Response('imagem', { status: 200 }));
  assert.equal(await (await sw.pedir(FOTO))!.text(), 'imagem');
  assert.equal(await (await sw.pedir(FOTO))!.text(), 'imagem');
  assert.equal(sw.pedidos.length, 1);
  sw.passar(8 * 24 * 3600 * 1000);
  await sw.pedir(FOTO);
  assert.equal(sw.pedidos.length, 2);
});

test('com o serviço bloqueado, mostra a foto guardada mesmo vencida e não guarda o erro', async () => {
  let status = 200;
  const sw = carregarSW(() => new Response(status === 200 ? 'imagem' : 'bloqueado', { status }));
  await sw.pedir(FOTO);
  status = 402; sw.passar(8 * 24 * 3600 * 1000);
  assert.equal(await (await sw.pedir(FOTO))!.text(), 'imagem');
});

test('não intercepta vídeo, mídia privada, outros endereços nem envios', async () => {
  const sw = carregarSW(() => new Response('x'));
  assert.equal(await sw.pedir(FOTO.replace('.jpg', '.mp4'), 'video'), null);
  assert.equal(await sw.pedir('https://abc.supabase.co/storage/v1/object/sign/private-vaults/u/a.jpg?token=1'), null);
  assert.equal(await sw.pedir('https://abc.supabase.co/rest/v1/profiles', ''), null);
  assert.equal(await sw.pedir('https://outro.com/storage/v1/object/public/public-media/a.jpg'), null);
  assert.equal(await sw.pedir(FOTO, 'image', 'POST'), null);
});
