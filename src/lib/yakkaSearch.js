// Busca do guia do Yakkamon: sem acento, tolerante a erro de digitação e com intenção
// ("quem ganha do Moogma", "onde capturar Conkar", "contra fogo").
import data from '../data/yakkamon.json' with { type: 'json' };
import { MON, MONS } from './yakkaBattle.js';
import { EXPANSIONS, JOBS, RARITY, RECIPES, RESOURCE, STATION, STATUS, TOPICS, TYPE, ZONE } from './yakkaGuide.js';

export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = s => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
const STOP = new Set('a o as os um uma de do da dos das e em no na nos nas por para pra pro com que qual quais meu minha seu sua eu ele ela mais se the an of to in on at for with is are my which what who it how do does i como yakkamon yakkamons yakka ao aos'.split(' '));

/** Distância de edição limitada (com troca de letras vizinhas); passa de `max` = não serve. */
function typo(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = row;
  }
  return prev[b.length];
}
const slack = n => (n >= 7 ? 2 : n >= 4 ? 1 : 0);

/** 1 = palavra igual, 0,8 = começo, 0,5 = com erro de digitação, 0 = nada. */
function hit(token, list) {
  let best = 0;
  for (const w of list) {
    if (w === token) return 1;
    if (token.length >= 2 && w.startsWith(token)) best = Math.max(best, 0.8);
    else if (best < 0.5 && slack(token.length) && typo(token, w, slack(token.length)) <= slack(token.length)) best = 0.5;
  }
  return best;
}

/** Espécie digitada: aceita começo do nome (3+ letras) e pequenos erros. */
export function findMon(token) {
  if (token.length < 3) return null;
  const exact = MONS.find(m => plain(m.name) === token);
  if (exact) return exact.id;
  const start = MONS.filter(m => plain(m.name).startsWith(token));
  if (start.length === 1) return start[0].id;
  if (start.length || token.length < 4) return null;
  const near = MONS.map(m => [typo(token, plain(m.name), slack(token.length)), m.id]).filter(([d]) => d <= slack(token.length)).sort((a, b) => a[0] - b[0]);
  return near.length && (near.length === 1 || near[0][0] < near[1][0]) ? near[0][1] : null;
}
const TYPE_WORDS = Object.entries(TYPE).flatMap(([id, n]) => [[plain(n.pt), id], [plain(n.en), id]]).concat([['rocha', 'rock'], ['aquatico', 'water'], ['gelado', 'ice'], ['trevas', 'dark'], ['escuro', 'dark'], ['fantasma', 'spirit'], ['fuego', 'fire'], ['hielo', 'ice']]);

const AGAINST = /\b(contra|ganh\w*|venc\w*|derrot\w*|bat\w*|melhor\w*|fort\w*|frac\w*|fraqueza\w*|enfrent\w*|lut\w*|mat\w*|counter\w*|beat\w*|against|versus|vs|best|strong\w*|weak\w*|fight\w*|win\w*|defeat\w*)\b/;
const WHERE = /\b(onde|captur\w*|peg\w*|ach\w*|encontr\w*|com(e|ida|er)|aliment\w*|acalm\w*|aparec\w*|catch\w*|caught|where|find|food|feed|eats?|spawn\w*)\b/;

/** O que a pessoa quer: { mon, type, against, where }. */
export function readIntent(q) {
  const list = words(q), text = list.join(' ');
  // Palavra de comando ("melhor", "bate") nunca vira nome de espécie por semelhança.
  const names = list.filter(w => !STOP.has(w) && !AGAINST.test(w) && !WHERE.test(w));
  const type = names.map(w => TYPE_WORDS.find(([n]) => n === w)?.[1]).find(Boolean) ?? null;
  const mon = names.filter(w => !TYPE_WORDS.some(([n]) => n === w)).map(findMon).find(Boolean) ?? null;
  return { mon, type: mon ? null : type, against: AGAINST.test(text), where: WHERE.test(text) };
}

const L = (o, lang) => o?.[lang] ?? o?.pt ?? '';
const docsFor = {};
/** Tudo o que se pode achar, uma vez por idioma. */
export function docs(lang) {
  if (docsFor[lang]) return docsFor[lang];
  const name = id => L(data.items[id], lang) || id;
  const cost = c => Object.keys(c).filter(k => k !== 'coins').map(name).join(' ');
  const out = [];
  const add = (kind, id, title, extra, body, ref) => out.push({ kind, id, title, ref, t: words(title), k: words(extra), b: [...new Set(words(body))] });
  for (const m of MONS) add('mon', m.id, m.name, `${L(TYPE[m.type], lang)} ${L(RARITY[m.rarity], lang)} ${m.type === 'rock' ? 'rocha' : ''} ${m.catch ? L(ZONE[m.catch.zone], lang) : ''}`, L(m.blurb, lang), m);
  for (const t of TOPICS) add('topic', t.id, L(t.n, lang), L(t.k, lang), L(t.body, lang).join(' '), t);
  for (const s of STATUS) add('status', s.id, L(s.n, lang), '', L(s.d, lang), s);
  for (const j of JOBS) add('job', j.id, L(j.n, lang), lang === 'en' ? 'job work farm skills' : 'trabalho fazenda habilidades', '', j);
  for (const id of Object.keys(data.items)) add('item', id, name(id), '', L(RESOURCE[id], lang), { id });
  RECIPES.forEach((r, i) => add('recipe', i, L(r.n, lang), `${L(STATION[r.at], lang)} ${lang === 'en' ? 'recipe craft' : 'receita fabricar'}`, `${cost(r.cost)} ${L(r.d, lang)}`, r));
  for (const e of EXPANSIONS) add('expansion', e.n, `${lang === 'en' ? 'Expansion' : 'Expansão'} ${e.n}`, lang === 'en' ? 'land' : 'terreno', `${cost(e.cost)} ${e.gives.map(g => L(g, lang)).join(' ')}`, e);
  for (const g of data.gyms) add('gym', g.id, `${g.group === 'farm' ? '' : `${L(ZONE[g.group], lang)} · `}${L(g.n, lang)}`, lang === 'en' ? 'gym tower' : 'ginasio torre', g.battles.flatMap(b => b.foes.map(f => MON[f.id].name)).join(' '), g);
  for (const s of data.skills) add('skill', s.id, L(s.n, lang), '', `${L(s.d, lang)} ${L(s.w, lang)} ${(s.who ?? []).map(w => MON[w]?.name).join(' ')}`, s);
  data.orders.forEach((o, i) => add('order', i, L(o.n, lang), lang === 'en' ? 'contract order' : 'pedido contrato', o.ask.map(a => name(a[1])).join(' '), o));
  return (docsFor[lang] = out);
}

const WEIGHT = { mon: 1.3, topic: 1.2, status: 1.15, job: 1.1, item: 1.1, recipe: 1, expansion: 1, gym: 0.9, skill: 0.95, order: 0.8 };
/** Resultados da busca, do melhor para o pior. Todas as palavras precisam aparecer (menos as de ligação). */
export function search(q, lang = 'pt') {
  let tokens = words(q).filter(w => !STOP.has(w));
  if (!tokens.length) tokens = words(q);
  if (!tokens.length) return [];
  const all = docs(lang);
  const run = need => all.map(d => {
    let sum = 0, found = 0;
    for (const w of tokens) {
      const s = Math.max(3 * hit(w, d.t), 1.6 * hit(w, d.k), w.length > 2 ? 0.8 * (d.b.includes(w) ? 1 : d.b.some(x => x.startsWith(w)) ? 0.7 : 0) : 0);
      if (s) found++;
      sum += s;
    }
    if (found < need) return null;
    // Título inteiro coberto pela busca vale mais que título longo que só contém a palavra.
    return { ...d, score: (sum / tokens.length) * WEIGHT[d.kind] + 0.6 * Math.min(1, tokens.length / d.t.length) * (sum >= 2.4 ? 1 : 0) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  const strict = run(tokens.length);
  return strict.length || tokens.length === 1 ? strict : run(Math.ceil(tokens.length / 2));
}
