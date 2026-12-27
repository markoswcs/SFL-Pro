import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestTeam, fighter, hitDamage, MON, MONS, rankAgainst, simulate, SKILL, statsAt, strongAgainst, typeMult, TYPES, weakAgainst } from '../src/lib/yakkaBattle.js';
import data from '../src/data/yakkamon.json' with { type: 'json' };

const id = name => MONS.find(m => m.name === name).id;

test('tabela de tipos igual à do jogo (13 tipos)', () => {
  const table = {
    dragon: ['fire wind dark', 'electric spirit normal'], water: ['fire rock psychic', 'grass electric normal ice'], grass: ['dragon water rock spirit', 'fire dark normal bug'],
    fire: ['grass rock ice', 'dragon water psychic'], rock: ['fire electric ice', 'dragon grass psychic'], wind: ['rock bug', 'dragon grass fire electric'],
    electric: ['water wind dark', 'rock ice bug'], dark: ['electric psychic spirit', 'bug'], psychic: ['spirit bug', 'dragon wind dark'], spirit: ['grass normal ice', 'fire dark psychic'],
    normal: ['dragon dark', 'water spirit'], ice: ['water normal bug', 'dragon wind spirit'], bug: ['grass electric', 'water rock wind ice'],
  };
  assert.equal(TYPES.length, 13);
  for (const [type, [strong, weak]] of Object.entries(table)) {
    assert.deepEqual(strongAgainst(type).sort(), strong.split(' ').sort(), type);
    assert.deepEqual(weakAgainst(type).sort(), weak.split(' ').sort(), type);
  }
  assert.deepEqual([typeMult('water', 'fire'), typeMult('fire', 'water'), typeMult('fire', 'fire')], [1.6, 0.63, 1]);
});

test('atributos batem com as faixas publicadas no nível 30, classe S', () => {
  // [nome, arquétipo, HP mín–máx, ATQ, DEF, VEL] de espécies de todas as raridades
  for (const [name, arch, ...ranges] of [
    ['Pudge', 'balanced', [283, 307], [99, 107], [59, 64], [33, 36]], ['Conkar', 'tank', [335, 363], [38, 42], [106, 114], [14, 15]],
    ['Pipclaw', 'balanced', [302, 327], [81, 88], [73, 79], [26, 28]], ['Moogma', 'balanced', [330, 357], [65, 71], [73, 79], [23, 25]],
  ]) {
    const [lo, hi] = [0.95, 1].map(quality => statsAt(id(name), 30, { arch, quality }));
    ranges.forEach(([a, b], i) => { assert.equal(lo[i], a, `${name} mínimo ${i}`); assert.equal(hi[i], b, `${name} máximo ${i}`); });
  }
  const top = [['Woogett', 'balanced', 583, 108, 55, 54], ['Fumafox', 'balanced', 361, 102, 119, 37], ['Lunasaw', 'balanced', 539, 149, 142, 80], ['Raigo', 'glassCannon', 318, 455, 98, 113], ['Salu', 'tank', 802, 63, 272, 19], ['Follish', 'swift', 156, 166, 45, 95]];
  for (const [name, arch, ...stats] of top) assert.deepEqual(statsAt(id(name), 30, { arch, quality: 1 }), stats, name);
});

test('dano: tipo muda o golpe e Espírito ignora a defesa', () => {
  const f = (name, lv = 20) => fighter({ id: id(name), lv });
  const water = f('Pipclaw');
  assert.ok(hitDamage(water, f('Moogma')) > hitDamage({ ...water, auto: { ...water.auto, type: 'normal' } }, f('Moogma')));
  const cap = f('Capamori'), foe = f('Arok');
  const soft = { ...foe, stats: [foe.stats[0], foe.stats[1], 0, foe.stats[3]] };
  assert.equal(hitDamage(cap, foe), hitDamage(cap, { ...soft, stats: [1, 1, 0, 1] }));
});

test('simulação: quem é mais forte vence, espelho é equilibrado e o alcance conta', () => {
  const f = (name, lv) => fighter({ id: id(name), lv });
  assert.ok(simulate([f('Pudge', 30)], [f('Pudge', 5)]).margin > 0.5);
  assert.ok(simulate([f('Pudge', 5)], [f('Pudge', 30)]).margin < -0.5);
  for (const m of MONS) assert.ok(Math.abs(simulate([fighter({ id: m.id, lv: 20 })], [fighter({ id: m.id, lv: 20 })]).margin) < 0.25, m.name);
  // Corpo a corpo não alcança do fundo: o mesmo lutador fortíssimo decide a luta no meio e fica parado atrás.
  const hero = { ...f('Pudge', 10), stats: [200, 9999, 50, 30] };
  const at = team => simulate(team, [f('Salu', 30)]).secs;
  assert.equal(MON[id('Pudge')].auto.reach, 'melee');
  assert.ok(at([f('Arok', 30), hero, f('Arok', 30)]) < at([f('Arok', 30), f('Arok', 30), hero]));
});

test('contra Moogma (Fogo), os melhores não apanham mais por tipo', () => {
  const rank = rankAgainst([{ id: id('Moogma'), lv: 20 }], { level: 20, ids: MONS.filter(m => m.rarity === 'common').map(m => m.id) });
  const strong = rank.filter(r => r.each[0].deal > 1).map(r => rank.indexOf(r));
  const weak = rank.filter(r => r.each[0].deal < 1).map(r => rank.indexOf(r));
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(avg(strong) < avg(weak), 'vantagem de tipo sobe no ranking');
});

test('equipe para todos os combates de ginásio, sem demorar', () => {
  const t0 = performance.now();
  for (const g of data.gyms) for (const b of g.battles) {
    const lv = Math.min(30, Math.max(...b.foes.map(f => f.lv)) + 3);
    const team = bestTeam(b.foes, { level: lv });
    assert.equal(new Set(team.ids).size, 3);
  }
  assert.ok((performance.now() - t0) / 87 < 400);
});

test('dados completos e bilíngues, sem referência quebrada', () => {
  assert.equal(MONS.length, 39);
  assert.equal(data.skills.length, 375);
  for (const s of data.skills) { assert.ok(s.n.pt && s.n.en && s.d.pt && s.d.en, s.id); for (const w of s.who ?? []) assert.ok(MON[w], `${s.id}: ${w}`); }
  for (const m of MONS) { assert.equal(m.arch.reduce((n, a) => n + a[1], 0), 100, m.name); for (const k of [...m.own, ...(m.pool ?? []).map(p => p[0]), m.auto.skill]) assert.ok(SKILL[k], `${m.name}: ${k}`); }
  for (const g of data.gyms) for (const b of g.battles) for (const f of b.foes) { assert.ok(MON[f.id]); for (const k of f.skills) assert.ok(SKILL[k], k); }
  for (const o of data.orders) for (const [, item] of o.ask) assert.ok(data.items[item], item);
});

test('busca: acento, erro de digitação e intenção', async () => {
  const { search, readIntent } = await import('../src/lib/yakkaSearch.js');
  const top = (q, lang) => { const r = search(q, lang)[0]; return `${r?.kind}:${r?.id}`; };
  assert.deepEqual(readIntent('qual yakkamon é mais forte contra o Moogma?'), { mon: 'blazhos', type: null, against: true, where: false });
  assert.deepEqual(readIntent('who beats mogma'), { mon: 'blazhos', type: null, against: true, where: false });
  assert.deepEqual(readIntent('onde capturar conkar'), { mon: 'spudling', type: null, against: false, where: true });
  assert.equal(readIntent('melhor contra fogo').type, 'fire');
  assert.equal(readIntent('melhor contra rocha').type, 'rock');
  assert.equal(readIntent('como sacar flower').mon, null);
  assert.equal(top('moogma'), 'mon:blazhos');
  assert.equal(top('mogma'), 'mon:blazhos');
  assert.equal(top('expansao 14'), 'expansion:14');
  assert.equal(top('expansion 14', 'en'), 'expansion:14');
  assert.equal(top('envenenar'), 'status:poison');
  assert.equal(top('geologo'), 'skill:geologist');
  assert.equal(top('comedouro'), 'recipe:4');
  assert.equal(top('saques'), 'topic:flower');
  assert.equal(top('shiny'), 'topic:colors');
  assert.equal(top('ovo'), 'topic:egg');
  assert.equal(search('zzzzqq').length, 0);
});

test('guia: tabelas ligadas aos dados e concurso de caça', async () => {
  const g = await import('../src/lib/yakkaGuide.js');
  const known = k => k === 'coins' || data.items[k];
  assert.ok([...g.EXPANSIONS, ...g.RECIPES].every(x => Object.keys(x.cost).every(known)));
  assert.equal(g.EXPANSIONS.reduce((s, e) => s + e.xp, 0), 3500);
  assert.equal(g.TRAINER_XP.reduce((a, b) => a + b), 23215);
  assert.ok(g.JOBS.every(j => j.skills.every(k => data.skills.some(s => s.id === k))));
  assert.ok(g.TOPICS.every(x => x.body.pt.length === x.body.en.length && g.GROUP[x.group]));
  assert.ok(g.EXPANSIONS.filter(e => e.gym).every(e => data.gyms.some(x => x.id === e.gym)));
  const day = (y, m, d) => g.nextContest(Date.UTC(y, m, d, 5)).id;
  assert.deepEqual([day(2026, 11, 27), day(2026, 11, 28), day(2027, 0, 3), day(2027, 0, 19), day(2027, 4, 11)], ['aratapata', 'waddla', 'arok', 'aratapata', 'abab']);
});

test('meus Yakkamon: nível e classe cadastrados mudam a recomendação', async () => {
  const { CLASSES, classQuality } = await import('../src/lib/yakkaBattle.js');
  assert.equal(CLASSES.join(''), 'SABCDEF');
  assert.ok(classQuality('S') > classQuality('C') && classQuality('C') > classQuality('F'));
  const foe = [{ id: id('Moogma'), lv: 20 }], ids = [id('Pipclaw'), id('Conkar')];
  const margin = mine => rankAgainst(foe, { level: 20, ids, mine }).find(r => r.id === ids[0]).margin;
  assert.ok(margin({ [ids[0]]: { lv: 20, cls: 'S' } }) > margin({ [ids[0]]: { lv: 20, cls: 'F' } }));
  assert.ok(margin({ [ids[0]]: { lv: 30 } }) > margin({ [ids[0]]: { lv: 10 } }));
  // Um Planta muito acima do nível passa à frente do Água fraco, mesmo com o tipo contra.
  assert.equal(rankAgainst(foe, { level: 20, ids, mine: { [ids[0]]: { lv: 3, cls: 'F' }, [ids[1]]: { lv: 30, cls: 'S' } } })[0].id, ids[1]);
  assert.equal(bestTeam([foe[0], foe[0]], { level: 20, ids, mine: {} }).ids.length, 2);
});

test('início: tarefas de Natal e fim da Sobrevivência', async () => {
  const { survivalEnd, xmasToday } = await import('../src/lib/yakkaGuide.js');
  assert.equal(xmasToday(Date.UTC(2026, 11, 27, 14)).catches, 20);
  assert.equal(xmasToday(Date.UTC(2026, 11, 30, 23, 59)).catches, 30);
  assert.equal(xmasToday(Date.UTC(2027, 0, 1)), null);
  assert.equal(survivalEnd(Date.UTC(2026, 11, 27, 14)), Date.UTC(2026, 11, 28));
  assert.equal(survivalEnd(Date.UTC(2026, 11, 28)), Date.UTC(2027, 0, 4));
});

test('textos: separa os elementos citados sem confundir com recursos da fazenda', async () => {
  const { typeParts } = await import('../src/lib/yakkaGuide.js');
  const types = (text, lang = 'pt') => typeParts(text, lang).filter(x => x.type).map(x => x.type);
  assert.deepEqual(typeParts('Leve Planta ou Fogo.', 'pt'), ['Leve ', { type: 'grass', text: 'Planta' }, ' ou ', { type: 'fire', text: 'Fogo' }, '.']);
  assert.deepEqual(types('Melhor contra água'), ['water']);
  assert.deepEqual(types('Poço de água, só pelo tipo Água.'), ['water']);
  assert.deepEqual(types('Ganhe +1 Água a cada 3 de Água coletadas.'), []);
  assert.deepEqual(types('Water well, Water types only.', 'en'), ['water']);
  assert.deepEqual(types('Catch 2 to 5 Water Yakkamon', 'en'), ['water']);
  assert.deepEqual(types('Gain +1 Water for every 3 Water gathered. Find 1 Wood, Grass or Berry.', 'en'), []);
  assert.deepEqual(types('1) a Grass on Grass; 2) a Fire only cooking', 'en'), ['grass', 'fire']);
});

test('achar a luta pelos rivais', async () => {
  const { findBattles, GYM_MONS } = await import('../src/lib/yakkaBattle.js');
  const name = x => `${x.gym.id}/${x.i + 1}`;
  const trio = findBattles(['aratabota', 'bruin', 'orodoron']); // em qualquer ordem
  assert.deepEqual(trio.map(name), ['bramble-farEast/3', 'mistmere-east/3', 'mistmere-farEast/3']);
  assert.deepEqual(trio.map(x => x.foes[0].lv), [14, 21, 23]);
  assert.equal(name(findBattles(['spudling'])[0]), 'clover-floor1/1'); // sozinho vem antes das duplas
  assert.deepEqual(findBattles(['arok', 'arok']), []); // repetido precisa existir duas vezes na luta
  assert.deepEqual(findBattles([]), []);
  assert.ok(GYM_MONS.length > 10 && GYM_MONS.every(id => findBattles([id]).length));
});
