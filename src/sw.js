import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

if (import.meta.env.PROD) {
  registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }));
}

// Imagens dos itens do jogo quase nunca mudam.
registerRoute(
  ({ url }) => url.hostname === 'sfl.world' && url.pathname.startsWith('/img/'),
  new CacheFirst({ cacheName: 'sfl-images', plugins: [new ExpirationPlugin({ maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 })] }),
);

// Desenhos das espécies do Yakkamon.
registerRoute(
  ({ url }) => url.hostname === 'yakkamon.com' && url.pathname.startsWith('/images/monsters/'),
  new CacheFirst({ cacheName: 'yakka-images', plugins: [new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 })] }),
);

// Dados do jogo: rede primeiro, cache como reserva quando estiver offline.
registerRoute(
  ({ url }) => url.pathname === '/api/sfl',
  new NetworkFirst({ cacheName: 'sfl-data', networkTimeoutSeconds: 8, plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 })] }),
);

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// A arte do jogo é pixelada e pequena (16–32 px); o sistema a amplia borrada.
// Aqui ela é ampliada sem suavizar, sobre um quadro arredondado no tema do app.
const APP_ICON = '/icons/icon-192.png';
const ICON_CACHE = 'sfl-notif-icons';

// sfl.world não libera CORS: a imagem passa pelo proxy do próprio app para poder ser desenhada.
const iconFetchUrl = src => {
  const url = new URL(src, self.location.origin);
  return url.hostname === 'sfl.world' ? `/api/sfl?url=${encodeURIComponent(url.href)}` : url.href;
};

/**
 * Arte do item guardada no aparelho. O app aberto avisa quais itens vão aparecer (WARM_ICONS) e eles
 * são baixados antes; na hora do aviso o celular não depende da rede, que demora para acordar.
 */
async function iconBlob(src, timeoutMs = 3000) {
  const fetchUrl = iconFetchUrl(src);
  const cache = await caches.open(ICON_CACHE);
  const hit = await cache.match(fetchUrl);
  if (hit) return hit.blob();
  const res = await fetch(fetchUrl, { mode: 'cors', signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`ícone ${res.status}`);
  await cache.put(fetchUrl, res.clone());
  return res.blob();
}

async function pixelIcon(src) {
  if (!src || typeof OffscreenCanvas === 'undefined') return src || APP_ICON;
  // Sem a arte em 3 s, vai o girassol do app (antes ia o endereço remoto e o Android mostrava só a inicial).
  return Promise.race([drawPixelIcon(src), new Promise(resolve => setTimeout(() => resolve(APP_ICON), 3000))]);
}

async function drawPixelIcon(src) {
  try {
    const bitmap = await createImageBitmap(await iconBlob(src));
    const size = 192;
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#18221a';
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, 44);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    const scale = Math.max(1, Math.floor(124 / Math.max(bitmap.width, bitmap.height)));
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    ctx.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:image/png;base64,${btoa(bin)}`;
  } catch {
    return APP_ICON;
  }
}

self.addEventListener('message', event => {
  // O app aberto manda a lista de ícones dos itens da fazenda para já ficarem guardados no aparelho.
  if (event.data?.type === 'WARM_ICONS') {
    event.waitUntil((async () => {
      for (const src of event.data.urls ?? []) await iconBlob(src, 8000).catch(() => {});
    })());
  }
  // O app aberto pede para mostrar um aviso local com o mesmo tratamento de ícone do push.
  if (event.data?.type === 'SHOW') {
    const { title, options } = event.data;
    event.waitUntil((async () => self.registration.showNotification(title, { ...options, icon: await pixelIcon(options.icon) }))());
  }
});

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() ?? {}; } catch { data = { title: 'SFL Pro', body: event.data?.text() }; }
  const title = data.title ?? 'SFL Pro';
  const options = {
    body: data.body ?? '',
    badge: '/icons/badge-96.png',
    image: data.image,
    tag: data.tag ?? 'sfl',
    renotify: true,
    timestamp: data.timestamp ?? Date.now(),
    data: { url: data.url ?? '/?tab=farm' },
  };
  event.waitUntil((async () => {
    try {
      await self.registration.showNotification(title, { ...options, icon: data.icon ? await pixelIcon(data.icon) : '/icons/icon-192.png' });
    } catch {
      // Ícone ou imagem problemáticos não podem fazer o aviso sumir.
      await self.registration.showNotification(title, { ...options, image: undefined, icon: '/icons/icon-192.png' });
    }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = clientsList.find(c => new URL(c.url).origin === self.location.origin);
    if (open) {
      await open.focus();
      open.postMessage({ type: 'NAVIGATE', url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});

// Se o navegador trocar a inscrição de push, avisa o app para reenviar ao servidor.
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clientsList.forEach(c => c.postMessage({ type: 'RESUBSCRIBE' }));
  })());
});
