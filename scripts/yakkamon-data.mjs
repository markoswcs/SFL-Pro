// Refaz src/data/yakkamon.json (espécies, habilidades, captura, ginásios e pedidos do Yakkamon).
//   node scripts/yakkamon-data.mjs
// O jogo não tem API pública de dados: os números vêm das páginas da PrimerasCripto (ferramenta da
// comunidade, citada no app). Se a estrutura delas mudar, as conferências do fim param o script
// antes de gravar. Textos do guia e tabelas fixas ficam em src/lib/yakkaGuide.js.
import { writeFileSync } from 'node:fs';

const PATHS = {
  pt: { dex: 'yakkadex', skills: 'habilidades', battle: 'guia-de-combate', gyms: 'ginasios', catch: 'onde-capturar', orders: 'recursos' },
  en: { dex: 'yakkadex', skills: 'skills', battle: 'battle-guide', gyms: 'gyms', catch: 'where-to-catch', orders: 'resources' },
};
const load = async (lang, page) => {
  const res = await fetch(`https://primerascripto.com/${lang}/yakkamon/${PATHS[lang][page]}/`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${lang}/${page}: ${res.status}`);
  return res.text();
};
const pages = {};
await Promise.all(['pt', 'en'].flatMap(l => Object.keys(PATHS[l]).map(async p => { (pages[l] ??= {})[p] = await load(l, p); })));

const ENT = { amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ' };
const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
const text = html => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const lines = html => html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '').split(/<\/(?:p|div|li|h\d|section|header|dl|dt|summary)>|<br[^>]*>/).map(text).filter(Boolean);
const attr = (html, name) => html.match(new RegExp(`${name}="([^"]*)"`))?.[1];
const blocks = (html, start) => html.split(start).slice(1).map(b => start + b);
const both = fn => ({ pt: fn('pt'), en: fn('en') });

// ---------- habilidades ----------
const skillsOf = lang => Object.fromEntries(blocks(pages[lang].skills, '<li class="yks-card"').map(b => {
  const lv = text(b.match(/yks-tag--lv"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '').match(/\d+/g)?.map(Number);
  return [attr(b, 'data-yks-card'), {
    kind: attr(b, 'data-kind') === 'battle' ? 'battle' : 'farm', type: attr(b, 'data-type'), rarity: attr(b, 'data-rarity'), pool: attr(b, 'data-pool'),
    who: (attr(b, 'data-learners') ?? '').split(/[ ,]+/).filter(Boolean),
    power: Number(text(b.match(/yks-power"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '').match(/\d+/)?.[0]) || undefined,
    lv, name: text(b.match(/<b[^>]*>([\s\S]*?)<\/b>/)[1]), desc: text(b.match(/yks-card__desc"[^>]*>([\s\S]*?)<\/p>/)[1]),
    when: text(b.match(/yks-tag--when"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '').replace(/^[^:]+: /, '') || undefined,
  }];
}));
const sk = both(skillsOf);
const skills = Object.entries(sk.pt).map(([id, s]) => ({ id, kind: s.kind, type: s.type, rarity: s.rarity, pool: s.pool, who: s.who.length ? s.who : undefined, power: s.power, lv: s.lv, n: { pt: s.name, en: sk.en[id].name }, d: { pt: s.desc, en: sk.en[id].desc }, w: s.when && { pt: s.when, en: sk.en[id].when } }));

// ---------- espécies ----------
const battle = both(l => JSON.parse(pages[l].battle.match(/<script[^>]*application\/json[^>]*>([\s\S]*?)<\/script>/)[1]));
const arches = battle.pt.archetypes;
const archId = Object.fromEntries(Object.entries(battle.pt.archetypeNames).map(([k, v]) => [v, k]));
const sheets = both(l => Object.fromEntries(blocks(pages[l].dex, '<article class="ykp-panel ykd-sheet"').map(b => [attr(b, 'data-ykd-sheet'), b])));

// Itens: nome em inglês → id; o mesmo pedido nas duas línguas liga os nomes.
const items = {};
const itemId = en => en.toLowerCase().replace(/ · common$/, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
const stack = (pt, en) => {
  const p = pt?.match(/^([\d.,]+) (.+?)(?: Uma refeição.*)?$/), e = en?.match(/^([\d.,]+) (.+?)(?: One feed.*)?$/);
  if (!p || !e) return undefined;
  const id = itemId(e[2]);
  items[id] ??= { pt: p[2], en: e[2] };
  return [Number(e[1].replace(/,/g, '')), id];
};

const ZONES = { 'Clover Meadow': 'clover', 'Bramble Fields': 'bramble', 'Mistmere Marsh': 'mistmere' };
const catchLines = both(l => Object.fromEntries(blocks(pages[l].catch.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ''), 'id="ykc-sheet-').map(b => [b.match(/ykc-sheet-([\w]+)/)[1], text(b.replace(/<\/(?:p|div|li|h\d|section|header|dl|dt|dd|summary)>|<br[^>]*>/g, ' ¦ '))])));

function catchOf(id) {
  const pt = catchLines.pt[id], en = catchLines.en[id];
  if (!en) return undefined;
  // O preço de "Capturar" repete as mesmas frases depois; vale só o trecho das refeições (o "Acalmar" vem depois dele).
  const meals = { pt: pt.split('Fica cheio')[0], en: en.split('It is full')[0] };
  const pick = (re1, re2) => stack(meals.pt.match(re1)?.[1], meals.en.match(re2)?.[1]);
  const Q = '([\\d.,]+ [^¦]+?)';
  const zone = Object.keys(ZONES).find(z => en.includes(z));
  const spots = l => (l === 'pt' ? pt : en).match(l === 'pt' ? /(?:Extremo oeste|Extremo leste|Oeste|Leste|Centro) · (?:Em cima|No meio|Embaixo)/g : /(?:Far West|Far East|West|East|Cent(?:re|er)) · (?:Top|Middle|Bottom)/g);
  const hints = l => [...(l === 'pt' ? pt : en).matchAll(l === 'pt' ? /(Capture [^¦“]+?) ¦? ?“([^”]+)”/g : /(Catch [^¦“]+?) ¦? ?“([^”]+)”/g)].map(m => m[1].trim());
  return {
    zone: ZONES[zone], spots: { pt: [...new Set(spots('pt'))], en: [...new Set(spots('en'))] },
    when: /Night-time only/.test(en) ? 'night' : /Daytime only|Day-time only/.test(en) ? 'day' : 'any',
    mood: /\bAgitated\b/.test(en) ? 'agitated' : /\bTimid\b/.test(en) ? 'timid' : 'friendly',
    first: pick(new RegExp(`Seu primeiro (?:¦ )?${Q} ¦`), new RegExp(`Your first(?: one)? (?:¦ )?${Q} ¦`)),
    feed: pick(new RegExp(`(?:Cada|cada) refeição (?:¦ )?${Q} ¦`), new RegExp(`(?:Each|each) feed (?:¦ )?${Q} ¦`)),
    again: pick(new RegExp(`Quando você já tiver um (?:¦ )?${Q} ¦`), new RegExp(`Once you have one (?:¦ )?${Q} ¦`)),
    calm: stack(pt.match(new RegExp(`Acalmar (?:¦ )?${Q} (?:¦|Tira)`))?.[1], en.match(/Calm (?:¦ )?(\d[\d.,]* [^¦%]+?) (?:¦|Takes)/)?.[1]),
    share: Number(en.match(/(\d+)% of spawns/)?.[1]) || undefined,
    feeds: Number(en.match(/full after (\d+) feeds/)?.[1]) || undefined,
    gems: Number(en.match(/Gem Snack (?:¦ )?(\d+)/)?.[1]) || undefined,
    hints: hints('en').length ? { pt: hints('pt'), en: hints('en') } : undefined,
  };
}

const mons = battle.pt.species.filter(s => s.roster).map(s => {
  const p = sheets.pt[s.id], e = sheets.en[s.id];
  const own = [...p.matchAll(/#sk-([\w-]+)"/g)].map(m => m[1]);
  const auto = battle.pt.basicAttacks[s.id];
  const blurb = both(l => text((l === 'pt' ? p : e).match(/ykd-blurb"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''));
  return {
    id: s.id, no: Number(text(p.match(/ykd-sheet__no"[^>]*>([\s\S]*?)<\/span>/)[1]).slice(1)), name: s.name, type: s.type, rarity: s.rarity,
    base: ['hp', 'atk', 'def', 'spd'].map(k => s.base[k]),
    arch: [...p.matchAll(/ykd-archs__pct"[^>]*>(\d+)%<\/span>\s*<b[^>]*>([^<]+)<\/b>/g)].map(m => [archId[m[2].trim()], Number(m[1])]),
    auto: { skill: auto.skill, type: auto.type, power: auto.power, reach: auto.reach },
    blurb, own: [...new Set(own)], pool: battle.pt.pools[s.id]?.map(([k, chance, lv]) => [k, Math.round(chance * 100), lv]),
    catch: catchOf(s.id),
  };
});

// ---------- ginásios ----------
// Os combates vêm do guia de combate; moedas e XP, da página de ginásios, na mesma ordem.
const pays = pages.en.gyms.split(/<li class="ykg-battle(?=[" ])/).slice(1).map(b => [...b.matchAll(/ykg-pay[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map(m => Number(text(m[1]).replace(/\D/g, ''))));
let at = 0;
const GROUPS = ['farm', 'clover', 'bramble', 'mistmere'];
const gyms = battle.pt.gyms.flatMap((g, gi) => g.gyms.map((x, xi) => ({
  id: x.id, group: GROUPS[gi], n: { pt: x.label, en: battle.en.gyms[gi].gyms[xi].label },
  battles: x.battles.map(foes => { const [coins, xp] = pays[at++] ?? []; return { coins, xp, foes: foes.map(f => ({ id: f.species, lv: f.level, arch: f.archetype ?? undefined, tier: f.tierPercent ?? undefined, stats: f.stats ? ['hp', 'atk', 'def', 'spd'].map(k => f.stats[k]) : undefined, reserve: f.reserve || undefined, skills: f.skills, nick: f.nickname ?? undefined })) }; }),
})));

// ---------- pedidos ----------
const orderOf = l => blocks(pages[l].orders, '<li class="ykr-order"').map(b => ({
  coins: Number(attr(b, 'data-coins')), name: text(b.match(/<b[^>]*>([\s\S]*?)<\/b>/)[1]),
  asks: [...(b.match(/ykr-order__asks"[^>]*>([\s\S]*?)<\/div>/)?.[1].split(/ykr-order__(?:raw|net|made)/)[0] ?? '').matchAll(/<span class="ykr-item"[^>]*>([\s\S]*?)<\/span>/g)].map(m => text(m[1])),
  n: (attr(b, 'data-asks') ?? '').split(/[ ,]+/).filter(Boolean).length,
}));
const od = both(orderOf);
const orders = od.pt.map((o, i) => ({ n: { pt: o.name, en: od.en[i].name }, ask: o.asks.slice(0, o.n).map((a, j) => stack(a, od.en[i].asks[j])), coins: o.coins }));

const data = {
  power: battle.pt.growth.power, step: battle.pt.growth.rarityStep, gap: battle.pt.growth.rankGap,
  tiers: battle.pt.growth.tiers.map(t => ({ id: t.id, min: t.min, max: t.max, chance: t.chance })),
  arches, chart: battle.pt.chart, duel: battle.pt.duel, cap: battle.pt.cap, items, mons, skills, gyms, orders,
};

// ---------- conferências ----------
const need = (ok, msg) => { if (!ok) throw new Error(`Página mudou de formato: ${msg}`); };
need(mons.length >= 39, `${mons.length} espécies`);
need(skills.length >= 375 && skills.every(s => s.n.pt && s.n.en && s.d.pt && s.d.en && s.lv), 'habilidades');
need(skills.filter(s => s.kind === 'farm' && s.w?.en).length > 40, 'condição das habilidades');
need(at === pays.length && gyms.every(g => g.battles.every(b => b.coins > 0 && b.xp > 0)), `ginásios ${at}/${pays.length}`);
need(orders.length >= 219 && orders.every(o => o.coins > 0 && o.ask.length && o.ask.every(Boolean)), 'pedidos');
need(Object.keys(items).every(k => k.length < 25), 'nome de item');
need(mons.filter(m => m.catch?.feed).every(m => m.catch.zone && m.catch.spots.pt.length && m.catch.gems), 'captura');
writeFileSync(new URL('../src/data/yakkamon.json', import.meta.url), JSON.stringify(data));
console.log(`${mons.length} espécies, ${skills.length} habilidades, ${gyms.length} ginásios (${at} combates), ${orders.length} pedidos, ${Object.keys(items).length} itens; com captura: ${mons.filter(m => m.catch?.feed).length}`);
