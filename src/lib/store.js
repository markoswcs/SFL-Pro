import { useSyncExternalStore } from 'react';
import { defaultPrefs } from '../../supabase/functions/_shared/farm-timers.js';

const KEY = 'sflpro:v2';
const DEFAULTS = {
  farmId: '',
  apiKey: '', // Community API key do jogador; fica só neste aparelho (localStorage)
  currency: 'brl',
  sound: true,
  localAlerts: true,
  prefs: defaultPrefs(),
  pushEndpoint: null,
  favorites: [],
  lang: null,
  game: 'sfl',
  yakkaName: '',
  yakkaMine: {}, // { espécie: { lv, cls } }: nível e classe que a pessoa cadastrou
  yakkaSkip: [], // espécies que a pessoa disse que não tem: ficam fora das sugestões de time
  yakkaOwned: [], // espécies que a pessoa marcou como suas na Yakkapedia
  purchases: [],
  sellGoal: 0.15, // % de lucro: meta da Carteira e critério das oportunidades da aba Lucro
  positions: {}, // edição do preço médio e da cotação média por item
  txEdits: {}, // correções em ofertas aceitas (vêm do jogo, não da pessoa)
  txHidden: {},
  tourDone: false,
  demo: false, // fazenda de exemplo: nada do que se mexe nela é guardado
  strategy: null, // { start, balance }: desde quando a aba Lucro conta o resultado
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...DEFAULTS, ...saved, demo: false, prefs: { ...DEFAULTS.prefs, ...saved.prefs, categories: { ...DEFAULTS.prefs.categories, ...saved.prefs?.categories } } };
  } catch {
    return { ...DEFAULTS };
  }
}

let state = load();
const listeners = new Set();

export function getSettings() {
  return state;
}

export function setSettings(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  if (!state.demo) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* modo privado */ }
  listeners.forEach(l => l());
}

/** Abre o app com a fazenda de exemplo, sem tocar no que está salvo no aparelho. */
export function startDemo() {
  setSettings({ demo: true, tourDone: true, game: 'sfl' });
}

/** Sai do exemplo e volta ao que estava salvo. */
export function endDemo() {
  state = load();
  listeners.forEach(l => l());
}

export function resetSettings() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  state = { ...DEFAULTS };
  listeners.forEach(l => l());
}

export function useSettings() {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, getSettings);
}
