// Shares the admin's dashboard settings with every device (website build only).
// The settings live in data/shared-settings.json in the GitHub repository that hosts the site. Every device reads
// that file when the app opens, when it comes back on screen, when the connection returns and every minute while it
// is on screen, and applies it; the user login is view-only, so users always show the admin's settings.
// An admin device with a GitHub access token (fine-grained, Contents read and write on this repository only, kept in
// this browser's localStorage) writes the file a few seconds after the admin's last change. Without a token, the
// admin's changes stay on that device. GitHub Pages republishes the site after each change, which takes about a minute.
(function () {
  if (!window.dash || !dash.setParams) return;
  const REPO = 'arsh-a-shaikh/mini-project', BRANCH = 'main', FILE = 'data/shared-settings.json';
  const SHARED = ['period', 'base_kw', 'aux_pct', 'load_mw', 'load_when', 'day'];   // the plant choice stays personal
  const TOKEN_KEY = 'pf-sync-token', STATE_KEY = 'pf-sync-state';
  const DELAY = 4000, POLL = 60000;
  const $ = (id) => document.getElementById(id);
  const app = $('pf-app');
  const role = () => (!app || app.hidden ? null : app.classList.contains('pf-role-user') ? 'user' : 'admin');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
  };
  const token = () => store.get(TOKEN_KEY) || '';
  // pending: the admin changed settings on this device that are not in the shared file yet
  const st = (() => { try { return Object.assign({ pending: false, shared: null }, JSON.parse(store.get(STATE_KEY) || '{}')); } catch (e) { return { pending: false, shared: null }; } })();
  const saveState = () => store.set(STATE_KEY, JSON.stringify(st));
  const pick = (p) => { const o = {}; for (const k of SHARED) if (p[k] !== undefined && p[k] !== null) o[k] = p[k]; return o; };
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

  let applying = false, timer = null, busy = false, rev = 0, remote = null, error = '';

  // ---------- every device: read the shared settings and apply them
  const apply = (doc) => {
    if (!doc || typeof doc.settings !== 'object') return;
    remote = doc;
    if (st.pending) return;                     // this admin's own changes are newer; they are shared (or kept) first
    const cur = dash.params(), upd = {};
    for (const [k, v] of Object.entries(pick(doc.settings))) if (String(cur[k]) !== String(v)) upd[k] = v;
    if (Object.keys(upd).length) { applying = true; try { dash.setParams(upd); } finally { applying = false; } }
  };
  const check = () => {
    if (location.protocol === 'file:' || document.visibilityState === 'hidden') return;
    fetch(FILE, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((doc) => { apply(doc); render(); }).catch(() => { /* offline */ });
  };

  // ---------- admin device: write the shared settings to the repository
  const b64 = (s) => { let bin = ''; for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b); return btoa(bin); };
  const api = (path, opts = {}) => fetch('https://api.github.com/repos/' + REPO + path, Object.assign({}, opts, {
    headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }));
  const problem = (status) => status === 401 ? 'GitHub did not accept the token. It may have expired: create a new one and paste it again.'
    : status === 403 || status === 404 ? 'The token cannot edit ' + REPO + '. Give it access to that repository with Contents set to "Read and write".'
      : 'GitHub returned an error (' + status + '). Your changes will be shared on the next try.';
  let retryable = true;
  async function publish() {
    if (!token() || busy || !st.pending) return;
    if (navigator.onLine === false) { error = 'No connection. Your changes will be shared when you are back online.'; render(); return; }
    busy = true; error = ''; retryable = true; render();
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const mine = rev;
        const doc = { note: 'Dashboard settings shared with every device. Written by the dashboard admin from the app.',
          updated: new Date().toISOString(), settings: pick(dash.params()) };
        const got = await api('/contents/' + FILE + '?ref=' + BRANCH);
        let sha = null;
        if (got.status !== 404) { if (!got.ok) throw got.status; sha = (await got.json()).sha; }
        const put = await api('/contents/' + FILE, { method: 'PUT', body: JSON.stringify(Object.assign(
          { message: 'Update shared dashboard settings', content: b64(JSON.stringify(doc, null, 1) + '\n'), branch: BRANCH }, sha ? { sha } : {})) });
        if (put.ok) { remote = doc; st.shared = doc.updated; if (rev === mine) st.pending = false; saveState(); return; }
        if ((put.status === 409 || put.status === 422) && attempt === 0) continue;   // saved elsewhere in between: retry once
        throw put.status;
      }
    } catch (status) {
      retryable = !(status === 401 || status === 403 || status === 404);
      error = typeof status === 'number' ? problem(status) : 'Could not reach GitHub. Your changes will be shared on the next try.';
    } finally {
      busy = false; render();
      if (st.pending && token() && retryable) { clearTimeout(timer); timer = setTimeout(publish, error ? POLL : DELAY); }
    }
  }
  const schedule = () => { clearTimeout(timer); if (token()) timer = setTimeout(publish, DELAY); };
  const setParams = dash.setParams.bind(dash);
  dash.setParams = (o) => {
    setParams(o);
    if (applying || role() !== 'admin' || !SHARED.some((k) => k in o)) return;
    rev += 1; st.pending = true; error = ''; saveState(); render(); schedule();
  };

  // ---------- admin panel and status
  function render() {
    const on = !!token(), panel = $('sa-sync'), badge = $('sa-sync-badge'), status = $('sa-sync-status');
    if (panel && role() !== 'admin') panel.hidden = true;
    let text, b;
    if (!on) { b = 'off'; text = st.pending ? 'Your changes are on this device only. Turn on sharing to send them to every device, or switch back to the shared settings.'
      : 'Off on this device: settings you change here stay on this device.'; }
    else if (error) { b = 'error'; text = error; }
    else if (busy) { b = '…'; text = 'Sharing your changes…'; }
    else if (st.pending) { b = '…'; text = 'Your changes will be shared in a moment.'; }
    else { b = 'on'; text = 'On. ' + (st.shared ? 'Last shared ' + when(st.shared) + '. ' : '') + 'Other devices show changes within about two minutes.'; }
    if (badge) { badge.textContent = b; badge.dataset.state = !on ? 'off' : error ? 'error' : (busy || st.pending) ? 'busy' : 'on'; }
    if (status) status.textContent = text;
    const show = (id, v) => { const el = $(id); if (el) el.hidden = !v; };
    show('sa-sync-remove', on);
    show('sa-sync-useshared', st.pending && !!remote);
    const saveBtn = $('sa-sync-save'); if (saveBtn) saveBtn.textContent = on ? 'Replace token and share now' : 'Save and share now';
    const note = $('sa-sync-note');
    if (note) { note.hidden = !remote || !remote.updated; note.textContent = remote && remote.updated ? 'Shared by the admin; last changed ' + when(remote.updated) + '.' : ''; }
  }
  const open = $('sa-sync-open'), close = $('sa-sync-close'), save = $('sa-sync-save'), remove = $('sa-sync-remove'), useShared = $('sa-sync-useshared');
  if (open) open.addEventListener('click', () => { const p = $('sa-sync'); if (p && role() === 'admin') { p.hidden = !p.hidden; if (!p.hidden) p.scrollIntoView({ block: 'nearest' }); } render(); });
  if (close) close.addEventListener('click', () => { $('sa-sync').hidden = true; });
  if (save) save.addEventListener('click', () => {
    const input = $('sa-sync-token'), t = input ? input.value.trim() : '';
    if (!t) { error = ''; if ($('sa-sync-status')) $('sa-sync-status').textContent = 'Paste a token first.'; return; }
    store.set(TOKEN_KEY, t); if (input) input.value = '';
    error = ''; rev += 1; st.pending = true; saveState(); publish();          // share the current settings straight away
  });
  if (remove) remove.addEventListener('click', () => { store.set(TOKEN_KEY, null); clearTimeout(timer); error = ''; render(); });
  if (useShared) useShared.addEventListener('click', () => { st.pending = false; saveState(); apply(remote); render(); });

  if (app) new MutationObserver(() => { render(); if (role() === 'admin' && st.pending) schedule(); }).observe(app, { attributes: true, attributeFilter: ['hidden', 'class'] });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('online', () => { check(); if (st.pending) schedule(); });
  setInterval(check, POLL);
  render();
  check();
  if (st.pending && role() === 'admin') schedule();
})();
