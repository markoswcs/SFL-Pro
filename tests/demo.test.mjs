import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractTimers } from '../supabase/functions/_shared/farm-timers.js';
import { shiftDates } from '../src/lib/demo.js';

const demo = JSON.parse(readFileSync(new URL('../fixtures/demo-farm.json', import.meta.url)));

test('fazenda de exemplo não leva dados pessoais', () => {
  for (const k of ['username', 'discord', 'telegram', 'mailbox', 'conversations', 'referrals', 'settings']) assert.ok(!(k in demo.farm), k);
  assert.ok(!JSON.stringify(demo).includes('vezgo'));
  assert.ok(!/(?<![.\d])\d{15,}/.test(JSON.stringify(demo)), 'número de fazenda ou de personagem');
});

test('horários do exemplo ficam em volta de agora', () => {
  const now = Date.now();
  const timers = extractTimers(shiftDates(demo.farm, now - demo.takenAt));
  const antes = extractTimers(demo.farm);
  assert.ok(timers.length >= antes.length); // vencidos há muito tempo somem da lista
  assert.ok(timers.filter(t => t.readyAt > now).length >= 5, 'precisa ter itens crescendo');
  assert.ok(timers.filter(t => t.readyAt > now && t.readyAt < now + 3 * 86_400_000).length >= 5);
});

test('só datas mudam', () => {
  assert.deepEqual(shiftDates({ a: 5, b: '12.5', c: 1_700_000_000_000, '2026-08-03': { d: '2026-08-03' } }, 86_400_000), { a: 5, b: '12.5', c: 1_700_086_400_000, '2026-08-04': { d: '2026-08-04' } });
});
