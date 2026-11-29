// Service worker do Vybelog: recebe as notificações push (mesmo com o app fechado ou em segundo plano)
// e, ao tocar, abre o conteúdo certo — onde login e permissões são conferidos de novo.
// Não guarda páginas nem dados em cache: o app sempre carrega a versão publicada (sem conflito de versão
// nem de sessão). A única coisa guardada no aparelho são as fotos PÚBLICAS, por 7 dias, para não baixá-las
// de novo a cada visita. A tela bloqueada recebe só o texto discreto montado pelo servidor.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const ICONE = '/icons/icon-192.png?v=3';

const CACHE_MIDIA = 'vy-midia-v1';
const MAX_FOTOS = 300;
const VALIDADE_MS = 7 * 24 * 3600 * 1000;

// Só fotos do bucket público: vídeos, mídia privada (links assinados) e dados nunca passam por aqui.
self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || pedido.destination !== 'image') return;
  const url = new URL(pedido.url);
  if (!url.hostname.endsWith('.supabase.co') || !url.pathname.startsWith('/storage/v1/object/public/public-media/')) return;
  if (!/.(jpe?g|png|webp|gif)$/i.test(url.pathname)) return;
  evento.respondWith(fotoGuardada(evento));
});

async function fotoGuardada(evento) {
  const pedido = evento.request;
  let cache;
  try { cache = await caches.open(CACHE_MIDIA); } catch { return fetch(pedido); }
  const salva = await cache.match(pedido.url);
  if (salva && Date.now() - Number(salva.headers.get('x-vy-guardado')) < VALIDADE_MS) return salva;
  let resposta;
  try { resposta = await fetch(pedido.url, { mode: 'cors', credentials: 'omit' }); } catch { return salva || fetch(pedido); }
  if (!resposta.ok) return salva || resposta;   // serviço bloqueado ou arquivo apagado: mantém a que já tinha
  evento.waitUntil(guardar(cache, pedido.url, resposta.clone()));
  return resposta;
}

async function guardar(cache, url, resposta) {
  try {
    const cabecalhos = new Headers(resposta.headers);
    cabecalhos.set('x-vy-guardado', String(Date.now()));
    await cache.put(url, new Response(await resposta.blob(), { status: 200, headers: cabecalhos }));
    const chaves = await cache.keys();
    for (const antiga of chaves.slice(0, Math.max(0, chaves.length - MAX_FOTOS))) await cache.delete(antiga);
  } catch { /* sem espaço no aparelho: segue sem guardar */ }
}

self.addEventListener('push', (evento) => {
  let d = {};
  try { d = evento.data ? evento.data.json() : {}; } catch { d = {}; }
  evento.waitUntil((async () => {
    // Vybelog aberto e em foco: o aviso aparece dentro do app (tempo real); não duplica no sistema
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focada = janelas.find((j) => j.focused && j.visibilityState === 'visible');
    if (focada) { focada.postMessage({ tipo: 'push', link: d.link || '/notificacoes' }); return; }
    await self.registration.showNotification(d.t || 'Vybelog', {
      body: d.b || 'Você tem uma nova notificação.',
      icon: ICONE,
      badge: ICONE,
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { link: d.link || '/notificacoes' },
    });
  })());
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const link = String((evento.notification.data && evento.notification.data.link) || '/notificacoes');
  // só endereços internos do próprio Vybelog
  if (!link.startsWith('/') || link.startsWith('//')) return;
  const destino = new URL(link, self.location.origin);
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const aberta = janelas.find((j) => new URL(j.url).origin === self.location.origin);
    if (aberta) {
      await aberta.focus();
      aberta.postMessage({ tipo: 'abrir', caminho: link });
      return;
    }
    await self.clients.openWindow(destino.href);
  })());
});

// O navegador trocou a inscrição (raro): avisa a janela aberta para registrar de novo
self.addEventListener('pushsubscriptionchange', (evento) => {
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    janelas.forEach((j) => j.postMessage({ tipo: 'reinscrever' }));
  })());
});
