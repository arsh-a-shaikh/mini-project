// A local stand-in for the claude.ai Data viewer's `dash` API, so the dashboard's own scripts run unchanged.
(function () {
  const DATA = window.__DASH_DATA = window.__DASH_DATA || {};
  const DEFAULTS = {"site": "all", "period": "all", "day": "2026-04-03", "base_kw": 50, "aux_pct": 0.5, "load_mw": 0, "load_when": "all", "acc_metric": "rmse_kw", "acc_comp": "LightGBM-k + physics, all plants", "pub_base": "sp", "pub_inputs": "all", "pub_hz": "any"};
  const calcs = {}, draws = {}, onData = [], loading = new Set();
  let params = Object.assign({}, DEFAULTS), queued = false;
  try { const saved = JSON.parse(localStorage.getItem('pf-standalone-params') || 'null'); if (saved) params = Object.assign(params, saved); } catch (e) {}
  const save = () => { try { localStorage.setItem('pf-standalone-params', JSON.stringify(params)); } catch (e) {} };
  function load(id) {
    if (loading.has(id)) return;
    loading.add(id);
    const s = document.createElement('script');
    s.src = 'data/' + encodeURIComponent(id) + '.js';
    s.onload = () => { loading.delete(id); if (!DATA[id]) DATA[id] = { error: true }; schedule(); };
    s.onerror = () => { loading.delete(id); DATA[id] = { error: true }; schedule(); };
    document.head.appendChild(s);
  }
  function data(id) {
    const c = calcs[id];
    if (c) {
      const ins = c.inputs.map(data);
      const bad = ins.find((x) => x.status !== 'ok');
      if (bad) return { status: bad.status, data: null };
      try { return { status: 'ok', data: c.fn(...ins.map((x) => x.data)) }; }
      catch (e) { console.error('calc ' + id, e); return { status: 'error', data: null, message: String(e) }; }
    }
    const d = DATA[id];
    if (!d) { load(id); return { status: 'loading', data: [] }; }
    if (d.error) return { status: 'error', data: [], message: 'Could not load data/' + id + '.js' };
    const out = { status: 'ok', data: d.rows, meta: d.meta };
    out.data.columns = d.rows.length ? Object.keys(d.rows[0]) : [];
    return out;
  }
  function runDraw(name) {
    const fn = draws[name];
    if (!fn) return;
    for (const el of document.querySelectorAll('[data-draw="' + name + '"]')) {
      if (el.closest('[hidden]')) continue;
      try { fn(el); } catch (e) { console.error('drawing ' + name, e); }
    }
  }
  function runAll() {
    queued = false;
    for (const fn of onData) { try { fn(); } catch (e) { console.error(e); } }
    for (const name of Object.keys(draws)) runDraw(name);
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(runAll); } }
  window.dash = {
    colors: (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? {"light": ["#e8590c", "#1f6fd6", "#0e9e8a", "#b07f00", "#c8378f", "#4a9b2f", "#6b4fd8", "#0a91c2"], "dark": ["#f36f24", "#5a9bfc", "#00b49d", "#c49300", "#eb65a3", "#65b243", "#9b86fa", "#0081af"]}.dark : {"light": ["#e8590c", "#1f6fd6", "#0e9e8a", "#b07f00", "#c8378f", "#4a9b2f", "#6b4fd8", "#0a91c2"], "dark": ["#f36f24", "#5a9bfc", "#00b49d", "#c49300", "#eb65a3", "#65b243", "#9b86fa", "#0081af"]}.light),
    data, calc(id, o) { calcs[id] = o; }, loader() {}, refresh() {},
    draw(name, fn) { if (fn) { draws[name] = typeof fn === 'function' ? fn : (el) => fn.update ? fn.update(el, fn.mount ? fn.mount(el) : null) : null; schedule(); } else runDraw(name); },
    onData(fn) { onData.push(fn); try { fn(); } catch (e) { console.error(e); } },
    params() { return Object.assign({}, params); },
    setParams(o) { for (const k of Object.keys(o)) { if (o[k] === null || o[k] === undefined) delete params[k]; else params[k] = o[k]; } save(); schedule(); },
    resetParams() { params = Object.assign({}, DEFAULTS); save(); schedule(); },
    setLink(name) { try { history.replaceState(null, '', '#' + name); } catch (e) {} },
  };
  // the viewer draws a part when it is shown and when the width changes; only parts that hold drawings count,
  // so a tooltip or a sentence being shown or hidden does not redraw (and so remove) the chart it belongs to
  const holdsDrawing = (el) => el.matches('[data-draw]') || !!el.querySelector('[data-draw]');
  new MutationObserver((ms) => { if (ms.some((m) => m.oldValue !== m.target.getAttribute('hidden') && holdsDrawing(m.target))) schedule(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true, subtree: true });
  let w = window.innerWidth;
  window.addEventListener('resize', () => { if (window.innerWidth !== w) { w = window.innerWidth; schedule(); } });
  window.addEventListener('load', schedule);
})();
