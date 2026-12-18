// API pública do app para gerenciar o push deste aparelho.
// O endpoint da inscrição é aleatório e secreto; quem o tem controla só aquele aparelho.
import { cleanPrefs } from '../_shared/prefs.js';
import { cors, db, FarmError, fetchFarm, json, sendPush, storeTimers, type Device } from '../_shared/server.ts';

const isPushEndpoint = (url: unknown) => {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' && u.hostname.length > 3;
  } catch {
    return false;
  }
};

// Mantém só o formato esperado das preferências, para nada estranho ir parar no banco.

// Cache em memória da instância (a mesma ideia do priceCache de server.ts):
// a resposta de preços só muda quando cai uma foto nova (a cada 30 min), então não faz
// sentido reler 14 dias de fotos do banco a cada abertura do app. 10 min de TTL por
// segurança; instância nova lê do banco 1 vez e passa a servir do cache.
let pricesCache: { loadedAt: number; body: string } | null = null;
const PRICES_CACHE_MS = 10 * 60_000;
// Foto da fazenda por id, mesmo motivo do cache de preços: a tela da fazenda atualiza
// a cada 60 s e a API do jogo limita ~1 requisição a cada 5 s por IP.
const farmCache = new Map<number, { at: number; farm: unknown }>();
const FARM_CACHE_MS = 45_000;
// Série de um NFT por chave, mesmo motivo (a consulta lia 7 dias de floors a cada abertura).
const nftHistoryCache = new Map<string, { loadedAt: number; body: { t: number[]; v: number[] } }>();
const NFT_HISTORY_CACHE_MS = 10 * 60_000;

async function findDevice(endpoint: unknown) {
  if (!isPushEndpoint(endpoint)) return null;
  const { data } = await db.from('sflpro_devices').select('*').eq('endpoint', String(endpoint)).maybeSingle();
  return data as Device | null;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }

  try {
    switch (body?.action) {
      case 'subscribe': {
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        const sub = body.subscription;
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        if (!isPushEndpoint(sub?.endpoint) || !sub?.keys?.p256dh || !sub?.keys?.auth) return json({ error: 'Inscrição de push inválida.' }, 400);

        // Confere se a fazenda existe e já calcula os timers, para funcionar na hora.
        const farm = await fetchFarm(farmId);
        const now = new Date().toISOString();
        const { error: farmErr } = await db.from('sflpro_farms').upsert({
          farm_id: farmId, next_fetch_at: new Date(Date.now() + 60_000).toISOString(),
          last_fetch_at: now, last_error: null, fail_count: 0, updated_at: now,
        });
        if (farmErr) throw farmErr;
        const { error: devErr } = await db.from('sflpro_devices').upsert({
          farm_id: farmId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, prefs: cleanPrefs(body.prefs),
        }, { onConflict: 'endpoint' });
        if (devErr) throw devErr;
        const timers = await storeTimers(farmId, farm);
        return json({ ok: true, timers });
      }

      case 'prefs': {
        const device = await findDevice(body.endpoint);
        if (!device) return json({ error: 'Aparelho não inscrito. Ative as notificações de novo.' }, 404);
        await db.from('sflpro_devices').update({ prefs: cleanPrefs(body.prefs) }).eq('id', device.id);
        return json({ ok: true });
      }

      case 'unsubscribe': {
        const device = await findDevice(body.endpoint);
        if (!device) return json({ ok: true });
        await db.from('sflpro_devices').delete().eq('id', device.id);
        // Sem aparelhos, a fazenda deixa de ser acompanhada.
        const { count } = await db.from('sflpro_devices').select('id', { count: 'exact', head: true }).eq('farm_id', device.farm_id);
        if (!count) await db.from('sflpro_farms').delete().eq('farm_id', device.farm_id);
        return json({ ok: true });
      }

      case 'test': {
        const device = await findDevice(body.endpoint);
        if (!device) return json({ error: 'Aparelho não inscrito. Ative as notificações de novo.' }, 404);
        const en = device.prefs?.lang === 'en';
        const ok = await sendPush(device, {
          title: en ? 'All set 🌻' : 'Tudo certo por aqui 🌻',
          body: en ? 'You will get alerts like this when something is ready.' : 'Você vai receber avisos assim quando algo ficar pronto.',
          icon: '/icons/icon-192.png',
          tag: 'sflpro-test',
        });
        return ok ? json({ ok: true }) : json({ error: 'O navegador recusou o envio. Desative e ative de novo.' }, 502);
      }

      case 'farm': {
        // Foto da fazenda para a tela ao vivo: só com a chave pessoal guardada daquela fazenda.
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        const cached = farmCache.get(farmId);
        if (cached && Date.now() - cached.at < FARM_CACHE_MS) return json({ ok: true, farm: cached.farm });
        const farm = await fetchFarm(farmId);
        farmCache.set(farmId, { at: Date.now(), farm });
        return json({ ok: true, farm });
      }

      case 'saveFarmKey': {
        // Guarda a chave da Community API desta fazenda. A chave nunca volta ao navegador
        // e nunca aparece em log: a resposta só diz se há chave guardada ou não.
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        const key = typeof body.api_key === 'string' ? body.api_key.trim() : '';
        if (!key) {
          // Chave em branco apaga a guardada: sem chave pessoal, o servidor não lê a fazenda.
          const { error } = await db.from('sflpro_farm_keys').delete().eq('farm_id', farmId);
          if (error) return json({ error: 'Não foi possível remover a chave. Tente de novo.' }, 503);
          return json({ ok: true, hasKey: false });
        }
        // Garante a linha da fazenda (a chave tem FK para ela).
        const { error: farmErr } = await db.from('sflpro_farms')
          .upsert({ farm_id: farmId }, { onConflict: 'farm_id', ignoreDuplicates: true });
        if (farmErr) return json({ error: 'Não foi possível salvar a chave. Tente de novo.' }, 503);
        const { error } = await db.from('sflpro_farm_keys')
          .upsert({ farm_id: farmId, api_key: key, updated_at: new Date().toISOString() }, { onConflict: 'farm_id' });
        if (error) return json({ error: 'Não foi possível salvar a chave. Tente de novo.' }, 503);
        // Chave (re)cadastrada: relê a fazenda já na próxima rodada do relógio.
        await db.from('sflpro_farms').update({ next_fetch_at: new Date().toISOString(), fail_count: 0 }).eq('farm_id', farmId);
        return json({ ok: true, hasKey: true });
      }

      case 'farmKeyStatus': {
        // Só diz se há chave guardada para a fazenda; o valor nunca sai do servidor.
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        const { data, error } = await db.from('sflpro_farm_keys').select('farm_id').eq('farm_id', farmId).maybeSingle();
        if (error) return json({ ok: true, hasKey: false }); // tabela ainda sem a migração 20261210
        return json({ ok: true, hasKey: !!data });
      }

      case 'prices': {
        // Histórico dos preços P2P em colunas: { t: [ms…], items: { Nome: [preço…] } }.
        // Últimas 48 h de hora em hora, depois uma foto a cada 6 h até 14 dias.
        // (Antes: 30 dias — o app só usa 7 dias de estatísticas, o resto era peso morto.)
        if (pricesCache && Date.now() - pricesCache.loadedAt < PRICES_CACHE_MS) {
          return new Response(pricesCache.body, {
            headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
          });
        }
        const since = new Date(Date.now() - 14 * 86400_000).toISOString();
        type Row = { at: string; p2p: Record<string, number>; usd?: number | null; nft?: Record<string, number> | null };
        let { data, error } = await db.from('sflpro_prices').select('at, p2p, usd').gte('at', since).order('at') as { data: Row[] | null; error: unknown };
        // Sem a coluna usd ainda: devolve só os recursos.
        if (error) ({ data, error } = await db.from('sflpro_prices').select('at, p2p').gte('at', since).order('at') as { data: Row[] | null; error: unknown });
        if (error) return json({ error: 'Histórico de preços indisponível.' }, 503);
        // Os floors dos NFTs são pesados: só os últimos 7 dias, e só as fotos que têm NFT (a cada 2 h).
        const { data: nftData } = await db.from('sflpro_prices').select('at, nft')
          .gte('at', new Date(Date.now() - 7 * 86400_000).toISOString()).not('nft', 'is', null).order('at');
        const picked: Row[] = [];
        for (const row of data ?? []) {
          const at = new Date(row.at).getTime();
          const step = Date.now() - at < 48 * 3600_000 ? 3600_000 : 6 * 3600_000;
          const prev = picked[picked.length - 1];
          if (!prev || at - new Date(prev.at).getTime() >= step - 5 * 60_000) picked.push(row);
        }
        const last = data?.[data.length - 1];
        if (last && picked[picked.length - 1] !== last) picked.push(last);
        const items: Record<string, (number | null)[]> = {};
        picked.forEach((row, i) => {
          for (const [name, price] of Object.entries(row.p2p ?? {})) {
            (items[name] ??= Array(picked.length).fill(null))[i] = Number(price);
          }
        });
        // NFTs são ~850: em vez da série inteira, um resumo por id com
        // [preço há 24 h, preço há 7 dias, média 7d, mínimo 7d, máximo 7d, início do histórico].
        const now = Date.now();
        const nftRows = ((nftData ?? []) as Row[]).filter(r => r.nft);
        const nft: Record<string, (number | null)[]> = {};
        if (nftRows.length) {
          const refAt = (key: string, ago: number) => {
            let v: number | null = null;
            for (const r of nftRows) {
              if (new Date(r.at).getTime() > now - ago) break;
              if (r.nft![key] != null) v = r.nft![key];
            }
            return v ?? nftRows.find(r => r.nft![key] != null)?.nft![key] ?? null;
          };
          const keys = new Set(nftRows.flatMap(r => Object.keys(r.nft!)));
          for (const key of keys) {
            const vs = nftRows.map(r => r.nft![key]).filter((v): v is number => v != null);
            const first = nftRows.find(r => r.nft![key] != null)!;
            nft[key] = [refAt(key, 86400_000), refAt(key, 7 * 86400_000), vs.reduce((s, v) => s + v, 0) / vs.length, Math.min(...vs), Math.max(...vs), new Date(first.at).getTime()];
          }
        }
        const body = { t: picked.map(r => new Date(r.at).getTime()), items, usd: picked.map(r => (r.usd == null ? null : Number(r.usd))), nft };
        const bodyText = JSON.stringify(body);
        pricesCache = { loadedAt: Date.now(), body: bodyText };
        return new Response(bodyText, {
          headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
        });
      }

      case 'nftHistory': {
        // Série de 7 dias do floor de um NFT, para o gráfico da gaveta.
        const key = String(body.key ?? '');
        if (!/^[cw]\d{1,6}$/.test(key)) return json({ error: 'NFT inválido.' }, 400);
        const cached = nftHistoryCache.get(key);
        if (cached && Date.now() - cached.loadedAt < NFT_HISTORY_CACHE_MS) return json(cached.body);
        const since = new Date(Date.now() - 7 * 86400_000).toISOString();
        const { data, error } = await db.from('sflpro_prices').select('at, nft').gte('at', since).order('at');
        if (error) return json({ error: 'Histórico indisponível.' }, 503);
        const rows = (data ?? []).filter(r => r.nft?.[key] != null);
        const out = { t: rows.map(r => new Date(r.at).getTime()), v: rows.map(r => Number(r.nft[key])) };
        nftHistoryCache.set(key, { loadedAt: Date.now(), body: out });
        return json(out);
      }

      case 'purchases': {
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        const query = (cols: string) => db.from('sflpro_purchases').select(cols).eq('farm_id', farmId).order('bought_at', { ascending: false }).limit(200);
        type Rows = { data: Record<string, unknown>[] | null; error: unknown };
        let { data, error } = (await query('offer_id, item, qty, sfl, bought_at, pending, candidates')) as Rows;
        // Sem as colunas da detecção automática ainda: devolve só as ofertas aceitas.
        if (error) ({ data, error } = (await query('offer_id, item, qty, sfl, bought_at')) as Rows);
        if (error) return json({ error: 'Compras indisponíveis.' }, 503);
        return json({ ok: true, purchases: data ?? [] });
      }

      case 'sales': {
        // Vendas do mercado guardadas pelo servidor (o jogo apaga o anúncio depois da coleta).
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        const { data, error } = await db.from('sflpro_sales').select('listing_id, item, qty, sfl, tax, sold_at')
          .eq('farm_id', farmId).order('sold_at', { ascending: false }).limit(500);
        if (error) return json({ ok: true, sales: [], missing: true }); // migração 20261118000000 ainda não aplicada
        return json({ ok: true, sales: data ?? [] });
      }

      case 'daily': {
        // Fotos diárias (moedas e FLOWER no começo de cada dia) e os resumos fechados dos dias.
        const farmId = Number(String(body.farmId ?? '').replace(/\D/g, ''));
        if (!farmId) return json({ error: 'Informe o Farm ID.' }, 400);
        const { data, error } = await db.from('sflpro_daily').select('day, coins, balance, at, report')
          .eq('farm_id', farmId).order('day', { ascending: false }).limit(31);
        if (error) return json({ ok: true, days: [], missing: true }); // migração 20261201000000 ainda não aplicada
        return json({ ok: true, days: data ?? [] });
      }

      default:
        return json({ error: 'Ação desconhecida' }, 400);
    }
  } catch (error) {
    if (error instanceof FarmError) return json({ error: error.message, kind: error.kind }, error.kind === 'not-found' ? 404 : error.kind === 'no-key' ? 400 : 502);
    console.error(error);
    return json({ error: 'Erro interno no servidor de notificações.' }, 500);
  }
});
