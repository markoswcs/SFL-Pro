// Roda a cada 10 segundos pelo pg_cron.
// 1) Relê em lote as fazendas cuja hora de atualizar chegou e guarda os timers.
// 2) Envia push para tudo o que ficou pronto, respeitando as preferências de cada aparelho.
// 3) Fica acordada até a próxima rodada para avisar no segundo exato o que fica pronto nesse meio-tempo.
import { displayTag, groupTimers, isWanted, notificationText, wantedByAny } from '../_shared/farm-timers.js';
import { db, fetchFarms, itemImage, json, sendPush, storeTimers, type Device } from '../_shared/server.ts';

const REFRESH_MS = 60_000; // a mesma fazenda é relida a cada 1 min para pegar o que foi plantado, colhido ou vendido
const BATCH = 40; // fazendas por chamada; o limite da resposta é 5,5 MB
const SUMMARY_AFTER = 6; // mais que isso na mesma rodada vira uma notificação só (com as quantidades)
const WINDOW_MS = 60 * 60_000; // avisa o que ficou pronto na última hora (cobre falhas temporárias da API)
const TICK_MS = 10_000; // intervalo do cron
const RECENT_MS = 30_000; // janela das checagens rápidas (cobre a rodada anterior com folga)
// Vendas e a ilha flutuante sempre chegam sozinhas: o valor recebido e a hora de fechar importam.
const NEVER_SUMMARIZE = new Set(['sales', 'offers', 'floatingIsland', 'sellSignal', 'buySignal', 'calendar', 'dayReport']);
const PRICES_EVERY_MS = 30 * 60_000; // uma foto dos preços do mercado a cada 30 min
const NFT_EVERY_MS = 2 * 3600_000; // os floors dos NFTs (~850 itens) a cada 2 h

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const SWEEP_EVERY_MS = 5 * 60_000; // varredura completa da última hora (plano B para falhas)
const REFRESHED_WINDOW_MS = 5 * 60_000; // fazendas recém-relidas: vendas e ofertas chegam com a hora em que fecharam

// Vendas, ofertas e avisos de estratégia: a chave já identifica o aviso (o de vender leva o dia,
// então sai no máximo uma vez por item por dia, mesmo com o preço mudando a cada foto).
const KEYED = new Set(['sales', 'offers', 'sellSignal', 'buySignal', 'calendar', 'dayReport']);
const tagOf = (g: { category: string; name: string; readyAt: number; keys?: string[] }) =>
  KEYED.has(g.category) ? `${g.keys?.[0]}` : `${g.category}:${g.name}:${Math.round(g.readyAt / 60_000)}`;

/** Guarda os preços P2P da sfl.world para o app mostrar o que valorizou e desvalorizou. */
async function snapshotPrices() {
  const { data: last, error } = await db.from('sflpro_prices').select('at').order('at', { ascending: false }).limit(1).maybeSingle();
  if (error) return false; // tabela ainda não criada (migração 20261026120000)
  if (last && Date.now() - new Date(last.at).getTime() < PRICES_EVERY_MS) return false;
  const get = (url: string) => fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'SFLPro/2.3' }, signal: AbortSignal.timeout(15_000) })
    .then(r => (r.ok ? r.json() : null));
  const [prices, exchange, nfts] = await Promise.allSettled([
    get('https://sfl.world/api/v1/prices'), get('https://sfl.world/api/v1.1/exchange'), get('https://sfl.world/api/v1/nfts'),
  ]);
  const p2p = prices.status === 'fulfilled' ? prices.value?.data?.p2p : null;
  if (!p2p || !Object.keys(p2p).length) return false;
  const usd = exchange.status === 'fulfilled' ? Number(exchange.value?.sfl?.usd) || null : null;
  // Floor de cada NFT por id ("c123" colecionável, "w45" roupa), só os que estão à venda.
  let nft: Record<string, number> | null = null;
  const { data: lastNft } = await db.from('sflpro_prices').select('at').not('nft', 'is', null).order('at', { ascending: false }).limit(1).maybeSingle();
  const nftDue = !lastNft || Date.now() - new Date(lastNft.at).getTime() >= NFT_EVERY_MS - 5 * 60_000;
  if (nftDue && nfts.status === 'fulfilled' && nfts.value) {
    nft = {};
    for (const [prefix, list] of [['c', nfts.value.collectibles], ['w', nfts.value.wearables]] as const) {
      for (const n of list ?? []) if (Number(n?.floor) > 0) nft[`${prefix}${n.id}`] = Number(n.floor);
    }
  }
  const at = new Date().toISOString();
  const { error: insertError } = await db.from('sflpro_prices').insert({ at, p2p, usd, nft });
  // Banco sem as colunas usd/nft (migração 20261026180000 não aplicada): grava só os recursos.
  if (insertError) await db.from('sflpro_prices').insert({ at, p2p });
  await db.from('sflpro_prices').delete().lt('at', new Date(Date.now() - 60 * 86400_000).toISOString());
  return true;
}

async function refreshFarms() {
  // Reserva as fazendas no banco (SKIP LOCKED) para duas execuções seguidas não lerem a mesma.
  // Uma chamada de getFarms por execução: a API aceita ~1 a cada 5 s por IP e o cron roda a cada 10 s.
  const { data: due } = await db.rpc('sflpro_claim_due_farms', { max_rows: BATCH });
  if (!due?.length) return { refreshed: 0, failed: 0, ids: [] as number[] };

  let refreshed = 0;
  const ids: number[] = [];
  let failed = 0;
  try {
    const { farms, noKey } = await fetchFarms(due.map(f => Number(f.farm_id)));
    for (const row of due) {
      const farm = farms[String(row.farm_id)];
      const now = new Date();
      if (!farm && noKey.includes(Number(row.farm_id))) {
        // Sem API Key pessoal cadastrada: o servidor não lê esta fazenda (sem chave
        // compartilhada). Espera longa, sem contar como falha; ao cadastrar a chave,
        // o saveFarmKey reagenda a leitura na hora.
        await db.from('sflpro_farms').update({
          last_error: 'Sem API Key pessoal cadastrada', fail_count: 0,
          next_fetch_at: new Date(now.getTime() + 6 * 3600_000).toISOString(),
        }).eq('farm_id', row.farm_id);
        continue;
      }
      if (!farm) {
        // Ficou de fora (não existe ou estourou o tamanho): tenta de novo com espera crescente.
        failed++;
        await db.from('sflpro_farms').update({
          last_error: 'Fazenda não retornada pela API', fail_count: row.fail_count + 1,
          next_fetch_at: new Date(now.getTime() + Math.min(60, 2 ** row.fail_count) * 60_000).toISOString(),
        }).eq('farm_id', row.farm_id);
        continue;
      }
      await storeTimers(Number(row.farm_id), farm);
      await db.from('sflpro_farms').update({
        last_fetch_at: now.toISOString(), last_error: null, fail_count: 0, updated_at: now.toISOString(),
        next_fetch_at: new Date(now.getTime() + REFRESH_MS).toISOString(),
      }).eq('farm_id', row.farm_id);
      refreshed++;
      ids.push(Number(row.farm_id));
    }
  } catch (error) {
    // Provavelmente limite da API; as fazendas reservadas voltam na próxima rodada.
    console.error('lote falhou', (error as Error).message);
    failed += due.length;
  }
  return { refreshed, failed, ids };
}

// windowMs: até quanto tempo atrás procurar o que ficou pronto. A varredura da última hora é
// o "plano B" para cobrir falhas temporárias da API — ela relê TODOS os timers prontos na
// última hora, então roda só 1 vez a cada 5 min (antes: a cada 10 s, o maior gasto de
// leitura do banco). As outras olham só os últimos 30 s, para não reler a hora inteira
// de timers várias vezes a cada 10 s.
// farmIds: se vier, olha só essas fazendas.
async function dispatch(windowMs = WINDOW_MS, farmIds?: number[]) {
  const now = Date.now();
  if (farmIds && !farmIds.length) return 0;
  // Só as colunas usadas abaixo (antes: select('*') trazia meta e o resto em toda rodada).
  let query = db.from('sflpro_timers').select('farm_id, timer_key, category, name, image, ready_at, amount, meta')
    .lte('ready_at', new Date(now).toISOString())
    .gte('ready_at', new Date(now - windowMs).toISOString());
  if (farmIds) query = query.in('farm_id', farmIds);
  const { data: timers } = await query;
  if (!timers?.length) return 0;

  const byFarm = new Map<number, typeof timers>();
  for (const t of timers) byFarm.set(Number(t.farm_id), [...(byFarm.get(Number(t.farm_id)) ?? []), t]);

  let sent = 0;
  for (const [farmId, rows] of byFarm) {
    const groups = groupTimers(rows.map(r => ({
      key: r.timer_key, category: r.category, name: r.name, image: r.image, readyAt: new Date(r.ready_at).getTime(),
      count: 1, amount: r.amount == null ? 1 : Number(r.amount), meta: r.meta ?? null,
    })));
    const tags = groups.map(tagOf);
    const { data: already } = await db.from('sflpro_sent').select('tag').eq('farm_id', farmId).in('tag', tags);
    const done = new Set((already ?? []).map(a => a.tag));
    const fresh = groups.filter(g => !done.has(tagOf(g)));
    if (!fresh.length) continue;

    // Só marca como enviado o que pelo menos um aparelho quer receber: aviso que ninguém
    // quer (ex.: Resumo do dia desligado) não queima a tag da noite — se a pessoa ligar
    // a categoria depois, ainda recebe dentro da janela.
    const { data: devices } = await db.from('sflpro_devices').select('id, endpoint, p256dh, auth, prefs').eq('farm_id', farmId);
    const wanted = wantedByAny(fresh, (devices ?? []).map(d => d.prefs));
    if (!wanted.length) continue;

    // Marca antes de enviar: se duas execuções se cruzarem, só uma ganha a inserção.
    const { data: claimed } = await db.from('sflpro_sent')
      .upsert(wanted.map(g => ({ farm_id: farmId, tag: tagOf(g) })), { onConflict: 'farm_id,tag', ignoreDuplicates: true })
      .select('tag');
    const mine = new Set((claimed ?? []).map(c => c.tag));
    const toSend = wanted.filter(g => mine.has(tagOf(g)));
    if (!toSend.length) continue;

    // O aviso fala do total pronto do item, não só do que ficou pronto agora: um aviso novo de
    // "Red Balloon Flower" substitui o anterior (mesma tag), então precisa somar os dois.
    const { data: readyRows } = await db.from('sflpro_timers').select('category, name, amount')
      .eq('farm_id', farmId).lte('ready_at', new Date(now).toISOString());
    const totals = new Map<string, { count: number; amount: number }>();
    for (const r of readyRows ?? []) {
      const k = `${r.category}:${r.name}`;
      const t = totals.get(k) ?? { count: 0, amount: 0 };
      t.count += 1;
      t.amount += r.amount == null ? 1 : Number(r.amount);
      totals.set(k, t);
    }
    // Um aviso por item na rodada, com o total e quantos são novos.
    const byItem = new Map<string, typeof toSend[number] & { fresh?: number; tags: string[] }>();
    for (const g of toSend) {
      const tag = displayTag(g);
      const prev = byItem.get(tag);
      if (prev) { prev.fresh = (prev.fresh ?? prev.count) + g.count; prev.tags.push(tagOf(g)); prev.readyAt = Math.max(prev.readyAt, g.readyAt); continue; }
      const total = NEVER_SUMMARIZE.has(g.category) ? null : totals.get(`${g.category}:${g.name}`);
      byItem.set(tag, total && total.count > g.count
        ? { ...g, fresh: g.count, count: total.count, amount: Math.round(total.amount * 100) / 100, tags: [tagOf(g)] }
        : { ...g, tags: [tagOf(g)] });
    }
    const items = [...byItem.values()];

    // Aviso que nenhum aparelho conseguiu receber é desmarcado para a próxima rodada tentar de novo.
    const attempted = new Set<string>();
    const delivered = new Set<string>();
    const track = (groups: typeof items, ok: boolean) => groups.forEach(g => g.tags.forEach(tag => { attempted.add(tag); if (ok) delivered.add(tag); }));
    for (const device of (devices ?? []) as Device[]) {
      const lang = device.prefs?.lang === 'en' ? 'en' : 'pt';
      const tz = typeof device.prefs?.tz === 'string' ? device.prefs.tz : undefined;
      const wanted = items.filter(g => isWanted(device.prefs, g.category, g.name));
      const solo = wanted.filter(g => NEVER_SUMMARIZE.has(g.category));
      const rest = wanted.filter(g => !NEVER_SUMMARIZE.has(g.category));
      if (rest.length > SUMMARY_AFTER) {
        // Resumo com as quantidades: "4 Red Balloon Flower, 148,8 Wheat, 22 Wood…".
        const qty = (g: typeof rest[number]) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 1 }).format(g.amount ?? g.count);
        const names = rest.map(g => `${qty(g)} ${g.name}`);
        const ok = await sendPush(device, {
          title: lang === 'en' ? `${rest.length} things ready on your farm` : `${rest.length} coisas prontas na fazenda`,
          body: names.slice(0, 6).join(', ') + (names.length > 6 ? (lang === 'en' ? ` and ${names.length - 6} more` : ` e mais ${names.length - 6}`) : ''),
          icon: itemImage(rest[0].image), tag: `sum:${Math.round(now / 60_000)}`, url: '/?tab=farm', timestamp: now,
        });
        track(rest, ok);
        if (ok) sent++;
      } else {
        solo.push(...rest);
      }
      for (const g of solo) {
        const { title, body } = notificationText(g, lang, tz);
        // O ícone é a arte do próprio item (pedra, trigo, vaca…); o aparelho baixa a imagem ao exibir.
        const url = g.category === 'sales' ? '/?tab=market&view=sales' : g.category === 'offers' ? '/?tab=market&view=buys'
          : g.category === 'sellSignal' || g.category === 'buySignal' || g.category === 'calendar' || g.category === 'dayReport' ? '/?tab=market&view=profit' : '/?tab=farm';
        const ok = await sendPush(device, { title, body, icon: itemImage(g.image), tag: displayTag(g), url, timestamp: g.readyAt });
        track([g], ok);
        if (ok) sent++;
      }
    }
    const retry = [...attempted].filter(tag => !delivered.has(tag));
    if (retry.length) await db.from('sflpro_sent').delete().eq('farm_id', farmId).in('tag', retry);
  }
  return sent;
}

Deno.serve(async req => {
  const secret = req.headers.get('x-cron-secret') ?? '';
  const { data: ok } = await db.rpc('sflpro_check_cron_secret', { candidate: secret });
  if (!ok) return json({ error: 'Não autorizado' }, 401);

  const started = Date.now();
  // Envia primeiro o que já está pronto, para não atrasar por causa da leitura das fazendas.
  const sentBefore = await dispatch(RECENT_MS);
  const farms = await refreshFarms();
  // Fazendas recém-relidas: o que apareceu nelas (venda, oferta aceita) pode ter fechado
  // há mais de 30 s, então olha os últimos 5 min só dessas fazendas — não espera a varredura.
  const sentRefreshed = await dispatch(REFRESHED_WINDOW_MS, farms.ids);
  // Varredura completa da última hora só na rodada que cai nos primeiros 10 s de cada bloco
  // de 5 min (pelo relógio, não pela memória da função, que reinicia com frequência).
  // Era o maior gasto de leitura do banco quando rodava a cada 10 s.
  const fullSweep = Date.now() % SWEEP_EVERY_MS < TICK_MS;
  const sentAfter = sentRefreshed + await dispatch(fullSweep ? WINDOW_MS : RECENT_MS);
  const prices = await snapshotPrices().catch(e => { console.error('preços falharam', (e as Error).message); return false; });
  let sentSoon = 0;
  const until = started + TICK_MS - 500;
  const { data: soon } = await db.from('sflpro_timers').select('ready_at')
    .gt('ready_at', new Date().toISOString()).lte('ready_at', new Date(until).toISOString()).order('ready_at');
  // Um envio por segundo distinto (no máximo 5), logo depois de cada item ficar pronto.
  const moments = [...new Set((soon ?? []).map(r => Math.ceil(new Date(r.ready_at).getTime() / 1000) * 1000))].slice(0, 5);
  for (const at of moments) {
    if (at > until) break;
    await sleep(Math.max(0, at - Date.now() + 200));
    sentSoon += await dispatch(RECENT_MS);
  }
  await db.from('sflpro_sent').delete().lt('sent_at', new Date(Date.now() - 3 * 86400_000).toISOString());
  return json({ ok: true, refreshed: farms.refreshed, failed: farms.failed, sent: sentBefore + sentAfter + sentSoon, soon: moments.length, prices, ms: Date.now() - started });
});
