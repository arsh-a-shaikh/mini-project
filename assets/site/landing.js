// Website landing page and sign-in layout (GitHub Pages build only).
// Figures on the landing page are read from the same data files as the dashboard, never typed in.
(function () {
  const PF = window.PF, OURS = PF.OURS, D = (id) => dash.data(id);
  const root = document.documentElement;
  const one = d3.format('.1f');
  const cell = (rows, f, pred) => { const r = rows.find(pred); return r ? r[f] : null; };

  dash.draw('sa-skill', (el) => PF.txt(el, D('metrics'), (rows) => one(cell(rows, 'skill_sp_pct', (r) => r.site === 'all' && r.model === OURS)) + '%'));
  dash.draw('sa-impossible', (el) => PF.txt(el, D('metrics'), (rows) => PF.f0(cell(rows, 'viol_total', (r) => r.site === 'all' && r.model === OURS))));
  dash.draw('sa-lstm', (el) => PF.txt(el, D('metrics'), (rows) => PF.f0(cell(rows, 'viol_total', (r) => r.site === 'all' && r.model === 'LSTM'))));
  dash.draw('sa-newplant', (el) => PF.txt(el, D('new_plant'), (rows) => one(cell(rows, 'skill_new_pct', (r) => r.plant === 'All three')) + '%'));

  // one variable day: actual power and our forecast, drawn with the dashboard's own line chart
  dash.draw('sa-day', (el) => {
    const st = D('sample_days'); if (PF.wait(el, st)) return;
    const rows = st.data.filter((r) => r.site === 'bhadla_rj' && r.day_type === 'variable');
    const times = Array.from(new Set(rows.map((r) => r.time))).sort();
    const pick = (s) => times.map((t) => { const r = rows.find((d) => d.time === t && d.series === s); return { x: t, y: r ? r.kw / 1000 : null }; });
    const top = Math.max(40, ...rows.filter((r) => r.series === 'Actual' || r.series === OURS).map((r) => r.kw / 1000));
    PF.lineChart(el, {
      series: [{ name: 'Actual power', color: 'var(--color-fg)', values: pick('Actual'), width: 2.4 },
        { name: 'Our forecast, 15 minutes ahead', color: PF.col(0), values: pick(OURS), width: 2 }],
      H: 260, ml: 44, label: 'Actual power and our 15-minute forecast at Bhadla on 7 January 2026',
      x: { type: 'point', domain: times, ticks: times.filter((t) => /^(08|10|12|14|16|18):00$/.test(t)) },
      y: { domain: [0, top], fmt: (d) => d + ' MW' },
      tipTitle: (t) => t + ' IST', tipFmt: (v) => v == null ? '—' : one(v) + ' MW',
    });
  });

  // sign-in state: the landing page shows only while signed out; the sign-in screen is full width
  const app = document.getElementById('pf-app'), login = document.getElementById('login');
  let wasIn = null;
  const sync = () => {
    const signedIn = !!app && !app.hidden;
    root.classList.toggle('sa-in', signedIn);
    root.classList.toggle('sa-out', !signedIn);
    if (wasIn === true && !signedIn && login) login.scrollIntoView({ block: 'start', behavior: 'instant' });   // after signing out
    if (wasIn === false && signedIn) window.scrollTo({ top: 0, behavior: 'instant' });       // after signing in
    wasIn = signedIn;
  };
  sync();
  if (app) new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['hidden'] });

  // "Get started" goes to the sign-in form and puts the cursor in it
  const start = document.getElementById('sa-start');
  if (start && login) start.addEventListener('click', (e) => {
    e.preventDefault();
    login.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    const name = document.getElementById('pf-login-name');
    if (name) setTimeout(() => name.focus({ preventScroll: true }), 600);
  });

  // fade sections in as they scroll into view (skipped when motion is reduced)
  const items = document.querySelectorAll('.sa-reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    items.forEach((el) => io.observe(el));
  } else items.forEach((el) => el.classList.add('is-in'));
})();
