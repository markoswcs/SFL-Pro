import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { disablePush, enablePush, farmKeyStatus, getSubscription, saveFarmKey, syncPrefs } from '../lib/push.js';
import { getSettings, resetSettings, setSettings } from '../lib/store.js';
import { useT } from '../i18n.js';
import { Icon, Notice, useToast } from '../ui.jsx';

export function CredentialsForm({ settings, onSaved, compact = false }) {
  const t = useT();
  const toast = useToast();
  const [farmId, setFarmId] = useState(settings.farmId);
  const [apiKey, setApiKey] = useState('');
  const [hasKey, setHasKey] = useState(!!settings.apiKey);
  const [keyMsg, setKeyMsg] = useState(null);
  const [state, setState] = useState({ busy: false, error: null, ok: null });

  // Mostra se já há chave guardada (neste aparelho ou no servidor, para o push).
  useEffect(() => {
    if (getSettings().apiKey) { setHasKey(true); return; }
    const id = farmId.trim().replace(/\D/g, '');
    if (!id) { setHasKey(false); return; }
    let live = true;
    const timer = setTimeout(() => {
      farmKeyStatus(id).then(v => { if (live) setHasKey(v); });
    }, 500);
    return () => { live = false; clearTimeout(timer); };
  }, [farmId]);

  async function removeKey() {
    const id = farmId.trim().replace(/\D/g, '');
    setSettings({ apiKey: '' });
    setHasKey(false);
    setKeyMsg(t('form.apiKeyRemoved'));
    // Limpar a cópia do servidor (push) é best-effort: não trava a tela.
    if (id) saveFarmKey(id, '').catch(() => {});
  }

  async function save(e) {
    e.preventDefault();
    const id = farmId.trim().replace(/\D/g, '');
    if (!id) { setState({ busy: false, error: t('form.required'), ok: null }); return; }
    const typedKey = apiKey.trim();
    if (!typedKey && !getSettings().apiKey) {
      setState({ busy: false, error: t('form.apiKeyRequired'), ok: null });
      return;
    }
    setState({ busy: true, error: null, ok: null });
    try {
      // A chave fica guardada neste aparelho e é ela que a busca da fazenda usa.
      if (typedKey) {
        setSettings({ apiKey: typedKey });
        setHasKey(true);
        setApiKey('');
        setKeyMsg(t('form.apiKeySaved'));
        // Cópia no servidor só para as notificações push lerem a fazenda com o
        // app fechado; se falhar, a entrada no app não é afetada.
        saveFarmKey(id, typedKey).catch(() => {});
      }
      const farm = await api.farm(id);
      setState({ busy: false, error: null, ok: t('form.found', { name: farm?.username ? `: ${farm.username}` : '' }) });
      const changed = id !== settings.farmId;
      setSettings({ farmId: id });
      // Trocou de fazenda com o push ativo: reinscreve este aparelho na fazenda nova.
      if (changed && settings.pushEndpoint && (await getSubscription())) {
        await enablePush({ farmId: id, prefs: settings.prefs }).catch(() => {});
      }
      toast(t('form.saved'));
      onSaved?.();
    } catch (err) {
      setState({ busy: false, error: err.message, ok: null });
    }
  }

  return (
    <form onSubmit={save} style={{ display: 'grid', gap: 14 }}>
      <div className="field">
        <label htmlFor="farm-id">{t('form.farmId')}</label>
        <input id="farm-id" className="input" inputMode="numeric" autoComplete="off" placeholder="2601876753363557" value={farmId} onChange={e => setFarmId(e.target.value)} />
        <span className="hint">{t('form.farmIdHint')}</span>
      </div>
      <div className="field">
        <label htmlFor="api-key">{t('form.apiKey')}</label>
        <input id="api-key" className="input" type="password" autoComplete="off" placeholder="••••••••" value={apiKey} onChange={e => setApiKey(e.target.value)} />
        <span className="hint">{t('form.apiKeyHint')}</span>
        <span className="hint">{t('form.apiKeyWhere')}</span>
        {hasKey && <span className="hint">✓ {t('form.apiKeySet')} · <button type="button" className="link-btn" onClick={removeKey} disabled={state.busy}>{t('form.apiKeyRemove')}</button></span>}
        {keyMsg && <span className="hint">{keyMsg}</span>}
      </div>
      {state.error && <Notice kind="err">{state.error}</Notice>}
      {state.ok && <Notice kind="ok">{state.ok}</Notice>}
      <button className="btn btn-sun" disabled={state.busy}>{state.busy ? t('form.searching') : compact ? t('form.enter') : t('form.save')}</button>
    </form>
  );
}

export default function Settings({ settings, install }) {
  const t = useT();
  const toast = useToast();

  const changeLang = lang => {
    setSettings({ lang });
    // As notificações push passam a vir no idioma novo.
    if (settings.pushEndpoint) syncPrefs(settings.pushEndpoint, getSettings().prefs).catch(() => {});
  };

  return (
    <div className="screen">
      <div className="section-head" style={{ marginTop: 6 }}><h2>{t('settings.title')}</h2></div>

      {!settings.demo && <div className="card"><CredentialsForm settings={settings} /></div>}

      <div className="section">
        <div className="section-head"><h2>{t('settings.prefs')}</h2></div>
        <div className="list">
          <div className="pref">
            <Icon name="globe" width="26" height="26" />
            <div className="grow"><div className="title">{t('settings.language')}</div><div className="sub">{t('settings.languageSub')}</div></div>
            <select className="input" style={{ width: 'auto', minHeight: 40 }} value={settings.lang ?? 'pt'} onChange={e => changeLang(e.target.value)}>
              <option value="pt">🇧🇷 Português</option>
              <option value="en">🇺🇸 English</option>
            </select>
          </div>
          <div className="pref">
            <Icon name="market" width="26" height="26" />
            <div className="grow"><div className="title">{t('settings.currency')}</div><div className="sub">{t('settings.currencySub')}</div></div>
            <select className="input" style={{ width: 'auto', minHeight: 40 }} value={settings.currency} onChange={e => setSettings({ currency: e.target.value })}>
              <option value="brl">R$ BRL</option>
              <option value="usd">US$ USD</option>
              <option value="eur">€ EUR</option>
            </select>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head"><h2>{t('settings.app')}</h2></div>
        <div className="list">
          <div className="pref">
            <Icon name="download" width="26" height="26" />
            <div className="grow"><div className="title">{t('settings.install')}</div><div className="sub">{install.installed ? t('settings.installed') : t('settings.installSub')}</div></div>
            {install.available && <button className="btn btn-sun btn-sm" onClick={install.prompt}>{t('install.action')}</button>}
          </div>
          <a className="pref" href="https://github.com/markoswcs/SFL-Pro" target="_blank" rel="noreferrer">
            <Icon name="github" width="26" height="26" />
            <div className="grow"><div className="title">{t('settings.github')}</div><div className="sub">{t('settings.githubSub')}</div></div>
            <Icon name="external" width="18" height="18" className="chev-r" />
          </a>
          <div className="pref">
            <Icon name="info" width="26" height="26" />
            <div className="grow"><div className="title">{t('tour.replay')}</div><div className="sub">{t('tour.replaySub')}</div></div>
            <button className="btn btn-ghost btn-sm" onClick={() => setSettings({ tourDone: false, game: 'sfl' })}>{t('tour.start')}</button>
          </div>
          <div className="pref">
            <Icon name="x" width="26" height="26" />
            <div className="grow"><div className="title">{t('settings.clear')}</div><div className="sub">{t('settings.clearSub')}</div></div>
            <button
              className="btn btn-danger btn-sm"
              onClick={async () => {
                if (!confirm(t('settings.clearConfirm'))) return;
                await disablePush().catch(() => {});
                resetSettings();
                toast(t('settings.cleared'));
              }}
            >{t('settings.clearAction')}</button>
          </div>
        </div>
      </div>

      <p className="hint" style={{ textAlign: 'center', margin: '28px 0 8px' }}>{t('settings.footer')}</p>
    </div>
  );
}
