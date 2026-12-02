import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDaySummary, coinsPerFlower, dayReportText } from '../supabase/functions/_shared/daily.js';
import { groupTimers, isWanted, notificationText } from '../supabase/functions/_shared/farm-timers.js';

const at = h => Date.parse('2026-11-30T00:00:00Z') + h * 3600_000;

test('resumo do dia soma só o que aconteceu no dia (UTC) e fecha o lucro', () => {
  const r = buildDaySummary({
    day: '2026-11-30',
    sales: [
      { item: 'Leather', qty: 100, sfl: 10, tax: 0.75, at: at(2) },
      { item: 'Milk', qty: 200, sfl: 5, tax: 0.375, at: at(23.9) },
      { item: 'Leather', qty: 50, sfl: 5, tax: 0.375, at: at(10) },
      { item: 'Egg', qty: 1, sfl: 99, tax: 0, at: at(25) }, // já é o dia seguinte
    ],
    purchases: [{ item: 'Stone', qty: 200, sfl: 4.26, at: at(5) }, { item: 'Gold', qty: 1, sfl: 9, at: at(-1) }],
    coinsStart: 65000, coinsEnd: 65640, coinRate: 320,
  });
  assert.equal(r.salesCount, 3);
  assert.equal(r.salesNet, 18.5);
  assert.deepEqual(r.items, [['Milk', 200], ['Leather', 150]]);
  assert.equal(r.spent, 4.26);
  assert.equal(r.coins, 640);
  assert.equal(r.coinsFlower, 2);
  assert.equal(r.profit, 16.24);
});

test('texto do resumo como na imagem, com prejuízo quando negativo', () => {
  const r = buildDaySummary({ day: '2026-11-30', purchases: [{ item: 'Gold', qty: 1, sfl: 9, at: at(3) }], coinsStart: 1000, coinsEnd: 680, coinRate: 320 });
  const { title, body } = dayReportText(r, 'pt');
  assert.equal(title, '📊 Resumo do dia 30/11');
  assert.match(body, /Nenhuma venda/);
  assert.match(body, /Gastou 9,00 FLOWER/);
  assert.match(body, /Gastou 320 moedas = −1,00 FLOWER/);
  assert.match(body, /📉 Prejuízo do dia: −10,00 FLOWER/);
});

test('cotação das moedas pelo pacote mais barato', () => {
  assert.equal(coinsPerFlower({ coins: { 160: { coin: 160, sfl: 1 }, 64000: { coin: 64000, sfl: 200 } } }), 320);
  assert.equal(coinsPerFlower(null), 320);
});

test('aviso do resumo só com ativação e com o texto do resumo', () => {
  const report = buildDaySummary({ day: '2026-11-30', sales: [{ item: 'Milk', qty: 10, sfl: 1, tax: 0.075, at: at(1) }] });
  const timer = { key: 'dayReport:2026-11-30', category: 'dayReport', name: 'Day summary', image: 'Flower', readyAt: at(24), count: 1, amount: 1, meta: report };
  assert.equal(isWanted({ enabled: true, categories: {} }, 'dayReport', 'Day summary'), false);
  assert.equal(isWanted({ enabled: true, categories: {}, optIn: { dayReport: true } }, 'dayReport', 'Day summary'), true);
  const text = notificationText(groupTimers([timer])[0], 'pt');
  assert.equal(text.title, '📊 Resumo do dia 30/11');
  assert.match(text.body, /Lucro do dia: \+0,93 FLOWER/);
});
