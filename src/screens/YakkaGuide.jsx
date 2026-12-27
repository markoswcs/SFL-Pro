// Início, Lutas, Guia e Yakkapedia. Carrega sob demanda (React.lazy): são ~200 KB de dados do Yakkamon
// que não devem atrasar a abertura do app para quem joga Sunflower Land.
import { useMemo, useState } from 'react';
import data from '../data/yakkamon.json';
import { bestTeam, CLASSES, findBattles, goodSkills, GYM_MONS, MAX_LEVEL, MON, MONS, rankAgainst, resists, SKILL, statsAt, strongAgainst, typeMult, TYPES, verdict, weakAgainst, weakTo } from '../lib/yakkaBattle.js';
import { ARCH, EXPANSIONS, GROUP, GUIDE_DATE, JOBS, MOOD, nextContest, NOT_WILD, RARITY, REACH, RECIPES, RESOURCE, SOURCES, STATION, STATUS, survivalEnd, TOPICS, TYPE, typeParts, WHEN, xmasToday, ZONE } from '../lib/yakkaGuide.js';
import { findMon, plain, readIntent, search } from '../lib/yakkaSearch.js';
import { GENESIS, YAKKA_LINKS } from '../lib/yakkamon.js';
import { useNow } from '../lib/hooks.js';
import { getSettings, setSettings } from '../lib/store.js';
import { locale, useT } from '../i18n.js';
import { Icon, Notice, Sheet } from '../ui.jsx';

const MAX_FOES = 6;
// Quem não se captura no jogo hoje (lendários e os que só vêm em Genesis) fica fora das sugestões, a não ser que a pessoa peça.
const SPECIAL = new Set(MONS.filter(m => !m.catch).map(m => m.id));
// O que está montado em Lutas sobrevive à troca de aba (e é preenchido pela busca do Guia).
// `at` é a luta de ginásio escolhida ({ gym, i }); `how`, `seen`, `zone` e `floor` são os passos de "Ache a sua luta".
const board = { foes: [], at: null, how: 'foes', seen: [], zone: null, floor: null, level: 20, tab: 'rival', special: false, mine: false, q: '' };
const pickBattle = (gym, i) => Object.assign(board, { foes: gym.battles[i].foes.map(f => ({ id: f.id, lv: f.lv, arch: f.arch, tier: f.tier, stats: f.stats })), at: { gym, i }, tab: 'rival' });

const useLang = () => {
  const t = useT();
  const lang = getSettings().lang === 'en' ? 'en' : 'pt';
  return { t, lang, l: o => o?.[lang] ?? o?.pt ?? '' };
};
const mult = (x, lang) => `×${x.toLocaleString(locale(lang))}`;
const span = (s, lang) => {
  if (!s) return lang === 'en' ? 'instant' : 'na hora';
  const [h, m] = [Math.floor(s / 3600), Math.floor(s % 3600 / 60)];
  return h >= 24 ? `${h / 24} d` : h ? `${h} h${m ? ` ${m} min` : ''}` : m ? `${m} min` : `${s.toLocaleString(locale(lang))} s`;
};

export function Mon({ id, size = 44 }) {
  return (
    <span className="yk-pic" style={{ width: size, height: size, '--type': TYPE[MON[id].type].color }}>
      <img src={`https://yakkamon.com/images/monsters/static/${id}_1.webp`} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true; }} />
      <b aria-hidden="true">{MON[id].name[0]}</b>
    </span>
  );
}
// Ícones dos elementos, os mesmos do jogo (autoria e licença no comentário de cada SVG e no README).
const TYPE_ICON = Object.fromEntries(Object.entries(import.meta.glob('../assets/types/*.svg', { eager: true, import: 'default' })).map(([path, url]) => [path.match(/(\w+)\.svg$/)[1], url]));
function TypeIcon({ id }) {
  return <img className="yk-el" src={TYPE_ICON[id]} alt="" style={{ '--type': TYPE[id].color }} />;
}
function TypeTag({ id }) {
  const { l } = useLang();
  return <span className="tag yk-type" style={{ '--type': TYPE[id].color }}><TypeIcon id={id} />{l(TYPE[id])}</span>;
}
/** Texto corrido com o ícone antes de cada elemento citado. */
function TypeText({ children }) {
  const { lang } = useLang();
  return typeParts(children, lang).map((x, i) => (x.type ? <span className="yk-word" key={i}><TypeIcon id={x.type} />{x.text}</span> : x));
}
function Types({ ids }) {
  return ids.length ? <span className="tags">{ids.map(x => <TypeTag key={x} id={x} />)}</span> : <span className="muted">—</span>;
}
function Cost({ cost }) {
  const { t, lang, l } = useLang();
  const list = Array.isArray(cost) ? cost.map(([n, k]) => [k, n]) : Object.entries(cost);
  if (!list.length) return null;
  return <>{list.map(([k, n]) => `${n.toLocaleString(locale(lang))} ${k === 'coins' ? t('yk.coins') : l(data.items[k])}`).join(' + ')}</>;
}
function SearchBox({ value, onChange, placeholder, onEnter }) {
  return (
    <label className="search">
      <span className="sr-only">{placeholder}</span>
      <Icon name="search" />
      <input className="input" type="search" value={value} placeholder={placeholder} autoComplete="off" enterKeyHint="search" onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onEnter?.(); }} />
    </label>
  );
}
function LevelSelect({ value, onChange, label }) {
  return (
    <select className="yk-level" aria-label={label} title={label} value={value} onChange={e => onChange(Number(e.target.value))}>
      {Array.from({ length: Math.max(MAX_LEVEL, value) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
    </select>
  );
}
function Fold({ title, sub, children, open }) {
  return (
    <details className="yk-fold" open={open}>
      <summary><span className="grow"><b>{title}</b>{sub && <small>{sub}</small>}</span><Icon name="chevron" width="18" height="18" /></summary>
      <div className="yk-fold-body">{children}</div>
    </details>
  );
}
// Ids provisórios do jogo podem mudar quando os dados são refeitos: ignora os que não existem mais.
const ownedOf = settings => (settings.yakkaOwned ?? []).filter(id => MON[id]);
const toggleOwned = id => setSettings(s => { const own = s.yakkaOwned ?? []; return { yakkaOwned: own.includes(id) ? own.filter(x => x !== id) : [...own, id], yakkaSkip: (s.yakkaSkip ?? []).filter(x => x !== id) }; });
const skip = id => setSettings(s => ({ yakkaSkip: [...new Set([...(s.yakkaSkip ?? []), id])] }));
const setMine = (id, patch) => setSettings(s => ({ yakkaMine: { ...s.yakkaMine, [id]: { ...s.yakkaMine?.[id], ...patch } } }));
const match = q => MONS.filter(m => { const p = plain(q.trim()); return !p || plain(m.name).includes(p) || m.id === findMon(p); });

/** Nível e classe de um Yakkamon da pessoa. Sem cadastro, vale o nível geral e a classe C. */
function MineFields({ id, settings }) {
  const { t } = useLang();
  const me = settings.yakkaMine?.[id];
  return (
    <span className="yk-mine">
      <label>{t('yk.level')} <LevelSelect label={`${t('yk.level')}: ${MON[id].name}`} value={me?.lv ?? board.level} onChange={lv => setMine(id, { lv })} /></label>
      <label>{t('yk.class')} <select className="yk-level" aria-label={`${t('yk.class')}: ${MON[id].name}`} value={me?.cls ?? 'C'} onChange={e => setMine(id, { cls: e.target.value })}>{CLASSES.map(c => <option key={c}>{c}</option>)}</select></label>
    </span>
  );
}
function MySheet({ settings, onClose }) {
  const { t } = useLang();
  const [q, setQ] = useState('');
  const owned = ownedOf(settings);
  const rest = match(q).filter(m => !owned.includes(m.id));
  const add = id => { toggleOwned(id); setQ(''); };
  return (
    <Sheet open onClose={onClose} title={t('yk.mySheet')}>
      <p className="dim">{t('yk.mySheetHint')}</p>
      {owned.length > 0 && <div className="list" style={{ marginTop: 12 }}>{owned.map(id => (
        <div className="list-row" key={id}>
          <Mon id={id} />
          <span className="grow"><span className="title">{MON[id].name} <TypeTag id={MON[id].type} /></span><MineFields id={id} settings={settings} /></span>
          <button className="icon-btn" aria-label={t('yk.removeFoe', { n: MON[id].name })} onClick={() => toggleOwned(id)}><Icon name="x" /></button>
        </div>
      ))}</div>}
      <h3 className="sheet-sub">{t('yk.addMine')}</h3>
      <SearchBox value={q} onChange={setQ} placeholder={t('yk.dexSearch')} onEnter={() => q.trim() && rest[0] && add(rest[0].id)} />
      <div className="yk-pick" style={{ marginTop: 10 }}>{rest.map(m => <button key={m.id} onClick={() => add(m.id)}><Mon id={m.id} size={52} /><span>{m.name}</span></button>)}</div>
    </Sheet>
  );
}

/* ---------- resultado de um confronto ---------- */
function RankRow({ r, i, foes, level, me, onOpen, skills }) {
  const { t, lang, l } = useLang();
  const one = foes.length === 1 ? r.each[0] : null;
  const v = verdict(r.margin);
  const tips = skills ? goodSkills(r.id, foes.map(f => MON[f.id].type), level) : [];
  return (
    <button className="list-row yk-row" onClick={() => onOpen(r.id)}>
      <span className="yk-pos">{i + 1}</span>
      <Mon id={r.id} />
      <span className="grow">
        <span className="title">{MON[r.id].name} <TypeTag id={MON[r.id].type} /></span>
        {me && <span className="sub">{t('yk.lv')} {level} · {t('yk.class')} {me.cls ?? 'C'}</span>}
        {one && <span className="sub">{t('yk.hits')} <b className={one.deal > 1 ? 'leaf' : one.deal < 1 ? 'ember' : ''}>{mult(one.deal, lang)}</b> · {t('yk.takes')} <b className={one.take < 1 ? 'leaf' : one.take > 1 ? 'ember' : ''}>{mult(one.take, lang)}</b></span>}
        {!one && <span className="yk-dots">{r.each.map((e, k) => <i key={k} className={verdict(e.margin)} title={`${MON[e.id].name}: ${t(`yk.v.${verdict(e.margin)}`)}`} />)}</span>}
        {tips.length > 0 && <span className="sub">{t('yk.lookFor')} {tips.map(s => l(s.n)).join(', ')}</span>}
      </span>
      <span className="val">
        <strong className={v === 'win' ? 'leaf' : v === 'lose' ? 'ember' : 'sun'}>{one ? t(`yk.v.${v}`) : t('yk.beats', { n: r.each.filter(e => verdict(e.margin) === 'win').length, total: r.each.length })}</strong>
        {one && <small>{one.mine > 0 ? t('yk.hpLeft', { n: Math.round(one.mine * 100) }) : t('yk.foeLeft', { n: Math.round(one.theirs * 100) })}</small>}
      </span>
    </button>
  );
}

function Pool({ level, setLevel, special, setSpecial, mine, setMine, owned }) {
  const { t } = useLang();
  return (
    <div className="chip-row" style={{ marginTop: 12 }}>
      <span className="chip yk-chip-level">{t('yk.myLevel')} <LevelSelect label={t('yk.myLevel')} value={level} onChange={setLevel} /></span>
      <button className="chip" aria-pressed={mine} onClick={() => setMine(!mine)}>{t('yk.onlyMine')} <span className="n">{owned.length}</span></button>
      <button className="chip" aria-pressed={special} onClick={() => setSpecial(!special)}>{t('yk.withSpecial')}</button>
    </div>
  );
}

/* ---------- achar a luta ---------- */
const PLACES = ['farm', 'clover', 'bramble', 'mistmere'];
const gymsOf = zone => data.gyms.filter(g => g.group === zone);
/** "Pântano Brumoso · Andar 6" ou "Ginásio do Rocko". */
const gymTitle = (g, l) => `${g.group === 'farm' ? '' : `${l(ZONE[g.group])} · `}${l(g.n).split(' · ')[0]}`;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
const toTop = () => window.scrollTo({ top: 0, behavior: calm() });
/** Leva a tela até o próximo passo, depois que ele aparece. */
const toStep = id => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: calm(), block: 'start' }), 40);

/** Rivais lado a lado com o nível, como aparecem na luta. */
function FoeLine({ foes, size = 46 }) {
  const { t } = useLang();
  return <span className="yk-foes">{foes.map((f, i) => <span key={i}><Mon id={f.id} size={size} /><i title={t('yk.level')}>{f.lv}</i></span>)}</span>;
}
function BattleCard({ gym, i, title, onPick }) {
  const { t, l } = useLang();
  const n = gym.battles.length;
  return (
    <button className="yk-fight" onClick={() => onPick(gym, i)}>
      <FoeLine foes={gym.battles[i].foes} />
      <span className="grow"><b>{title ?? gymTitle(gym, l)}</b>{n > 1 && !title && <small>{t('yk.fightOf', { n: i + 1, total: n })}</small>}</span>
      <Icon name="chevron" width="18" height="18" />
    </button>
  );
}

/** Pelos rivais: tocar em quem está do outro lado já mostra as lutas possíveis. */
function FindByFoes({ put, onPick }) {
  const { t } = useLang();
  const [q, setQ] = useState('');
  const [every, setEvery] = useState(false);
  const { seen, level } = board;
  const found = useMemo(() => findBattles(seen), [seen]);
  // Só quem ainda pode estar na mesma luta: a grade encolhe a cada toque.
  const next = useMemo(() => (seen.length ? GYM_MONS.filter(id => findBattles([...seen, id]).length) : GYM_MONS), [seen]);
  const list = q.trim() ? match(q).map(m => m.id) : every ? MONS.map(m => m.id) : next;
  const add = id => { put({ seen: [...seen, id] }); setQ(''); setEvery(false); toTop(); };
  const full = seen.length >= 3;
  return (
    <>
      <p className="yk-step"><i>1</i>{t('yk.stepFoes')}</p>
      <div className="yk-spots">{[0, 1, 2].map(k => (seen[k]
        ? <button key={k} aria-label={t('yk.removeFoe', { n: MON[seen[k]].name })} onClick={() => put({ seen: seen.filter((_, x) => x !== k) })}><Mon id={seen[k]} size={58} /><b>{MON[seen[k]].name}</b><Icon name="x" width="14" height="14" /></button>
        : <span key={k} className={k === seen.length ? 'now' : ''} aria-hidden="true">{k === seen.length ? '?' : ''}</span>))}</div>
      {!full && (
        <>
          <SearchBox value={q} onChange={setQ} placeholder={t(seen.length ? 'yk.whoElse' : 'yk.searchFoe')} onEnter={() => q.trim() && list[0] && add(list[0])} />
          <div className="yk-pick" style={{ marginTop: 10 }}>
            {list.map(id => <button key={id} onClick={() => add(id)}><Mon id={id} size={52} /><span>{MON[id].name}</span></button>)}
            {q.trim() && !list.length && <p className="hint">{t('yk.noMon')}</p>}
          </div>
          {!q.trim() && !every && <button className="link-btn yk-more" onClick={() => setEvery(true)}>{t('yk.notHere')}</button>}
        </>
      )}
      {seen.length > 0 && (
        <div aria-live="polite">
          <p className="yk-step"><i>2</i>{t(found.length ? 'yk.stepWhich' : 'yk.noFight')}</p>
          {found.length > 0 && <p className="hint yk-tip">{t('yk.byLevel')}</p>}
          <div className="yk-fights">{found.map(f => <BattleCard key={f.gym.id + f.i} gym={f.gym} i={f.i} onPick={onPick} />)}</div>
          <button className={`btn btn-block ${found.length ? 'btn-ghost' : 'btn-sun'}`} style={{ marginTop: 10 }} onClick={() => { put({ foes: seen.map(id => ({ id, lv: level })), at: null }); window.scrollTo({ top: 0 }); }}>{t(found.length ? 'yk.noneOfThese' : 'yk.useThese')}</button>
        </div>
      )}
    </>
  );
}

/** Pelo lugar: região, andar e luta, um passo de cada vez. */
function FindByPlace({ put, onPick }) {
  const { t, lang, l } = useLang();
  const { zone, floor } = board;
  const gyms = zone ? gymsOf(zone) : [];
  const gym = gyms.find(g => g.id === floor);
  return (
    <>
      <p className="yk-step"><i>1</i>{t('yk.stepWhere')}</p>
      <div className="yk-places">{PLACES.map(z => {
        const all = gymsOf(z).flatMap(g => g.battles.flatMap(b => b.foes));
        const lv = all.map(f => f.lv);
        return (
          <button key={z} aria-pressed={zone === z} onClick={() => { put({ zone: z, floor: null }); toStep('yk-step-2'); }}>
            <span className="yk-foes">{[...new Set(all.map(f => f.id))].slice(-3).map(id => <Mon key={id} id={id} size={34} />)}</span>
            <b>{l(ZONE[z])}</b>{z === 'mistmere' && lang === 'pt' && <small>Ginásio do pântano enevoado</small>}
            <small>{t('yk.foesLv', { a: Math.min(...lv), b: Math.max(...lv) })}</small>
          </button>
        );
      })}</div>
      {zone && (
        <>
          <p className="yk-step" id="yk-step-2"><i>2</i>{t(zone === 'farm' ? 'yk.stepGym' : 'yk.stepFloor')}</p>
          <div className={zone === 'farm' ? 'yk-gyms' : 'yk-floors'}>{gyms.map((g, k) => (
            <button key={g.id} aria-pressed={floor === g.id} aria-label={l(g.n)} onClick={() => { put({ floor: g.id }); toStep('yk-step-3'); }}>
              {zone === 'farm' ? <><b>{l(g.n).split(' · ')[0]}</b><small>{l(g.n).split(' · ')[1]}</small></> : <><b>{k + 1}</b>{g.battles.length > 1 && <small>{t('yk.boss')}</small>}</>}
            </button>
          ))}</div>
        </>
      )}
      {gym && (
        <>
          <p className="yk-step" id="yk-step-3"><i>3</i>{t('yk.stepFight')}</p>
          <div className="yk-fights">{gym.battles.map((b, i) => <BattleCard key={i} gym={gym} i={i} onPick={onPick} title={gym.battles.length === 1 ? t('yk.onlyFight') : t('yk.fightN', { n: i + 1 })} />)}</div>
        </>
      )}
    </>
  );
}
function FindBattle({ put }) {
  const { t } = useLang();
  const onPick = (gym, i) => { pickBattle(gym, i); put({}); window.scrollTo({ top: 0 }); };
  const Way = board.how === 'place' ? FindByPlace : FindByFoes;
  return (
    <>
      <h2 className="yk-find">{t('yk.find')}</h2>
      <div className="yk-ways">{['foes', 'place'].map(k => <button key={k} aria-pressed={board.how === k} onClick={() => put({ how: k })}><b>{t(`yk.how.${k}`)}</b><small>{t(`yk.howSub.${k}`)}</small></button>)}</div>
      <Way put={put} onPick={onPick} />
    </>
  );
}
function GymBattles({ gym, onPick }) {
  const { t, l } = useLang();
  return gym.battles.map((b, i) => (
    <div className="yk-battle" key={i}>
      <div className="grow">
        <b>{gym.battles.length > 1 ? (i === gym.battles.length - 1 ? t('yk.finalBattle') : t('yk.battleN', { n: i + 1 })) : t('yk.battle')}</b>
        <small> · {b.coins} {t('yk.coins')} · {b.xp} XP</small>
        <ul>{b.foes.map((f, k) => <li key={k}><Mon id={f.id} size={30} /><span><b>{MON[f.id].name}</b> {t('yk.lv')} {f.lv}{f.arch ? ` · ${l(ARCH[f.arch])}` : ''}{f.reserve ? ` · ${t('yk.reserve')}` : ''}<small>{f.skills.map(s => l(SKILL[s]?.n)).filter(Boolean).join(', ')}</small></span></li>)}</ul>
      </div>
      <button className="btn btn-sun btn-sm" onClick={() => onPick(gym, i)}>{t('yk.useBattle')}</button>
    </div>
  ));
}

export function YakkaBattle({ settings, go }) {
  const { t, l } = useLang();
  const [, redraw] = useState(0);
  const put = patch => { Object.assign(board, patch); redraw(n => n + 1); };
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const { foes, at, level, special, mine } = board;
  const owned = ownedOf(settings);
  const mineInfo = mine ? settings.yakkaMine ?? {} : undefined;
  const add = id => { if (foes.length < MAX_FOES) put({ foes: [...foes, { id, lv: level }], at: null }); setQ(''); };
  const out = (settings.yakkaSkip ?? []).filter(id => MON[id] && !owned.includes(id));
  const ids = useMemo(() => MONS.map(m => m.id).filter(id => (mine ? owned.includes(id) : !out.includes(id) && (special || !SPECIAL.has(id)))), [mine, special, settings.yakkaOwned, settings.yakkaSkip]);
  const rank = useMemo(() => (foes.length && ids.length ? rankAgainst(foes, { level, ids, mine: mineInfo }) : []), [foes, level, ids, mineInfo]);
  const team = useMemo(() => (foes.length > 1 && ids.length ? bestTeam(foes, { level, ids, mine: mineInfo }) : null), [foes, level, ids, mineInfo]);
  const found = match(q);
  const shown = all ? rank : rank.slice(0, 8);

  return (
    <div className="screen">
      <div className="segmented" role="tablist" style={{ marginTop: 6 }}>
        {['rival', 'types'].map(k => <button key={k} role="tab" aria-selected={board.tab === k} onClick={() => put({ tab: k })}>{t(`yk.tab.${k}`)}</button>)}
      </div>
      {board.tab === 'types' ? <TypeChart /> : (
        <>
          {!foes.length ? <FindBattle put={put} /> : (
            <div className="card yk-chosen">
              <div className="row"><span className="grow"><small>{t('yk.yourFight')}</small><b>{at ? gymTitle(at.gym, l) : t('yk.freeFight')}</b>{at?.gym.battles.length > 1 && <small>{t('yk.fightOf', { n: at.i + 1, total: at.gym.battles.length })}</small>}</span><button className="btn btn-ghost btn-sm" onClick={() => { put({ foes: [], at: null, seen: [] }); window.scrollTo({ top: 0 }); }}>{t('yk.change')}</button></div>
              <div className="yk-slots">{foes.map((f, i) => <button key={i} onClick={() => setOpen(f.id)}><Mon id={f.id} size={56} /><b>{MON[f.id].name}</b><TypeTag id={MON[f.id].type} /><small>{t('yk.lv')} {f.lv}</small></button>)}</div>
              {at && at.i + 1 < at.gym.battles.length && <button className="btn btn-ghost btn-block" onClick={() => { pickBattle(at.gym, at.i + 1); put({}); }}>{t('yk.nextFight', { n: at.i + 2 })}</button>}
              <details className="yk-tune" open={!at} key={at ? 'gym' : 'free'}>
                <summary>{t('yk.tune')}<Icon name="chevron" width="16" height="16" /></summary>
                {foes.map((f, i) => (
                  <div className="row" key={i}>
                    <Mon id={f.id} size={34} /><b className="grow">{MON[f.id].name}</b>
                    <span className="muted">{t('yk.lv')}</span>
                    <LevelSelect label={t('yk.foeLevel', { n: MON[f.id].name })} value={f.lv} onChange={lv => put({ foes: foes.map((x, k) => (k === i ? { ...x, lv, stats: undefined } : x)) })} />
                    <button className="icon-btn" aria-label={t('yk.removeFoe', { n: MON[f.id].name })} onClick={() => put({ foes: foes.filter((_, k) => k !== i), at: null })}><Icon name="x" /></button>
                  </div>
                ))}
                {foes.length < MAX_FOES && <SearchBox value={q} onChange={setQ} placeholder={t('yk.addFoe')} onEnter={() => q.trim() && found[0] && add(found[0].id)} />}
                {q.trim() && <div className="yk-pick" style={{ marginTop: 10 }}>{found.map(m => <button key={m.id} onClick={() => add(m.id)}><Mon id={m.id} size={52} /><span>{m.name}</span></button>)}{!found.length && <p className="hint">{t('yk.noMon')}</p>}</div>}
              </details>
            </div>
          )}

          {foes.length > 0 && (
            <div className="section">
              <div className="section-head"><h2>{foes.length > 1 ? t('yk.bestTeam') : t('yk.bestVs', { n: MON[foes[0].id].name })}</h2></div>
              <Pool level={level} setLevel={v => put({ level: v })} special={special} setSpecial={v => put({ special: v })} mine={mine} setMine={v => put({ mine: v })} owned={owned} />
              {!ids.length && <div style={{ marginTop: 12 }}><Notice>{t('yk.noOwned')} <button className="link-btn" onClick={() => setEditing(true)}>{t('yk.markOwned')}</button></Notice></div>}
              {mine && ids.length > 0 && <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => setEditing(true)}>{t('yk.editMine')}</button>}
              {team && (
                <div className="card yk-team">
                  <div className="yk-slots">{team.ids.map((id, i) => (
                    <div key={i}>
                      <button onClick={() => setOpen(id)}><small>{t(`yk.slot.${i}`)}</small><Mon id={id} size={60} /><b>{MON[id].name}</b></button>
                      {owned.includes(id) ? <span className="yk-has leaf"><Icon name="check" width="14" height="14" /> {t('yk.isMine')}</span> : (
                        <span className="yk-have"><button className="chip" onClick={() => toggleOwned(id)} aria-label={t('yk.haveN', { n: MON[id].name })}>{t('yk.have')}</button><button className="chip" onClick={() => skip(id)} aria-label={t('yk.haveNotN', { n: MON[id].name })}>{t('yk.haveNot')}</button></span>
                      )}
                    </div>
                  ))}</div>
                  <p><b className={verdict(team.margin) === 'win' ? 'leaf' : verdict(team.margin) === 'lose' ? 'ember' : 'sun'}>{t(`yk.team.${verdict(team.margin)}`)}</b> <span className="dim">{team.mine > 0 ? t('yk.teamLeft', { n: Math.round(team.mine * 100) }) : t('yk.foeLeft', { n: Math.round(team.theirs * 100) })}</span></p>
                </div>
              )}
              {!mine && team && team.ids.some(id => !owned.includes(id)) && <p className="hint yk-swap">{t('yk.swapHint')}</p>}
              {!mine && out.length > 0 && <p className="hint yk-swap">{t('yk.hidden', { n: out.map(id => MON[id].name).join(', ') })} <button className="link-btn" onClick={() => setSettings({ yakkaSkip: [] })}>{t('yk.unhide')}</button></p>}
              {rank.length > 0 && (
                <>
                  {foes.length > 1 && <h3 className="sheet-sub">{t('yk.oneByOne')}</h3>}
                  <div className="list" style={{ marginTop: 12 }}>{shown.map((r, i) => <RankRow key={r.id} r={r} i={i} foes={foes} level={mineInfo?.[r.id]?.lv ?? level} me={mineInfo && (mineInfo[r.id] ?? {})} onOpen={setOpen} skills={i < 5} />)}</div>
                  {rank.length > 8 && <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => setAll(!all)}>{all ? t('yk.showLess') : t('yk.showAll', { n: rank.length })}</button>}
                  <p className="hint" style={{ marginTop: 12 }}>{t(mine ? 'yk.estimateMine' : 'yk.estimate')}</p>
                </>
              )}
            </div>
          )}
        </>
      )}
      {editing && <MySheet settings={settings} onClose={() => setEditing(false)} />}
      {open && <MonSheet id={open} settings={settings} onClose={() => setOpen(null)} onOpen={setOpen} onFight={id => { put({ foes: [{ id, lv: level }], at: null, tab: 'rival' }); setOpen(null); window.scrollTo({ top: 0 }); }} />}
    </div>
  );
}

function TypeChart() {
  const { t, lang, l } = useLang();
  const [type, setType] = useState('fire');
  const groups = [['yk.strong', strongAgainst(type), 'leaf'], ['yk.weakHit', weakAgainst(type), 'ember'], ['yk.resist', resists(type), 'leaf'], ['yk.weakTo', weakTo(type), 'ember']];
  return (
    <>
      <div className="yk-types" style={{ marginTop: 18 }}>{TYPES.map(x => <button key={x} aria-pressed={type === x} style={{ '--type': TYPE[x].color }} onClick={() => setType(x)}><TypeIcon id={x} />{l(TYPE[x])}</button>)}</div>
      <div className="yk-rel">{groups.map(([k, ids, c]) => <div className="card" key={k}><h3 className={c}>{t(k)}</h3><Types ids={ids} /></div>)}</div>
      <h3 className="sheet-sub">{t('yk.fullChart')}</h3>
      <p className="hint" style={{ margin: '0 2px 10px' }}>{t('yk.chartHint')}</p>
      <div className="yk-chart" role="region" aria-label={t('yk.fullChart')} tabIndex={0}>
        <table>
          <thead><tr><th scope="col"><span className="sr-only">{t('yk.attacker')}</span></th>{TYPES.map(d => <th key={d} scope="col" style={{ '--type': TYPE[d].color }}><span>{l(TYPE[d])}</span><TypeIcon id={d} /></th>)}</tr></thead>
          <tbody>{TYPES.map(a => <tr key={a}><th scope="row" style={{ '--type': TYPE[a].color }}><TypeIcon id={a} />{l(TYPE[a])}</th>{TYPES.map(d => { const m = typeMult(a, d); return <td key={d} className={m > 1 ? 'up' : m < 1 ? 'down' : ''}>{m === 1 ? '·' : m.toLocaleString(locale(lang))}</td>; })}</tr>)}</tbody>
        </table>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>{t('yk.multNote')}</p>
    </>
  );
}

/* ---------- ficha ---------- */
function SkillRow({ s, chance }) {
  const { t, l } = useLang();
  return (
    <div className="yk-skill">
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}><b>{l(s.n)}</b><TypeTag id={s.type} /><span className="tag">{s.kind === 'battle' ? t('yk.kind.battle') : t('yk.kind.farm')}</span><span className="muted">{l(RARITY[s.rarity] ?? RARITY.always)}{s.lv?.[1] > 1 ? ` · ${t('yk.lv')} ${s.lv[0]}–${s.lv[1]}` : ''}{s.power ? ` · ${t('yk.power')} ${s.power}` : ''}{chance ? ` · ${chance}%` : ''}</span></div>
      <p><TypeText>{l(s.d)}</TypeText>{s.w && <span className="muted"> ({s.kind === 'battle' ? <TypeText>{l(s.w)}</TypeText> : l(s.w)})</span>}</p>
    </div>
  );
}
function CatchInfo({ m }) {
  const { t, l } = useLang();
  const c = m.catch;
  if (!c?.feed) return <p className="dim">{l(NOT_WILD[m.name === 'Lunasaw' ? 'lunasaw' : m.rarity === 'legendary' ? 'legendary' : 'genesis'])}</p>;
  const line = (k, v) => v && <div className="yk-kv" key={k}><span>{t(k)}</span><b>{v}</b></div>;
  return (
    <>
      {line('yk.c.where', `${l(ZONE[c.zone])}: ${l(c.spots).map(s => s.replace(/ · (.+)/, (_, x) => ` (${x.toLowerCase()})`)).join(', ')}`)}
      {line('yk.c.when', `${l(WHEN[c.when])}${c.share ? ` · ${t('yk.c.share', { n: c.share })}` : ''}`)}
      {line('yk.c.feed', <Cost cost={[c.feed]} />)}
      {line('yk.c.again', c.again && <Cost cost={[c.again]} />)}
      {line('yk.c.feeds', c.feeds && t('yk.c.feedsN', { n: c.feeds }))}
      {line('yk.c.mood', l(MOOD[c.mood]))}
      {line('yk.c.calm', c.calm && <Cost cost={[c.calm]} />)}
      {line('yk.c.gems', c.gems && `${c.gems} ${t('yk.gems')}`)}
      {line('yk.c.hints', c.hints && <TypeText>{l(c.hints).join(` ${t('yk.or')} `)}</TypeText>)}
    </>
  );
}

export function MonSheet({ id, settings, onClose, onOpen, onFight }) {
  const { t, lang, l } = useLang();
  const m = MON[id];
  const [lv, setLv] = useState(board.level);
  const owned = (settings.yakkaOwned ?? []).includes(id);
  const gen = GENESIS.find(g => g.name === m.name);
  const stats = statsAt(id, lv);
  const best = useMemo(() => rankAgainst([{ id, lv }], { level: lv, ids: MONS.map(x => x.id).filter(x => x !== id && !SPECIAL.has(x)) }).slice(0, 8), [id, lv]);
  const beats = useMemo(() => MONS.filter(x => x.id !== id).map(x => rankAgainst([{ id: x.id, lv }], { level: lv, ids: [id] })[0]).filter(r => verdict(r.margin) === 'win').sort((a, b) => b.margin - a.margin), [id, lv]);
  const at = data.gyms.filter(g => g.battles.some(b => b.foes.some(f => f.id === id)));
  return (
    <Sheet open onClose={onClose} title={m.name} icon={<Mon id={id} size={56} />} key={id}>
      <div className="tags" style={{ marginTop: 0 }}><TypeTag id={m.type} /><span className={`tag yk-${m.rarity}`}>{l(RARITY[m.rarity])}</span><span className="tag">#{String(m.no).padStart(3, '0')}</span><span className="tag">{t('yk.basic')} {l(REACH[m.auto.reach])}</span></div>
      <p className="dim" style={{ marginTop: 10 }}>{l(m.blurb)}</p>
      <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
        <button className="btn btn-sun grow" onClick={() => onFight(id)}><Icon name="swords" width="18" height="18" /> {t('yk.fightHim', { n: m.name })}</button>
        <button className="btn btn-ghost" aria-pressed={owned} onClick={() => toggleOwned(id)}><Icon name={owned ? 'check' : 'heart'} width="18" height="18" /> {t(owned ? 'yk.owned' : 'yk.own')}</button>
      </div>

      {owned && <div style={{ marginTop: 12 }}><MineFields id={id} settings={settings} /></div>}

      <h3 className="sheet-sub row">{t('yk.stats')} <LevelSelect label={t('yk.level')} value={lv} onChange={setLv} /></h3>
      <div className="yk-stats">{['HP', t('yk.atk'), t('yk.def'), t('yk.spd')].map((k, i) => <div key={k}><small>{k}</small><strong>{stats[i]}</strong></div>)}</div>
      <p className="hint" style={{ marginTop: 6 }}>{t('yk.statsHint')}</p>
      <p className="dim" style={{ marginTop: 8 }}>{t('yk.archs')} {m.arch.map(([a, p]) => `${l(ARCH[a])} ${p}% (${l(ARCH[a].d)})`).join('; ')}.</p>

      <h3 className="sheet-sub">{t('yk.bestVs', { n: m.name })}</h3>
      <div className="yk-pick">{best.map(r => <button key={r.id} onClick={() => onOpen(r.id)}><Mon id={r.id} size={52} /><span>{MON[r.id].name}</span><small className={verdict(r.margin) === 'win' ? 'leaf' : verdict(r.margin) === 'lose' ? 'ember' : 'sun'}>{t(`yk.v.${verdict(r.margin)}`)}</small></button>)}</div>
      <p className="hint" style={{ marginTop: 8 }}>{t('yk.sameLevel')}</p>
      <div className="yk-rel" style={{ marginTop: 12 }}>
        <div className="card"><h3 className="ember">{t('yk.weakTo')}</h3><Types ids={weakTo(m.type)} /></div>
        <div className="card"><h3 className="leaf">{t('yk.resist')}</h3><Types ids={resists(m.type)} /></div>
        <div className="card"><h3 className="leaf">{t('yk.strong')}</h3><Types ids={strongAgainst(m.auto.type)} /></div>
        <div className="card"><h3>{t('yk.winsN', { n: beats.length })}</h3><p className="dim yk-small">{beats.slice(0, 8).map(r => MON[r.each[0].id].name).join(', ') || '—'}{beats.length > 8 ? '…' : ''}</p></div>
      </div>

      <h3 className="sheet-sub">{t('yk.howCatch')}</h3>
      <CatchInfo m={m} />
      {gen && <><h3 className="sheet-sub">Genesis</h3><p className="dim">{l(gen.ability)}</p><p className="hint" style={{ marginTop: 4 }}>{t('yk.supply', { n: gen.supply.toLocaleString(locale(lang)) })} · {gen.ids}</p></>}

      <h3 className="sheet-sub">{t('yk.ownSkills')}</h3>
      {m.own.map(k => <SkillRow key={k} s={SKILL[k]} chance={m.pool?.find(p => p[0] === k)?.[1]} />)}
      <p className="hint" style={{ marginTop: 8 }}>{t('yk.ownSkillsHint')}</p>
      {at.length > 0 && <><h3 className="sheet-sub">{t('yk.inGyms')}</h3><p className="dim yk-small">{at.map(g => `${g.group === 'farm' ? '' : `${l(ZONE[g.group])}, `}${l(g.n)}`).join('; ')}.</p></>}
    </Sheet>
  );
}

/* ---------- guia ---------- */
function Expansion({ e }) {
  const { t, lang, l } = useLang();
  const gym = e.gym && data.gyms.find(g => g.id === e.gym);
  return (
    <div className="yk-line">
      <b>{t('yk.expN', { n: e.n })}</b>
      <span>{gym ? t('yk.expGym', { n: l(gym.n).split(' · ')[0] }) : <Cost cost={e.cost} />}</span>
      <small>{gym ? '' : `${span(e.secs, lang)} · `}+{e.xp} XP · {e.gives.map(l).join(', ')}</small>
    </div>
  );
}
function Recipe({ r }) {
  const { lang, l } = useLang();
  return <div className="yk-line"><b>{l(r.n)}</b><span><Cost cost={r.cost} /></span><small>{l(STATION[r.at])} · {span(r.secs, lang)} · <TypeText>{l(r.d)}</TypeText></small></div>;
}
function Item({ id }) {
  const { t, l } = useLang();
  const made = RECIPES.find(r => l(r.n) === l(data.items[id]));
  const used = RECIPES.filter(r => r.cost[id]);
  const asks = data.orders.filter(o => o.ask.some(a => a[1] === id));
  const eats = MONS.filter(m => [m.catch?.feed, m.catch?.again].some(f => f?.[1] === id));
  const calms = MONS.filter(m => m.catch?.calm?.[1] === id);
  return (
    <>
      {RESOURCE[id] && <p><TypeText>{l(RESOURCE[id])}</TypeText></p>}
      {made && <Recipe r={made} />}
      {used.length > 0 && <p><b>{t('yk.usedIn')}</b> {used.map(r => l(r.n)).join(', ')}.</p>}
      {eats.length > 0 && <p><b>{t('yk.feeds')}</b> {eats.map(m => m.name).join(', ')}.</p>}
      {calms.length > 0 && <p><b>{t('yk.calms')}</b> {calms.map(m => m.name).join(', ')}.</p>}
      {asks.length > 0 && <p><b>{t('yk.asksN', { n: asks.length })}</b> {t('yk.asksHint')}</p>}
    </>
  );
}
function Job({ j }) {
  const { l } = useLang();
  return <><p><TypeText>{l(j.d)}</TypeText></p>{j.skills.map(k => <div className="yk-line" key={k}><b>{l(SKILL[k].n)}</b><span><TypeText>{l(SKILL[k].d)}</TypeText></span>{SKILL[k].who?.length > 0 && <small>{SKILL[k].who.map(w => MON[w]?.name).filter(Boolean).join(', ')}</small>}</div>)}</>;
}
function Topic({ x, act }) {
  const { t, lang, l } = useLang();
  const next = x.id === 'contest' ? nextContest() : null;
  const day = ts => new Date(ts).toLocaleDateString(locale(lang), { weekday: 'long', day: '2-digit', month: 'short', timeZone: 'UTC' });
  return (
    <>
      {x.until && Date.now() > x.until && <p className="ember"><b>{t('yk.over')}</b></p>}
      {next && <p><b>{t(Date.now() >= next.start ? 'yk.contestNow' : 'yk.contestNext')}</b> {day(next.start)}: <button className="link-btn" onClick={() => act.mon(next.id)}>{MON[next.id].name}</button></p>}
      {l(x.body).map((p, i) => <p key={i}><TypeText>{p}</TypeText></p>)}
      {x.go && <button className="btn btn-ghost btn-sm" onClick={() => act.battle(x.go === 'types' ? 'types' : 'rival')}>{t(x.go === 'types' ? 'yk.openTypes' : 'yk.openBattle')}</button>}
    </>
  );
}
const KIND_ORDER = ['topic', 'mon', 'job', 'item', 'recipe', 'expansion', 'status', 'gym', 'skill', 'order'];
function Results({ q, act }) {
  const { t, lang, l } = useLang();
  const found = useMemo(() => search(q, lang), [q, lang]);
  const [more, setMore] = useState({});
  if (!found.length) return <p className="yk-none">{t('yk.nothing')}</p>;
  const groups = KIND_ORDER.map(k => [k, found.filter(d => d.kind === k)]).filter(([, x]) => x.length).sort((a, b) => b[1][0].score - a[1][0].score);
  const body = d => ({
    topic: () => <Topic x={d.ref} act={act} />, status: () => <p><TypeText>{l(d.ref.d)}</TypeText></p>, job: () => <Job j={d.ref} />, item: () => <Item id={d.id} />, gym: () => <GymBattles gym={d.ref} onPick={act.gym} />,
  })[d.kind]();
  return groups.map(([k, list], gi) => {
    const max = more[k] ? 60 : gi === 0 ? 6 : 3;
    return (
      <div className="section" key={k}>
        <div className="section-head"><h2>{t(`yk.k.${k}`)}</h2><span className="count">{list.length}</span></div>
        {k === 'mon' ? <div className="yk-pick">{list.slice(0, more[k] ? 60 : 12).map(d => <button key={d.id} onClick={() => act.mon(d.id)}><Mon id={d.id} size={52} /><span>{d.title}</span></button>)}</div>
          : k === 'skill' ? <div className="card yk-lines">{list.slice(0, max).map(d => <SkillRow key={d.id} s={d.ref} />)}</div>
            : k === 'recipe' ? <div className="card yk-lines">{list.slice(0, max).map(d => <Recipe key={d.id} r={d.ref} />)}</div>
              : k === 'expansion' ? <div className="card yk-lines">{list.slice(0, max).map(d => <Expansion key={d.id} e={d.ref} />)}</div>
                : k === 'order' ? <div className="card yk-lines">{list.slice(0, max).map(d => <div className="yk-line" key={d.id}><b>{d.title}</b><span><Cost cost={d.ref.ask} /></span><small>{t('yk.pays', { n: d.ref.coins.toLocaleString(locale(lang)) })}</small></div>)}</div>
                  : list.slice(0, max).map((d, i) => <Fold key={`${q}${d.id}`} title={d.title} open={gi === 0 && i === 0}>{body(d)}</Fold>)}
        {list.length > (k === 'mon' ? 12 : max) && !more[k] && <button className="link-btn" style={{ marginTop: 8 }} onClick={() => setMore({ ...more, [k]: true })}>{t('yk.moreOf', { n: Math.min(list.length, 60) })}</button>}
      </div>
    );
  });
}

/** Resposta direta para "quem ganha do X", "contra fogo" e "onde capturar X". */
function Answer({ it, act }) {
  const { t, l } = useLang();
  const level = board.level;
  const id = it.mon;
  const best = useMemo(() => (id ? rankAgainst([{ id, lv: level }], { level, ids: MONS.map(m => m.id).filter(x => x !== id && !SPECIAL.has(x)) }).slice(0, 5) : []), [id, level]);
  if (it.type && it.against) {
    return (
      <div className="card yk-answer">
        <h3><TypeText>{t('yk.vsType', { n: l(TYPE[it.type]) })}</TypeText></h3>
        <p className="dim">{t('yk.vsTypeUse')}</p><Types ids={weakTo(it.type)} />
        <p className="dim" style={{ marginTop: 10 }}>{t('yk.vsTypeAvoid')}</p><Types ids={strongAgainst(it.type)} />
        <div className="yk-pick" style={{ marginTop: 12 }}>{MONS.filter(m => weakTo(it.type).includes(m.auto.type) && !SPECIAL.has(m.id)).slice(0, 10).map(m => <button key={m.id} onClick={() => act.mon(m.id)}><Mon id={m.id} size={52} /><span>{m.name}</span></button>)}</div>
      </div>
    );
  }
  if (!id) return null;
  const m = MON[id];
  return (
    <div className="card yk-answer">
      {it.where && !it.against ? (
        <><div className="row"><Mon id={id} size={56} /><h3 className="grow">{t('yk.howCatchN', { n: m.name })}</h3></div><CatchInfo m={m} /></>
      ) : (
        <>
          <div className="row"><Mon id={id} size={56} /><div className="grow"><h3>{t('yk.bestVs', { n: m.name })}</h3><p className="hint">{t('yk.sameLevelN', { n: level })}</p></div></div>
          <ol className="yk-best">{best.map((r, i) => <li key={r.id}><button onClick={() => act.mon(r.id)}><span className="yk-pos">{i + 1}</span><Mon id={r.id} size={38} /><span className="grow"><b>{MON[r.id].name}</b> <TypeTag id={MON[r.id].type} /></span><b className={verdict(r.margin) === 'win' ? 'leaf' : verdict(r.margin) === 'lose' ? 'ember' : 'sun'}>{t(`yk.v.${verdict(r.margin)}`)}</b></button></li>)}</ol>
          <p className="dim yk-small">{t('yk.useTypes')} <Types ids={weakTo(m.type)} /></p>
        </>
      )}
      <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-sun btn-sm" onClick={() => act.fight(id)}>{it.where && !it.against ? t('yk.fightHim', { n: m.name }) : t('yk.seeAll')}</button>
        <button className="btn btn-ghost btn-sm" onClick={() => act.mon(id)}>{t('yk.openSheet', { n: m.name })}</button>
      </div>
    </div>
  );
}

export function YakkaGuide({ settings, go }) {
  const { t, lang, l } = useLang();
  const [q, setText] = useState(board.q);
  const setQ = v => { board.q = v; setText(v); };
  const [group, setGroup] = useState('start');
  const [open, setOpen] = useState(null);
  const act = {
    mon: setOpen,
    battle: tab => { board.tab = tab; go('battle'); },
    fight: id => { Object.assign(board, { foes: [{ id, lv: board.level }], at: null, tab: 'rival' }); go('battle'); },
    gym: (gym, i) => { pickBattle(gym, i); go('battle'); },
  };
  const examples = t('yk.examples').split('|');
  const it = useMemo(() => readIntent(q), [q]);
  // Já respondida, a pergunta vira só o assunto: "quem ganha do Moogma" lista o que há sobre Moogma.
  const answered = it.type && it.against ? '' : it.mon ? MON[it.mon].name : q;
  return (
    <div className="screen">
      <div className="section-head" style={{ marginTop: 6 }}><h2>{t('yk.guide')}</h2></div>
      <SearchBox value={q} onChange={setQ} placeholder={t('yk.guideSearch')} />
      {!q.trim() && <div className="chip-row" style={{ marginTop: 10 }}>{examples.map(x => <button className="chip" key={x} onClick={() => setQ(x)}><TypeText>{x}</TypeText></button>)}</div>}
      {q.trim() ? <div aria-live="polite"><Answer it={it} act={act} />{answered && <Results q={answered} act={act} />}</div> : (
        <>
          <div className="section">
            <div className="chip-row">{[...Object.keys(GROUP), 'tables'].map(g => <button key={g} className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>{g === 'tables' ? t('yk.tables') : l(GROUP[g])}</button>)}</div>
            <div style={{ marginTop: 12 }}>
              {TOPICS.filter(x => x.group === group).map((x, i) => <Fold key={x.id} title={l(x.n)} open={group === 'start' || i === 0}><Topic x={x} act={act} /></Fold>)}
              {group === 'farm' && <Fold title={t('yk.jobs')}>{JOBS.map(j => <div key={j.id}><h4>{l(j.n)}</h4><Job j={j} /></div>)}</Fold>}
              {group === 'battle' && <Fold title={t('yk.k.status')}>{STATUS.map(s => <div className="yk-line" key={s.id}><b>{l(s.n)}</b><span><TypeText>{l(s.d)}</TypeText></span></div>)}</Fold>}
              {group === 'tables' && (
                <>
                  <Fold title={t('yk.k.expansion')} sub="2–22">{EXPANSIONS.map(e => <Expansion key={e.n} e={e} />)}</Fold>
                  <Fold title={t('yk.k.recipe')} sub={String(RECIPES.length)}>{RECIPES.map((r, i) => <Recipe key={i} r={r} />)}</Fold>
                  <Fold title={t('yk.k.item')}>{Object.keys(RESOURCE).map(k => <div className="yk-line" key={k}><b>{l(data.items[k])}</b><span><TypeText>{l(RESOURCE[k])}</TypeText></span></div>)}</Fold>
                  <Fold title={t('yk.k.order')} sub={String(data.orders.length)}>{[...data.orders].sort((a, b) => b.coins - a.coins).map((o, i) => <div className="yk-line" key={i}><b>{l(o.n)}</b><span><Cost cost={o.ask} /></span><small>{t('yk.pays', { n: o.coins.toLocaleString(locale(lang)) })}</small></div>)}</Fold>
                  <Fold title={t('yk.k.gym')} sub={String(data.gyms.length)}>{data.gyms.map(g => <Fold key={g.id} title={`${g.group === 'farm' ? '' : `${l(ZONE[g.group])} · `}${l(g.n)}`}><GymBattles gym={g} onPick={act.gym} /></Fold>)}</Fold>
                </>
              )}
            </div>
          </div>
          <p className="hint" style={{ marginTop: 18 }}>{t('yk.sources', { d: new Date(GUIDE_DATE).toLocaleDateString(locale(lang), { timeZone: 'UTC' }) })} {SOURCES.map(([n, href], i) => <span key={href}>{i ? ' · ' : ''}<a href={href} target="_blank" rel="noreferrer">{n}</a></span>)}. {t('yk.iconCredit')}</p>
        </>
      )}
      {open && <MonSheet id={open} settings={settings} onClose={() => setOpen(null)} onOpen={setOpen} onFight={act.fight} />}
    </div>
  );
}

/* ---------- início ---------- */
/** O que ajuda ao abrir: perguntar, ver o que vale hoje no jogo e chegar ao próprio time. */
export function YakkaHome({ settings, go }) {
  const { t, l } = useLang();
  const now = useNow(60_000);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(false);
  const owned = ownedOf(settings);
  const ask = text => { if (text.trim()) { board.q = text; go('guide'); } };
  const topic = id => { board.q = l(TOPICS.find(x => x.id === id).n); go('guide'); };
  const left = ts => { const m = Math.max(1, Math.round((ts - now) / 60_000)); const h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} d` : h ? `${h} h` : `${m} min`; };
  const contest = nextContest(now), live = now >= contest.start, xmas = xmasToday(now);
  return (
    <div className="screen">
      <div className="section-head" style={{ marginTop: 6, alignItems: 'center' }}>
        <h1 className="yk-title">Yakkamon</h1><span className="spacer" />
        <a className="btn btn-ghost btn-sm" href={YAKKA_LINKS.play} target="_blank" rel="noreferrer">{t('yk.play')} <Icon name="external" width="16" height="16" /></a>
      </div>
      <SearchBox value={q} onChange={setQ} placeholder={t('yk.guideSearch')} onEnter={() => ask(q)} />
      <div className="chip-row" style={{ marginTop: 10 }}>{t('yk.examples').split('|').slice(0, 4).map(x => <button className="chip" key={x} onClick={() => ask(x)}><TypeText>{x}</TypeText></button>)}</div>

      <div className="section">
        <div className="section-head"><h2>{t('yk.today')}</h2></div>
        <div className="list">
          <button className="list-row yk-row" onClick={() => setOpen(contest.id)}>
            <Mon id={contest.id} />
            <span className="grow"><span className="title">{t('yk.contest', { n: MON[contest.id].name })}</span><span className="sub">{t(live ? 'yk.contestDo' : 'yk.contestSoon')}</span></span>
            <span className="val"><strong className={live ? 'leaf' : ''}>{left(live ? contest.end : contest.start)}</strong><small>{t(live ? 'yk.toEnd' : 'yk.toStart')}</small></span>
          </button>
          {xmas && (
            <button className="list-row yk-row" onClick={() => topic('xmas')}>
              <Mon id="arok" />
              <span className="grow"><span className="title">{t('yk.xmas')}</span><span className="sub">{t('yk.xmasDo', { a: xmas.catches, b: l(xmas.other) })}</span></span>
              <span className="val"><strong className="leaf">{left(xmas.end)}</strong><small>{t('yk.toEnd')}</small></span>
            </button>
          )}
          <button className="list-row yk-row" onClick={() => topic('survival')}>
            <span className="yk-pic yk-pic-icon"><Icon name="trophy" width="22" height="22" /></span>
            <span className="grow"><span className="title">{t('yk.survival')}</span><span className="sub"><TypeText>{t('yk.survivalDo')}</TypeText></span></span>
            <span className="val"><strong className="leaf">{left(survivalEnd(now))}</strong><small>{t('yk.toEnd')}</small></span>
          </button>
        </div>
      </div>

      <div className="section">
        <div className="section-head"><h2>{t('yk.myTeam')}</h2>{owned.length > 0 && <><span className="count">{owned.length}</span><span className="spacer" /><button className="link-btn" onClick={() => setEditing(true)}>{t('yk.edit')}</button></>}</div>
        {owned.length ? (
          <>
            <div className="chip-row yk-mine-row">{owned.map(id => <button key={id} onClick={() => setOpen(id)}><Mon id={id} size={56} /><b>{MON[id].name}</b><small>{t('yk.lv')} {settings.yakkaMine?.[id]?.lv ?? board.level} · {settings.yakkaMine?.[id]?.cls ?? 'C'}</small></button>)}</div>
            <button className="btn btn-sun btn-block" style={{ marginTop: 12 }} onClick={() => { Object.assign(board, { mine: true, tab: 'rival' }); go('battle'); }}>{t('yk.whoToBring')}</button>
          </>
        ) : (
          <div className="card yk-empty"><p>{t('yk.teamEmpty')}</p><button className="btn btn-sun" onClick={() => setEditing(true)}>{t('yk.addMyTeam')}</button></div>
        )}
      </div>

      <div className="section yk-links">
        <button className="link-btn" onClick={() => go('rank')}>{t('yk.ranking')}</button>
        {['docs', 'discord', 'x', 'deposits', 'collection'].map(k => <a key={k} href={YAKKA_LINKS[k]} target="_blank" rel="noreferrer">{t(k === 'docs' ? 'yk.docs' : `yk.link.${k}`)}</a>)}
      </div>
      {editing && <MySheet settings={settings} onClose={() => setEditing(false)} />}
      {open && <MonSheet id={open} settings={settings} onClose={() => setOpen(null)} onOpen={setOpen} onFight={id => { Object.assign(board, { foes: [{ id, lv: board.level }], at: null, tab: 'rival' }); go('battle'); }} />}
    </div>
  );
}

/* ---------- Yakkapedia ---------- */
export function YakkaDex({ settings, go }) {
  const { t, l } = useLang();
  const [q, setQ] = useState('');
  const [type, setType] = useState(null);
  const [mine, setMine] = useState(false);
  const [open, setOpen] = useState(null);
  const owned = ownedOf(settings);
  const list = match(q).filter(m => (!type || m.type === type) && (!mine || owned.includes(m.id)));
  return (
    <div className="screen">
      <div className="section-head" style={{ marginTop: 6 }}><h2>Yakkapedia</h2><span className="count">{t('yk.dexCount', { n: MONS.length, own: owned.length })}</span></div>
      <p className="hint" style={{ margin: '0 2px 12px' }}>{t('yk.dexHint')}</p>
      <SearchBox value={q} onChange={setQ} placeholder={t('yk.dexSearch')} />
      <div className="chip-row" style={{ marginTop: 10 }}>
        <button className="chip" aria-pressed={mine} onClick={() => setMine(!mine)}>{t('yk.mineOnly')}</button>
        {TYPES.filter(x => MONS.some(m => m.type === x)).map(x => <button key={x} className="chip yk-type-chip" aria-pressed={type === x} style={{ '--type': TYPE[x].color }} onClick={() => setType(type === x ? null : x)}><TypeIcon id={x} />{l(TYPE[x])}</button>)}
      </div>
      <div className="yk-grid">
        {list.map(m => (
          <article className="card" key={m.id}>
            <button className="yk-open" onClick={() => setOpen(m.id)}>
              <Mon id={m.id} size={72} />
              <b>{m.name}</b>
              <span className="tags"><TypeTag id={m.type} /></span>
              <small>{l(RARITY[m.rarity])}</small>
            </button>
            <button className="yk-own" aria-pressed={owned.includes(m.id)} aria-label={t('yk.ownN', { n: m.name })} title={t('yk.own')} onClick={() => toggleOwned(m.id)}><Icon name={owned.includes(m.id) ? 'check' : 'heart'} width="18" height="18" /></button>
          </article>
        ))}
      </div>
      {!list.length && <p className="yk-none">{t('yk.noMon')}</p>}
      {open && <MonSheet id={open} settings={settings} onClose={() => setOpen(null)} onOpen={setOpen} onFight={id => { Object.assign(board, { foes: [{ id, lv: board.level }], at: null, tab: 'rival' }); go('battle'); }} />}
    </div>
  );
}
