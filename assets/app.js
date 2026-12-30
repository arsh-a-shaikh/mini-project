// Installable app: registers the offline cache, offers installation where the browser allows it, and tells people
// with the dashboard open when a newer version has been published.
(function () {
  // ---------- update notice. VERSION is this page's build; the offline cache (sw.js) reports its own build when asked.
  var VERSION = 'solar-dash-e30f71a347f4';
  var upd = document.getElementById('sa-update'), say = document.getElementById('sa-update-say');
  var older = {}, shown = '', dismissed = '';
  var showUpdate = function (v) {
    if (!upd || v === shown || v === dismissed) return;
    shown = v; upd.hidden = false;
    if (say) say.textContent = 'A new version of the dashboard is available. Reload to use it.';
  };
  if (upd) {
    document.getElementById('sa-update-reload').addEventListener('click', function () { location.reload(); });
    document.getElementById('sa-update-later').addEventListener('click', function () {
      upd.hidden = true; dismissed = shown; shown = '';
      if (say) say.textContent = '';
    });
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    var sw = navigator.serviceWorker;
    var ask = function (why) { if (sw.controller) sw.controller.postMessage({ type: 'solar-dash-version?', why: why }); };
    sw.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.type !== 'solar-dash-version' || !d.version || d.version === VERSION) return;
      // a different build reported at start-up is the older offline copy this page has just replaced
      if (d.why === 'load') { older[d.version] = true; return; }
      if (!older[d.version]) showUpdate(d.version);
    });
    if (sw.startMessages) sw.startMessages();
    sw.addEventListener('controllerchange', function () { ask('check'); });   // a new version has just taken over
    ask('load');
    sw.register('./sw.js').then(function (reg) {
      // look for a newer version when the person comes back to the app, when the connection returns, and every
      // 15 minutes while it is on screen
      var check = function () {
        if (navigator.onLine === false) return;
        reg.update().then(function () { ask('check'); }, function () { /* offline or the site is unreachable */ });
      };
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('online', check);
      setInterval(function () { if (document.visibilityState === 'visible') check(); }, 15 * 60 * 1000);
    }).catch(function (e) { console.warn('Offline cache not available:', e); });
  }

  // ---------- install banner
  var bar = document.getElementById('sa-app');
  if (!bar) return;
  var text = document.getElementById('sa-app-text'), ios = document.getElementById('sa-app-ios');
  var btn = document.getElementById('sa-app-install'), close = document.getElementById('sa-app-close');
  var installed = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var dismissed = false;
  try { dismissed = localStorage.getItem('pf-app-dismissed') === '1'; } catch (e) {}
  if (installed || dismissed || location.protocol === 'file:') return;
  var offer = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); offer = e;
    text.hidden = false; ios.hidden = true; btn.hidden = false; bar.hidden = false;
  });
  btn.addEventListener('click', function () {
    if (!offer) return;
    offer.prompt();
    offer.userChoice.then(function () { offer = null; bar.hidden = true; }, function () { offer = null; });
  });
  window.addEventListener('appinstalled', function () { bar.hidden = true; });
  close.addEventListener('click', function () {
    bar.hidden = true;
    try { localStorage.setItem('pf-app-dismissed', '1'); } catch (e) {}
  });
  var appleTouch = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (appleTouch) { text.hidden = true; btn.hidden = true; ios.hidden = false; bar.hidden = false; }
})();
