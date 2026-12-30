// Offline cache for the installed dashboard app (built by scripts/07_build_standalone_dashboard.py).
const CACHE = "solar-dash-160c4877dc8a";
const FILES = [
 "./",
 "assets/app.js",
 "assets/d3-LICENSE.txt",
 "assets/d3.min.js",
 "assets/dash-standalone.js",
 "assets/icons/apple-touch-icon.png",
 "assets/icons/icon-192.png",
 "assets/icons/icon-32.png",
 "assets/icons/icon-512.png",
 "assets/icons/icon-maskable-512.png",
 "assets/pf-accuracy.js",
 "assets/pf-draw.js",
 "assets/pf-energy.js",
 "assets/pf-login.js",
 "assets/pf-published.js",
 "assets/pf.css",
 "assets/pf.js",
 "assets/site/app-phone.webp",
 "assets/site/fonts/OFL.txt",
 "assets/site/landing.js",
 "assets/site/site.css",
 "assets/site/sync.js",
 "assets/standalone.css",
 "data/daily_energy.js",
 "data/kaggle_reported.js",
 "data/laws.js",
 "data/laws_monthly.js",
 "data/learning_curve.js",
 "data/metrics.js",
 "data/monthly.js",
 "data/new_plant.js",
 "data/plants.js",
 "data/published.js",
 "data/sample_days.js",
 "data/steps_bhadla_rj.js",
 "data/steps_pavagada_ka.js",
 "data/steps_rewa_mp.js",
 "data/tiny_test.js",
 "index.html",
 "manifest.webmanifest"
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('solar-dash-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// the page asks which version this offline copy holds, to tell people when a newer one has been published
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'solar-dash-version?' && e.source) e.source.postMessage({ type: 'solar-dash-version', version: CACHE, why: d.why });
});
// network first: online visitors always get the newest version (and the cache is refreshed with it);
// the saved copy answers only when the network fails, so the installed app still works offline.
// 'no-cache' checks every file with the site, so no file comes from the browser's short-term cache of an older version
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok && res.type === 'basic') c.put(req, res.clone());
    return res;
  }).catch(() => c.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? c.match('./') : Response.error())))));
});
