import { SUPABASE_URL, SUPABASE_KEY, VAPID_PUBLIC_KEY } from '../config.js';
import { displayTag, groupTimers, isWanted, notificationText } from '../../supabase/functions/_shared/farm-timers.js';
import { itemImage } from './format.js';
import { getSettings } from './store.js';
import { t } from '../i18n.js';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// iOS só entrega push para apps instalados na tela inicial.
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

async function callServer(body) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/push-api`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error ?? t('push.noServer'));
    err.kind = data.kind ?? null;
    throw err;
  }
  return data;
}

// Idioma e fuso vão junto das preferências para o servidor escrever o aviso no idioma e na hora certos.
const withLang = prefs => ({ ...prefs, lang: getSettings().lang ?? 'pt', tz: Intl.DateTimeFormat().resolvedOptions().timeZone });

export async function getSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function enablePush({ farmId, prefs }) {
  if (!pushSupported()) throw new Error(t('alerts.unsupported'));
  if (isIOS() && !isStandalone()) throw new Error(t('alerts.ios'));
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(t('alerts.denied'));
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // Inscrição feita com chave VAPID antiga é recusada pelo serviço de push (403):
  // se a chave da inscrição atual não é a de hoje, cancela e inscreve de novo.
  if (sub) {
    const current = sub.options?.applicationServerKey;
    const wanted = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    const same = current && new Uint8Array(current).length === wanted.length
      && new Uint8Array(current).every((byte, i) => byte === wanted[i]);
    if (!same) {
      await callServer({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
  await callServer({ action: 'subscribe', farmId, prefs: withLang(prefs), subscription: sub.toJSON() });
  // Registra a chave pessoal deste jogador (a que ele digitou no app) para o servidor ler
  // a fazenda dele com a chave dele, com o app fechado. Sem isso, quem já tinha a chave
  // salva no aparelho nunca registrava e a leitura caía na chave reserva do servidor.
  const { apiKey, farmId: savedFarmId } = getSettings();
  if (apiKey && String(savedFarmId) === String(farmId)) await saveFarmKey(farmId, apiKey).catch(() => {});
  return sub.endpoint;
}

export async function syncPrefs(endpoint, prefs) {
  if (!endpoint) return;
  await callServer({ action: 'prefs', endpoint, prefs: withLang(prefs) });
}

export async function disablePush() {
  const sub = await getSubscription();
  if (!sub) return;
  await callServer({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}

/** Histórico dos preços P2P guardado pelo servidor: { t: [ms…], items: { Nome: [preço…] } }. */
export const priceHistory = () => callServer({ action: 'prices' });

/** Série de 7 dias do floor de um NFT ("c1210" colecionável, "w523" roupa). */
export const nftHistory = key => callServer({ action: 'nftHistory', key });

/** Ofertas de compra aceitas que o servidor copiou desta fazenda. */
export const farmPurchases = farmId => callServer({ action: 'purchases', farmId }).then(d => d.purchases ?? []);
// Vendas do mercado guardadas pelo servidor.
export const farmSales = farmId => callServer({ action: 'sales', farmId }).then(d => d.sales ?? []);
// Fotos diárias e resumos do dia (lucro e prejuízo).
export const farmDaily = farmId => callServer({ action: 'daily', farmId }).then(d => d.days ?? []);

/** Guarda a chave da Community API desta fazenda no servidor. Devolve se há chave guardada. */
export const saveFarmKey = (farmId, apiKey) => callServer({ action: 'saveFarmKey', farmId, api_key: apiKey }).then(d => d.hasKey === true);

/** Só diz se há chave guardada para a fazenda; o valor nunca sai do servidor. */
export const farmKeyStatus = farmId => callServer({ action: 'farmKeyStatus', farmId }).then(d => d.hasKey === true).catch(() => false);

/** Foto da fazenda pelo servidor (usa a chave guardada da fazenda, ou a do servidor). */
export const serverFarm = farmId => callServer({ action: 'farm', farmId }).then(d => d.farm ?? null);

export async function sendTest(endpoint) {
  return callServer({ action: 'test', endpoint });
}

export const notificationTag = displayTag;

/**
 * Aviso no segundo exato, só para quem não ativou o push (senão o servidor já avisa e
 * os dois chegariam juntos). Usa a mesma tag do servidor, uma por item.
 */
export function scheduleLocal(timers, prefs, { sound, lang }) {
  if (!pushSupported() || Notification.permission !== 'granted') return () => {};
  const now = Date.now();
  const handles = groupTimers(timers)
    .filter(g => g.readyAt > now && g.readyAt - now < 12 * 3600_000 && isWanted(prefs, g.category, g.name))
    .map(g => setTimeout(async () => {
      const reg = await navigator.serviceWorker.ready;
      const { title, body } = notificationText(g, lang ?? 'pt');
      const options = { body, icon: itemImage(g.image), badge: '/icons/badge-96.png', tag: notificationTag(g), renotify: true, silent: !sound, data: { url: '/?tab=farm' } };
      // O service worker monta o ícone nítido; sem ele, mostra direto.
      if (reg.active) reg.active.postMessage({ type: 'SHOW', title, options });
      else reg.showNotification(title, options);
    }, g.readyAt - now));
  return () => handles.forEach(clearTimeout);
}
