// Contas de combate do Yakkamon, com os parâmetros do próprio jogo (src/data/yakkamon.json).
// É uma estimativa: conta atributos, tipos, alcance e velocidade dos golpes básicos, sem as
// habilidades, que dependem do sorteio de cada Yakkamon e da hora em que são usadas.
import data from '../data/yakkamon.json' with { type: 'json' };

export const MONS = data.mons;
export const MON = Object.fromEntries(MONS.map(m => [m.id, m]));
export const SKILL = Object.fromEntries(data.skills.map(s => [s.id, s]));
export const TYPES = ['normal', 'grass', 'water', 'fire', 'rock', 'wind', 'electric', 'bug', 'ice', 'dark', 'psychic', 'spirit', 'dragon'];
const RARITIES = ['common', 'uncommon', 'exotic', 'rare', 'legendary'];
const { duel, chart, arches, tiers } = data;
export const MAX_LEVEL = data.cap;
const USUAL = 0.7; // classe C, a que o jogo dá aos rivais sem classe própria

/** Quanto um golpe do tipo `atk` causa em quem é do tipo `def`: 1,6 / 1 / 0,63. */
export function typeMult(atk, def) {
  if (chart[def]?.resists.includes(atk)) return duel.resistPct / 100;
  if (chart[atk]?.strongAgainst.includes(def)) return duel.superPct / 100;
  return 1;
}
export const strongAgainst = type => TYPES.filter(x => typeMult(type, x) > 1);
export const weakAgainst = type => TYPES.filter(x => typeMult(type, x) < 1);
export const weakTo = type => TYPES.filter(x => typeMult(x, type) > 1);
export const resists = type => TYPES.filter(x => typeMult(x, type) < 1);

// A força total depende só da raridade e da classe; a espécie e o arquétipo dizem como ela se divide.
function powerFactor(mon, arch, quality) {
  const list = [...tiers].sort((a, b) => a.min - b.min);
  const i = Math.max(0, list.findIndex(t => quality <= t.max));
  const pos = i + (Math.min(list[i].max, Math.max(list[i].min, quality)) - list[i].min) / (list[i].max - list[i].min + data.gap);
  const total = ['hp', 'atk', 'def', 'spd'].reduce((s, k, j) => s + mon.base[j] * arch[k], 0);
  return Math.round(data.power.base * data.power.perStep ** (data.step * RARITIES.indexOf(mon.rarity) + pos) / total * 1000) / 1000;
}

/** Atributos [HP, ATQ, DEF, VEL] de uma espécie num nível. */
export function statsAt(id, level, { arch = 'balanced', quality = USUAL } = {}) {
  const mon = MON[id], a = arches[arch];
  const f = powerFactor(mon, a, quality);
  const m = 1 + 98 * (Math.min(60, Math.max(1, level)) - 1) / 59; // 60 níveis espalhados na curva de 1 a 99
  const g = 0.5 + 0.35 * (m - 1) / 98;
  const grow = (base, share, k) => Math.floor(base * share * f * (0.05 + 0.95 * Math.log((m + k) / (1 + k)) / Math.log((99 + k) / (1 + k))));
  return [
    Math.max(1, Math.round(mon.base[0] * a.hp * f * (4 / 7) * (g / (1 - g)))),
    Math.max(1, grow(mon.base[1], a.atk, 8)), Math.max(1, grow(mon.base[2], a.def, 6)), Math.max(0, grow(mon.base[3], a.spd, 7)),
  ];
}

/** Um lutador pronto para a conta. `foe` aceita o formato dos ginásios (nível, arquétipo, classe e atributos fixos). */
export function fighter({ id, lv, arch, tier, stats }) {
  return { id, lv, type: MON[id].type, auto: MON[id].auto, stats: stats ?? statsAt(id, lv, { arch: arch ?? 'balanced', quality: tier ?? USUAL }) };
}

export const CLASSES = [...tiers].sort((a, b) => b.min - a.min).map(t => t.id);
/** Meio da faixa de uma classe (S a F), como o jogo mede: 0,35 a 1. */
export const classQuality = id => { const t = tiers.find(x => x.id === id); return t ? (t.min + t.max) / 2 : USUAL; };
/** O lutador da pessoa: nível e classe que ela cadastrou, ou o nível geral e classe C. */
export const myFighter = (id, level, mine) => fighter({ id, lv: mine?.[id]?.lv ?? level, tier: classQuality(mine?.[id]?.cls) });

/** Dano de um golpe básico. O tipo Espírito ignora a defesa. */
export function hitDamage(a, b) {
  const def = a.auto.type === duel.ignoresDefence ? 0 : b.stats[2];
  return Math.floor(a.auto.power * duel.autoPower * ((a.stats[1] + duel.statOffset) / (def + duel.statOffset)) * typeMult(a.auto.type, b.type)) + 1;
}

/** Tempo entre dois golpes (1 tick = 50 ms): cai conforme a velocidade. */
export function hitGap(spd) {
  const t = duel.autoGapBySpd;
  const i = t.findIndex(([s]) => s > spd);
  if (i === -1) return t.at(-1)[1];
  if (i === 0) return t[0][1];
  const [s0, g0] = t[i - 1], [s1, g1] = t[i];
  return Math.max(1, Math.round(g0 + (g1 - g0) * (Math.log1p(spd) - Math.log1p(s0)) / (Math.log1p(s1) - Math.log1p(s0))));
}

/**
 * Joga o combate só com golpes básicos. Todos miram o rival da frente; corpo a corpo só alcança
 * dos dois primeiros lugares; até 3 em campo e o resto na reserva.
 * `margin` vai de -1 (perde sem ferir) a 1 (vence sem se ferir).
 */
export function simulate(mine, theirs) {
  // Sai um golpe por vez em campo, num ritmo que acelera com mais gente lutando. O mais rápido abre;
  // no empate de velocidade o rival vai antes, para a conta não prometer vitória a mais.
  const side = (list, tie) => list.map(f => ({ f, hp: f.stats[0], next: duel.beatLockTicks, tie, dmg: new Map(), gap: hitGap(f.stats[3]) }));
  const A = side(mine, 1), B = side(theirs, 0);
  let la = [...A], lb = [...B]; // vivos, na ordem: frente, meio, fundo e reserva
  const field = line => line.slice(0, duel.teamSize);
  const can = line => field(line).filter((u, i) => u.f.auto.reach !== 'melee' || i <= duel.meleeReach);
  const left = s => s.reduce((n, u) => n + u.hp, 0) / s.reduce((n, u) => n + u.f.stats[0], 0);
  let t = 0, free = duel.beatLockTicks;
  while (la.length && lb.length) {
    let u = null, at = Infinity;
    for (const x of [...can(la), ...can(lb)]) {
      const when = Math.max(x.next, free);
      if (!u || when < at || (when === at && (x.next - u.next || u.f.stats[3] - x.f.stats[3] || x.tie - u.tie) < 0)) { u = x; at = when; }
    }
    if (at >= duel.capTicks) break;
    t = at;
    const target = (u.tie ? lb : la)[0];
    if (!u.dmg.has(target)) u.dmg.set(target, hitDamage(u.f, target.f));
    target.hp = Math.max(0, target.hp - u.dmg.get(target));
    u.next = t + u.gap;
    free = t + Math.max(duel.beatGapTicks, Math.floor(duel.fastTicks / (field(la).length + field(lb).length)));
    if (target.hp === 0) {
      // O próximo avança e a reserva entra; os dois lados esperam a troca.
      const enters = t + duel.switchInTicks + duel.beatLockTicks;
      const rest = (u.tie ? lb : la).slice(1);
      for (const x of [rest[0], rest[duel.teamSize - 1]]) if (x) x.next = Math.max(x.next, enters);
      if (u.tie) lb = rest; else la = rest;
      free = Math.max(free, enters);
    }
  }
  const a = left(A), b = left(B);
  return { margin: a - b, mine: a, theirs: b, secs: Math.round(t / 20), units: A.map(u => u.hp / u.f.stats[0]) };
}

export const verdict = margin => (margin > 0.12 ? 'win' : margin < -0.12 ? 'lose' : 'close');

/** Habilidades de combate que a espécie costuma ter e que batem forte no tipo do rival. */
export function goodSkills(id, foeTypes, level = MAX_LEVEL, n = 2) {
  return (MON[id].pool ?? [])
    .filter(([k, chance]) => { const s = SKILL[k]; return s?.power && s.lv[0] <= level && chance >= 3 && foeTypes.some(x => typeMult(s.type, x) > 1); })
    .sort((a, b) => b[1] * Math.min(80, SKILL[b[0]].power) - a[1] * Math.min(80, SKILL[a[0]].power))
    .slice(0, n).map(([k, chance]) => ({ ...SKILL[k], chance }));
}

/** Todas as espécies contra um ou mais rivais, da melhor para a pior (um contra um). */
export function rankAgainst(foes, { level, ids = MONS.map(m => m.id), mine } = {}) {
  const them = foes.map(fighter);
  return ids.map(id => {
    const me = myFighter(id, level, mine);
    const each = them.map(f => ({ id: f.id, ...simulate([me], [f]), deal: typeMult(me.auto.type, f.type), take: typeMult(f.auto.type, me.type) }));
    return { id, each, margin: each.reduce((s, r) => s + r.margin, 0) / each.length };
  }).sort((a, b) => b.margin - a.margin);
}

/** Melhor trio e a ordem dele (frente, meio, fundo) entre os mais fortes contra esses rivais. */
export function bestTeam(foes, { level, ids, mine, pool = 9 } = {}) {
  const them = foes.map(fighter);
  const all = ids ?? MONS.map(m => m.id);
  // Além dos que vencem sozinhos, entram os mais resistentes: servem para segurar a frente.
  const top = rankAgainst(foes, { level, ids: all, mine }).slice(0, pool).map(r => r.id);
  const tough = [...all].sort((a, b) => { const s = x => { const v = myFighter(x, level, mine).stats; return v[0] * (v[2] + 10) / Math.max(...them.map(f => typeMult(f.auto.type, MON[x].type))); }; return s(b) - s(a); }).slice(0, 3);
  const cand = [...new Set([...top, ...tough])].map(id => myFighter(id, level, mine));
  if (!cand.length) return null;
  const size = Math.min(3, cand.length);
  let best = null;
  const go = team => {
    if (team.length === size) {
      const r = simulate(team, them);
      if (!best || r.margin > best.margin) best = { ...r, ids: team.map(f => f.id) };
      return;
    }
    for (const c of cand) if (!team.includes(c)) go([...team, c]);
  };
  go([]);
  return best;
}

/** Lutas de ginásio em que todos os `ids` aparecem (repetido conta duas vezes): primeiro as que têm só eles, depois por nível. */
export function findBattles(ids) {
  if (!ids.length) return [];
  return data.gyms.flatMap(gym => gym.battles.map((battle, i) => ({ gym, i, foes: battle.foes }))).filter(({ foes }) => {
    const left = foes.map(f => f.id);
    return ids.every(id => { const k = left.indexOf(id); if (k < 0) return false; left.splice(k, 1); return true; });
  }).sort((a, b) => a.foes.length - b.foes.length || a.foes[0].lv - b.foes[0].lv);
}
/** Quem luta em ginásio, na ordem da Yakkapedia. */
export const GYM_MONS = MONS.map(m => m.id).filter(id => data.gyms.some(g => g.battles.some(b => b.foes.some(f => f.id === id))));
