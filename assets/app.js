// Installable app: registers the offline cache and offers installation where the browser allows it.
(function () {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(function (e) { console.warn('Offline cache not available:', e); });
  }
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
