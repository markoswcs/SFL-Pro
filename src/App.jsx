import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { CATEGORIES, extractTimers, groupTimers } from '../supabase/functions/_shared/farm-timers.js';
import { itemImage } from '../supabase/functions/_shared/item-image.js';
import { useGameData, useNow } from './lib/hooks.js';
import { enablePush, saveFarmKey, scheduleLocal, syncPrefs } from './lib/push.js';
import { farmLink, SUPPORT } from './lib/farmInfo.js';
import { endDemo, setSettings, startDemo, useSettings } from './lib/store.js';
import { useT } from './i18n.js';
import { copyText, Icon, ItemImg, Notice, Sheet, ToastProvider, useToast } from './ui.jsx';
import Farm from './screens/Farm.jsx';
import Market from './screens/Market.jsx';
import Alerts from './screens/Alerts.jsx';
import Settings, { CredentialsForm } from './screens/Settings.jsx';
import { YakkaRank } from './screens/Yakkamon.jsx';
import Tour from './Tour.jsx';
import walletQr from './assets/wallet-qr.png';

// As telas do Yakkamon (menos o ranking) trazem os dados do Yakkamon: ficam fora do pacote que abre o app.
const guide = name => lazy(() => import('./screens/YakkaGuide.jsx').then(m => ({ default: m[name] })));
const YakkaHome = guide('YakkaHome');
const YakkaBattle = guide('YakkaBattle');
const YakkaGuide = guide('YakkaGuide');
const YakkaDex = guide('YakkaDex');

// Cada jogo tem as próprias abas; Ajustes é compartilhado.
const TABS = {
  sfl: [['farm', 'farm'], ['market', 'market'], ['alerts', 'bell'], ['settings', 'gear']],
  yakka: [['yakka', 'egg'], ['battle', 'swords'], ['guide', 'search'], ['dex', 'book'], ['settings', 'gear']],
};
// O ranking fica fora da barra: abre pelo Início ou por ?tab=rank.
const HIDDEN = { sfl: [], yakka: ['rank'] };
const HOME = { sfl: 'farm', yakka: 'yakka' };

function GameSwitch({ game, onChange }) {
  const t = useT();
  return (
    <div className="game-switch" data-tour="game" role="tablist" aria-label={t('game.switch')}>
      {/* No celular só os ícones aparecem; o nome fica no aria-label e no title. */}
      <button role="tab" aria-selected={game === 'sfl'} aria-label="Sunflower Land" title="Sunflower Land" onClick={() => onChange('sfl')}><ItemImg name="Sunflower" size={20} /> <span className="gs-name">Sunflower</span></button>
      <button role="tab" aria-selected={game === 'yakka'} aria-label="Yakkamon" title="Yakkamon" onClick={() => onChange('yakka')}><span className="yk-egg" aria-hidden="true" /> <span className="gs-name">Yakkamon</span></button>
    </div>
  );
}

function useInstall() {
  const [event, setEvent] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches);
  useEffect(() => {
    const onPrompt = e => { e.preventDefault(); setEvent(e); };
    const onInstalled = () => { setInstalled(true); setEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  return { available: !!event && !installed, installed, prompt: async () => { await event?.prompt(); setEvent(null); } };
}

export function LanguagePicker() {
  const t = useT();
  return (
    <div className="lang-pick">
      <button onClick={() => setSettings({ lang: 'pt' })}><span className="flag">🇧🇷</span>Português</button>
      <button onClick={() => setSettings({ lang: 'en' })}><span className="flag">🇺🇸</span>English</button>
      <span className="sr-only">{t('lang.title')}</span>
    </div>
  );
}

function Welcome({ settings }) {
  const t = useT();
  if (!settings.lang) {
    return (
      <div className="onboard screen">
        <img className="logo" src="/icons/icon-192.png" alt="" width="84" height="84" />
        <div>
          <h1>SFL <b>Pro</b></h1>
          <p className="dim" style={{ marginTop: 10 }}>Escolha o idioma · Choose your language</p>
        </div>
        <LanguagePicker />
      </div>
    );
  }
  return (
    <div className="onboard screen">
      <img className="logo" src="/icons/icon-192.png" alt="" width="84" height="84" />
      <div>
        <h1>{t('onboard.title1')}<br /><b>{t('onboard.title2')}</b></h1>
        <p className="dim" style={{ marginTop: 10 }}>{t('onboard.text')}</p>
      </div>
      <ol className="steps">
        <li>{t('onboard.s1')}</li>
        <li>{t('onboard.s2')}</li>
        <li>{t('onboard.s3')}</li>
      </ol>
      <button className="btn btn-ghost btn-block" onClick={startDemo}><ItemImg name="Sunflower" size={22} /> {t('onboard.demo')}</button>
      <div className="card"><CredentialsForm settings={settings} compact /></div>
      <button className="link-btn" onClick={() => setSettings({ lang: null })}>🌐 {settings.lang === 'en' ? 'Português' : 'English'}</button>
    </div>
  );
}

function SupportSheet({ onClose }) {
  const t = useT();
  const toast = useToast();
  return (
    <Sheet open onClose={onClose} title={t('support.title')} icon={<Icon name="heart" width="26" height="26" style={{ color: '#ff5e7e' }} />}>
      <p className="dim" style={{ fontSize: 14 }}>{t('support.text')}</p>
      <a className="btn btn-sun btn-block" style={{ marginTop: 16 }} href={farmLink(SUPPORT.farmId)} target="_blank" rel="noreferrer">
        <ItemImg name="Sunflower" size={22} /> {t('support.visit')}
      </a>
      <p className="hint" style={{ textAlign: 'center', marginTop: 6 }}>Farm ID #{SUPPORT.farmId}</p>
      <h3 className="sheet-sub">{t('support.wallet')}</h3>
      <div className="wallet-box">
        <img className="wallet-qr" src={walletQr} alt={t('support.qr')} width="200" height="200" />
        <div className="wallet-addr">{SUPPORT.wallet}</div>
        <button className="btn btn-ghost" onClick={async () => { if (await copyText(SUPPORT.wallet)) toast(t('farm.copied')); }}>
          <Icon name="copy" width="18" height="18" /> {t('support.copy')}
        </button>
      </div>
      <p style={{ textAlign: 'center', marginTop: 16, fontWeight: 700 }}>{t('support.thanks')}</p>
    </Sheet>
  );
}

function Shell() {
  const settings = useSettings();
  const t = useT();
  const toast = useToast();
  const install = useInstall();
  const game = settings.game === 'yakka' ? 'yakka' : 'sfl';
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') ?? HOME[game]);
  const [update, setUpdate] = useState(null);
  const [support, setSupport] = useState(false);
  const data = useGameData({ farmId: settings.farmId, demo: settings.demo });
  const now = useNow(15_000);

  // Envia as preferências ao servidor um instante depois da última mudança, venha de qual tela vier
  // (Alertas, aba Lucro, ou a Carteira atualizando as posições).
  const prefsKey = JSON.stringify(settings.prefs);
  // Também manda uma vez ao abrir o app, para o servidor nunca ficar com uma versão velha.
  useEffect(() => {
    if (!settings.pushEndpoint || settings.demo) return;
    const timer = setTimeout(() => {
      syncPrefs(settings.pushEndpoint, settings.prefs).catch(e => console.error('preferências não sincronizaram', e));
      // Garante a chave pessoal registrada no servidor (push com app fechado lê a fazenda
      // com a chave do próprio jogador). Idempotente; cobre quem salvou a chave no aparelho
      // antes de existir esse registro.
      if (settings.farmId && settings.apiKey) saveFarmKey(settings.farmId, settings.apiKey).catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [prefsKey, settings.pushEndpoint]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.documentElement.lang = settings.lang === 'en' ? 'en' : 'pt-BR'; }, [settings.lang]);
  useEffect(() => {
    document.documentElement.dataset.game = game;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', game === 'yakka' ? '#120e1c' : '#0c110d');
  }, [game]);

  useEffect(() => {
    const updateSW = registerSW({ onNeedRefresh: () => setUpdate(() => () => updateSW(true)) });
  }, []);

  // Mensagens do service worker: clique numa notificação e renovação da inscrição de push.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const onMessage = e => {
      if (e.data?.type === 'NAVIGATE') { setSettings({ game: 'sfl' }); setTab(new URL(e.data.url).searchParams.get('tab') ?? 'farm'); }
      if (e.data?.type === 'RESUBSCRIBE' && settings.farmId && settings.pushEndpoint) {
        enablePush({ farmId: settings.farmId, prefs: settings.prefs }).then(endpoint => setSettings({ pushEndpoint: endpoint })).catch(() => {});
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [settings.farmId, settings.prefs, settings.pushEndpoint]);

  const timers = useMemo(() => extractTimers(data.farm), [data.farm]);
  // Deixa guardada no aparelho a arte de cada item que pode virar aviso: na hora do push o ícone
  // sai da cópia local, sem esperar a rede do celular acordar.
  const iconKey = useMemo(() => [...new Set([...timers.map(t => t.image), ...CATEGORIES.map(c => c.image)])].sort().join('|'), [timers]);
  useEffect(() => {
    if (!iconKey || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(reg => reg.active?.postMessage({ type: 'WARM_ICONS', urls: iconKey.split('|').map(itemImage) })).catch(() => {});
  }, [iconKey]);
  useEffect(() => {
    if (!settings.localAlerts || settings.pushEndpoint || settings.demo) return undefined;
    return scheduleLocal(timers, settings.prefs, { sound: settings.sound, lang: settings.lang });
  }, [timers, settings.prefs, settings.localAlerts, settings.sound, settings.lang, settings.pushEndpoint, settings.demo]);

  const readyCount = useMemo(() => groupTimers(timers).filter(g => g.readyAt <= now && g.category !== 'sales' && g.category !== 'floatingIsland').reduce((n, g) => n + g.count, 0), [timers, now]);
  useEffect(() => {
    document.title = readyCount ? `(${readyCount}) SFL Pro` : 'SFL Pro — Sunflower Land';
    if (!settings.demo) navigator.setAppBadge?.(readyCount || undefined)?.catch?.(() => {});
  }, [readyCount, settings.demo]);

  const go = id => {
    setTab(id);
    history.replaceState(null, '', id === 'farm' ? '/' : `/?tab=${id}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchGame = id => {
    setSettings({ game: id });
    go(HOME[id]);
  };
  // O Yakkamon não precisa de Farm ID; só o idioma. O SFL Pro entra com Farm ID
  // + chave pessoal da Community API (cada jogador usa a própria chave).
  const needsSetup = !settings.lang || (game === 'sfl' && !settings.demo && (!settings.farmId || !settings.apiKey));
  const tabs = TABS[game];
  // Tour de boas-vindas: aparece uma vez, depois que a fazenda carrega.
  const showTour = !needsSetup && !settings.tourDone && !!data.farm;
  const tourTab = useCallback(id => { setSettings({ game: 'sfl' }); setTab(id); }, []);
  const current = tabs.some(([id]) => id === tab) || HIDDEN[game].includes(tab) ? tab : HOME[game];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><img src="/icons/icon-192.png" alt="" width="34" height="34" /> <span className="brand-name">SFL <b>Pro</b></span></div>
        {settings.lang && <GameSwitch game={game} onChange={switchGame} />}
        <span className="spacer" />
        {!needsSetup && game === 'sfl' && (
          <span className={`sync-dot ${data.error ? 'err' : ''}`} title={data.error ? t('top.error') : t('top.live')}><i /> <span>{data.error ? t('top.error') : settings.demo ? t('top.demo') : data.updatedAt ? t('top.live') : '…'}</span></span>
        )}
        <button className="support-btn" onClick={() => setSupport(true)}><Icon name="heart" /> <span>{t('top.support')}</span></button>
        {!needsSetup && game === 'sfl' && (
          <button className={`icon-btn ${data.loading ? 'spin' : ''}`} aria-label={t('top.refresh')} onClick={() => { data.refresh(); toast(t('top.refreshing')); }}>
            <Icon name="refresh" />
          </button>
        )}
      </header>

      {update && (
        <div className="card install">
          <Icon name="download" width="22" height="22" />
          <div className="grow"><b>{t('update.available')}</b></div>
          <button className="btn btn-sun btn-sm" onClick={update}>{t('update.action')}</button>
        </div>
      )}

      {install.available && current === HOME[game] && !needsSetup && (
        <div className="card install">
          <img src="/icons/icon-192.png" alt="" />
          <div className="grow"><b>{t('install.title')}</b><div className="muted" style={{ fontSize: 13 }}>{t('install.text')}</div></div>
          <button className="btn btn-sun btn-sm" onClick={install.prompt}>{t('install.action')}</button>
        </div>
      )}

      <main>
        {needsSetup ? <Welcome settings={settings} /> : (
          <>
            {settings.demo && game === 'sfl' && (
              <div style={{ marginBottom: 12 }}><Notice>{t('demo.notice')}{' '}<button className="link-btn" onClick={() => { endDemo(); go('farm'); }}>{t('demo.useMine')}</button></Notice></div>
            )}
            {current === 'farm' && <Farm data={data} settings={settings} onOpenSettings={() => go('settings')} />}
            {current === 'market' && <Market data={data} settings={settings} />}
            {current === 'alerts' && <Alerts data={data} settings={settings} />}
            {current === 'rank' && <YakkaRank settings={settings} go={go} />}
            <Suspense fallback={<div className="skeleton" style={{ height: 320 }} />}>
              {current === 'yakka' && <YakkaHome settings={settings} go={go} />}
              {current === 'battle' && <YakkaBattle settings={settings} go={go} />}
              {current === 'guide' && <YakkaGuide settings={settings} go={go} />}
              {current === 'dex' && <YakkaDex settings={settings} go={go} />}
            </Suspense>
            {current === 'settings' && <Settings settings={settings} install={install} />}
          </>
        )}
      </main>

      {!needsSetup && (
        <nav className="tabbar" aria-label="Menu" style={{ '--tabs': tabs.length }}>
          {tabs.map(([id, icon]) => (
            <button key={id} data-tour={`tab-${id}`} aria-current={current === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon name={icon} />
              {t(`tab.${id}`)}
              {id === 'farm' && readyCount > 0 && current !== 'farm' && <span className="badge">{readyCount}</span>}
            </button>
          ))}
        </nav>
      )}

      {support && <SupportSheet onClose={() => setSupport(false)} />}
      {showTour && <Tour onTab={tourTab} onClose={() => setSettings({ tourDone: true })} />}
    </div>
  );
}

export default function App() {
  return <ToastProvider><Shell /></ToastProvider>;
}
