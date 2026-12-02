// Resumo do dia de farm (o dia do jogo vira à meia-noite UTC = 21:00 em Brasília):
// quanto entrou com vendas no mercado, quanto saiu com compras, quantas moedas ganhou ou gastou
// (valendo em FLOWER) e o lucro ou prejuízo do dia.

const DAY = 86400_000;

/** Dia do jogo (UTC) de um instante, como "2026-11-30". */
export const dayKey = ms => new Date(ms).toISOString().slice(0, 10);
export const dayStart = day => Date.parse(`${day}T00:00:00Z`);

// Sem cotação da sfl.world, vale o pacote grande de moedas (64.000 moedas = 200 FLOWER).
export const DEFAULT_COINS_PER_FLOWER = 320;

/**
 * Quantas moedas valem 1 FLOWER, pelo pacote mais barato por moeda da loja do jogo
 * (sfl.world/api/v1.1/exchange → coins: { "64000": { coin, sfl } … }).
 */
export function coinsPerFlower(exchange) {
  const rates = Object.values(exchange?.coins ?? {})
    .map(p => Number(p?.coin) / Number(p?.sfl))
    .filter(r => Number.isFinite(r) && r > 0);
  return rates.length ? Math.max(...rates) : DEFAULT_COINS_PER_FLOWER;
}

/**
 * Resumo de um dia. `sales` = [{ item, qty, sfl, tax, at }], `purchases` = [{ item, qty, sfl, at }].
 * Moedas: diferença entre o saldo no começo do dia e no começo do dia seguinte (ou agora).
 */
export function buildDaySummary({ day, sales = [], purchases = [], coinsStart = null, coinsEnd = null, coinRate = DEFAULT_COINS_PER_FLOWER }) {
  const from = dayStart(day);
  const to = from + DAY;
  const inDay = at => at >= from && at < to;
  const sold = sales.filter(s => inDay(s.at));
  const bought = purchases.filter(p => inDay(p.at));
  const byItem = new Map();
  for (const s of sold) byItem.set(s.item, (byItem.get(s.item) ?? 0) + (Number(s.qty) || 0));
  const items = [...byItem.entries()].sort((a, b) => b[1] - a[1]).map(([item, qty]) => [item, Math.round(qty * 100) / 100]);
  const round = v => Math.round(v * 1e4) / 1e4;
  const salesNet = round(sold.reduce((s, x) => s + (Number(x.sfl) || 0) - (Number(x.tax) || 0), 0));
  const spent = round(bought.reduce((s, x) => s + (Number(x.sfl) || 0), 0));
  const coins = coinsStart != null && coinsEnd != null ? Math.round((coinsEnd - coinsStart) * 100) / 100 : null;
  const coinsFlower = coins != null && coinRate > 0 ? round(coins / coinRate) : 0;
  return {
    day, salesNet, salesCount: sold.length, items, spent, buysCount: bought.length,
    coins, coinsFlower, coinRate, profit: round(salesNet - spent + coinsFlower),
  };
}

const nf = (n, lang, digits = 2) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits > 0 ? Math.min(2, digits) : 0 }).format(n);
const signed = (n, lang) => `${n >= 0 ? '+' : '−'}${nf(Math.abs(n), lang)}`;

/** Data do dia como "30/11" (ou "11/30" em inglês). */
export const dayLabel = (day, lang = 'pt') => {
  const [, m, d] = day.split('-');
  return lang === 'en' ? `${m}/${d}` : `${d}/${m}`;
};

/** Texto da notificação do resumo, uma linha por parte, como no app. */
export function dayReportText(r, lang = 'pt') {
  const en = lang === 'en';
  const lines = [];
  const items = (r.items ?? []).slice(0, 4).map(([item, qty]) => `${nf(qty, lang, qty % 1 ? 1 : 0)} ${item}`).join(', ');
  if (r.salesCount) {
    lines.push(en ? `💰 Sold ${nf(r.salesNet, lang)} FLOWER (${r.salesCount} sales)` : `💰 Vendeu ${nf(r.salesNet, lang)} FLOWER (${r.salesCount} ${r.salesCount > 1 ? 'vendas' : 'venda'})`);
    if (items) lines.push(`📦 ${items}${(r.items?.length ?? 0) > 4 ? '…' : ''}`);
  } else {
    lines.push(en ? '💰 No market sales' : '💰 Nenhuma venda no mercado');
  }
  if (r.spent > 0) lines.push(en ? `🛒 Spent ${nf(r.spent, lang)} FLOWER` : `🛒 Gastou ${nf(r.spent, lang)} FLOWER`);
  if (r.coins) {
    const up = r.coins > 0;
    lines.push(en
      ? `🪙 ${up ? 'Earned' : 'Spent'} ${nf(Math.abs(r.coins), lang, 0)} coins = ${signed(r.coinsFlower, lang)} FLOWER`
      : `🪙 ${up ? 'Ganhou' : 'Gastou'} ${nf(Math.abs(r.coins), lang, 0)} moedas = ${signed(r.coinsFlower, lang)} FLOWER`);
  }
  const profit = r.profit >= 0;
  lines.push(en
    ? `${profit ? '📈 Day profit' : '📉 Day loss'}: ${signed(r.profit, lang)} FLOWER`
    : `${profit ? '📈 Lucro do dia' : '📉 Prejuízo do dia'}: ${signed(r.profit, lang)} FLOWER`);
  return {
    title: en ? `📊 Day summary ${dayLabel(r.day, lang)}` : `📊 Resumo do dia ${dayLabel(r.day, lang)}`,
    body: lines.join('\n'),
  };
}
