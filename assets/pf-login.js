{
  // Demo sign-in. It chooses which tabs show; it does not protect the data: anyone who can open the dashboard can
  // read every dataset. Admin sees every tab and changes the settings; user sees Plant energy and Forecast results,
  // view-only: the user can switch plants and sees the settings the admin chose on this device.
  // "Keep me signed in" remembers the login on this device for 30 days (localStorage), until sign-out, or until that
  // login's username or password is changed.
  // Changed usernames and passwords are kept in this browser only (localStorage), the password as a salted SHA-256
  // hash. "Reset to the default accounts" on the sign-in screen removes them.
  // Outside a drawing this script only listens and sets hidden, class, value, disabled and aria-*, as the page's rule requires.
  const DEFAULTS = { admin: { name: 'admin', pass: 'solar-admin' }, user: { name: 'user', pass: 'solar-user' } };
  const USER_TABS = ['energy', 'results'];
  const KEY = 'pf-demo-role', ACC_KEY = 'pf-demo-accounts', REMEMBER_KEY = 'pf-demo-remember';
  const REMEMBER_DAYS = 30;
  // controls only the admin may use (the user keeps the plant selector)
  const ADMIN_CONTROLS = '.pf-ebar input, .pf-ebar select, .pf-ebar button, #pf-eday, #pf-account-open';
  const NAME_OK = /^[A-Za-z0-9._-]{3,32}$/;
  const q = (sel) => Array.from(document.querySelectorAll('.pf ' + sel));
  const val = (sel) => ((q(sel)[0] || {}).value || '');
  const show = (sel, on) => { for (const el of q(sel)) el.hidden = !on; };
  // the sign-in for this browser tab (sessionStorage) and, if asked, a remembered sign-in for this device (localStorage).
  // A remembered sign-in records a fingerprint of the login's current username and password hash, so changing them
  // ends it; session.get() is only called after saved and DEFAULTS exist.
  const session = {
    get() {
      try { const r = sessionStorage.getItem(KEY); if (r && DEFAULTS[r]) return r; } catch (e) { /* storage blocked */ }
      try {
        const v = JSON.parse(localStorage.getItem(REMEMBER_KEY) || 'null');
        if (v && DEFAULTS[v.role] && v.until > Date.now() && v.fp === fingerprint(v.role)) return v.role;
        if (v) localStorage.removeItem(REMEMBER_KEY);
      } catch (e) { /* storage blocked: sign in each time */ }
      return null;
    },
    set(role, remember) {
      try { if (role) sessionStorage.setItem(KEY, role); else sessionStorage.removeItem(KEY); } catch (e) { /* sign-in lasts until reload */ }
      try {
        if (role && remember) localStorage.setItem(REMEMBER_KEY, JSON.stringify({ role, fp: fingerprint(role), until: Date.now() + REMEMBER_DAYS * 864e5 }));
        else localStorage.removeItem(REMEMBER_KEY);
      } catch (e) { /* not remembered */ }
    },
    // after the signed-in person changes their own login, keep their remembered sign-in valid
    refresh(role) {
      try {
        const v = JSON.parse(localStorage.getItem(REMEMBER_KEY) || 'null');
        if (v && v.role === role) localStorage.setItem(REMEMBER_KEY, JSON.stringify(Object.assign(v, { fp: fingerprint(role) })));
      } catch (e) { /* ignore */ }
    },
  };
  // accounts changed in this browser: { admin?: {name, salt, hash}, user?: {name, salt, hash} }
  const saved = {
    get() { try { const v = JSON.parse(localStorage.getItem(ACC_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } },
    set(v) { try { localStorage.setItem(ACC_KEY, JSON.stringify(v)); return true; } catch (e) { return false; } },
    clear() { try { localStorage.removeItem(ACC_KEY); return true; } catch (e) { return false; } },
  };
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));
  const nameOf = (role) => { const s = saved.get()[role]; return s && s.name ? s.name : DEFAULTS[role].name; };
  function fingerprint(role) { const s = saved.get()[role]; return s && s.hash ? nameOf(role).toLowerCase() + ':' + s.hash.slice(0, 16) : 'default:' + DEFAULTS[role].name; }
  const check = async (role, name, pass) => {
    if (name.trim().toLowerCase() !== nameOf(role).toLowerCase()) return false;
    const s = saved.get()[role];
    if (s && s.hash && s.salt) return (await sha256(s.salt + ':' + pass)) === s.hash;
    return pass === DEFAULTS[role].pass;
  };
  let current = null;   // the role signed in now

  // ---------- show or hide a password. Each password box has a plain-text twin; the button swaps which one shows
  // and copies the value across, so only hidden, value and aria-* change. The password box is the one read.
  const passPairs = [];
  for (const btn of q('[data-pass-for]')) {
    const id = btn.dataset.passFor;
    const masked = document.getElementById(id), plain = document.getElementById(id + '-plain');
    if (!masked || !plain) continue;
    const setShown = (on, focus) => {
      const from = on ? masked : plain, to = on ? plain : masked;
      to.value = from.value;
      from.hidden = true; to.hidden = false;
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
      for (const el of btn.querySelectorAll('.pf-eye, .pf-pass-show')) el.toggleAttribute('hidden', on);
      for (const el of btn.querySelectorAll('.pf-eye-off, .pf-pass-hide')) el.toggleAttribute('hidden', !on);
      if (focus) { to.focus(); try { to.setSelectionRange(to.value.length, to.value.length); } catch (e) { /* not a text box */ } }
    };
    btn.addEventListener('click', () => setShown(btn.getAttribute('aria-pressed') !== 'true', true));
    masked.addEventListener('input', () => { plain.value = masked.value; });
    plain.addEventListener('input', () => { masked.value = plain.value; });
    passPairs.push({ id, masked, plain, setShown });
  }
  // empty the given password boxes and hide what they held again
  const clearPass = (...ids) => {
    for (const p of passPairs) if (ids.includes(p.id)) { p.masked.value = ''; p.plain.value = ''; p.setShown(false, false); }
  };

  // ---------- sign-in screen
  const pick = () => { const r = q('input[name="pf-role-pick"]').find((i) => i.checked); return r ? r.value : 'admin'; };
  const loginMsg = (id) => { for (const e of q('.pf-login-err, .pf-login-ok')) e.hidden = e.id !== id; };
  const syncPick = () => {
    const role = pick();
    for (const el of q('[data-for-role]')) el.hidden = el.dataset.forRole !== role;
    for (const lab of q('.pf-seg label')) { const i = lab.querySelector('input'); lab.classList.toggle('is-on', !!(i && i.checked)); }
  };
  const syncChangedNote = () => { const s = saved.get(); show('#login-changed', !!(s.admin || s.user)); };

  const enter = (role) => {
    current = role;
    show('#login', false);
    for (const el of q('#pf-app')) {
      el.hidden = false;
      el.classList.toggle('pf-role-user', role === 'user');
      el.classList.toggle('pf-role-admin', role === 'admin');
    }
    for (const t of q('.pf-tab')) t.hidden = role === 'user' && !USER_TABS.includes(t.dataset.tab);
    for (const el of q('[data-signed-in]')) el.hidden = el.dataset.signedIn !== role;
    for (const el of q(ADMIN_CONTROLS)) el.disabled = role === 'user';
    closeAccount();
    // a user must not land on a tab they cannot see (for example from a copied link)
    const cur = q('.pf-tab').find((t) => t.getAttribute('aria-selected') === 'true');
    if (role === 'user' && (!cur || !USER_TABS.includes(cur.dataset.tab))) {
      const e = q('.pf-tab[data-tab="energy"]')[0];
      if (e) e.click();
    }
  };
  const leave = () => {
    current = null;
    closeAccount();
    show('#pf-app', false);
    show('#login', true);
    clearPass('pf-login-pass');
    loginMsg(null);
    syncChangedNote();
    session.set(null);
    for (const el of q('#pf-login-remember')) el.checked = true;
    for (const el of q('#pf-login-name')) el.focus();
  };

  for (const f of q('#login-form')) {
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const role = pick(), name = val('#pf-login-name'), pass = val('#pf-login-pass');
      for (const b of q('#pf-login-go')) b.disabled = true;
      try {
        if (await check(role, name, pass)) {
          loginMsg(null); clearPass('pf-login-pass');
          session.set(role, q('#pf-login-remember').some((el) => el.checked));
          enter(role); return;
        }
        loginMsg((await check(role === 'admin' ? 'user' : 'admin', name, pass)) ? 'err-other' : 'err-wrong');
      } finally { for (const b of q('#pf-login-go')) b.disabled = false; }
    });
  }
  // a failed clear means storage is blocked, so nothing was ever saved and the defaults already apply
  for (const b of q('#pf-login-reset')) b.addEventListener('click', () => { saved.clear(); loginMsg('login-reset-ok'); syncChangedNote(); });

  // ---------- change username or password (signed in)
  const accRole = () => {
    if (current !== 'admin') return 'user';
    const r = q('input[name="pf-acc-role"]').find((i) => i.checked);
    return r ? r.value : 'admin';
  };
  const accMsg = (id) => { for (const e of q('.pf-acc-msg')) e.hidden = e.id !== id; };
  const syncAcc = () => {
    const role = accRole();
    for (const el of q('#pf-acc-name')) el.value = nameOf(role);
    for (const el of q('[data-acc-for]')) el.hidden = el.dataset.accFor !== role;
    for (const lab of q('.pf-acc-seg label')) { const i = lab.querySelector('input'); lab.classList.toggle('is-on', !!(i && i.checked)); }
  };
  const openAccount = () => {
    if (current !== 'admin') return;   // the user login is view-only
    show('#account', true);
    show('#acc-choose', current === 'admin');
    for (const i of q('#pf-acc-role-admin')) i.checked = true;
    clearPass('pf-acc-cur', 'pf-acc-new', 'pf-acc-new2');
    accMsg(null);
    syncAcc();
    for (const el of q('#pf-acc-cur')) el.focus();
  };
  function closeAccount() {
    show('#account', false);
    clearPass('pf-acc-cur', 'pf-acc-new', 'pf-acc-new2');
  }

  for (const f of q('#account-form')) {
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!current) return;
      const role = accRole(), other = role === 'admin' ? 'user' : 'admin';
      const cur = val('#pf-acc-cur'), name = val('#pf-acc-name').trim(), p1 = val('#pf-acc-new'), p2 = val('#pf-acc-new2');
      // the signed-in person proves who they are with their own current password
      if (!(await check(current, nameOf(current), cur))) return accMsg('acc-err-cur');
      if (!NAME_OK.test(name)) return accMsg('acc-err-name');
      if (name.toLowerCase() === nameOf(other).toLowerCase()) return accMsg('acc-err-taken');
      const nameChanged = name !== nameOf(role);
      if (!nameChanged && !p1) return accMsg('acc-err-none');
      if (p1 && p1.length < 8) return accMsg('acc-err-short');
      if (p1 !== p2) return accMsg('acc-err-match');
      const all = saved.get();
      const prev = all[role];
      let entry;
      if (p1) { const salt = newSalt(); entry = { name, salt, hash: await sha256(salt + ':' + p1) }; }
      else if (prev && prev.hash) entry = Object.assign({}, prev, { name });
      else { const salt = newSalt(); entry = { name, salt, hash: await sha256(salt + ':' + DEFAULTS[role].pass) }; }
      all[role] = entry;
      if (!saved.set(all)) return accMsg('acc-err-store');
      if (role === current) session.refresh(role);
      clearPass('pf-acc-cur', 'pf-acc-new', 'pf-acc-new2');
      accMsg(role === 'admin' ? 'acc-ok-admin' : 'acc-ok-user');
    });
  }
  for (const i of q('input[name="pf-role-pick"]')) i.addEventListener('change', () => { syncPick(); loginMsg(null); });
  for (const i of q('input[name="pf-acc-role"]')) i.addEventListener('change', () => { syncAcc(); accMsg(null); });
  for (const i of q('#pf-login-name, #pf-login-pass, #pf-login-pass-plain')) i.addEventListener('input', () => loginMsg(null));
  for (const i of q('#pf-acc-cur, #pf-acc-name, #pf-acc-new, #pf-acc-new2, #pf-acc-cur-plain, #pf-acc-new-plain, #pf-acc-new2-plain')) i.addEventListener('input', () => accMsg(null));
  for (const b of q('#pf-signout')) b.addEventListener('click', leave);
  for (const b of q('#pf-account-open')) b.addEventListener('click', openAccount);
  for (const b of q('#pf-acc-cancel')) b.addEventListener('click', closeAccount);

  syncPick();
  syncChangedNote();
  const role0 = session.get();
  if (role0 && DEFAULTS[role0]) enter(role0);
}
