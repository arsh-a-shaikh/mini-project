{
  const PF = window.PF = window.PF || {};
  PF.state = { site: 'all', comp: 'Random forest', tinyMetric: 'same', dayType: 'variable' };
  const OURS = 'Physics hybrid (ours)';
  const SITES = ['bhadla_rj', 'pavagada_ka', 'rewa_mp'];
  const SITE_LABEL = { bhadla_rj: 'Bhadla (RJ)', pavagada_ka: 'Pavagada (KA)', rewa_mp: 'Rewa (MP)', all: 'All three sites' };
  const SHORT = { 'PINN v1 (original design)': 'PINN v1 (original)', 'LightGBM-k + physics': 'LightGBM-k + phys.',
    'Physics hybrid (ours)': 'Hybrid (ours)', 'PINN network (v2)': 'Network (v2)', 'PINN network (v2), all plants': 'Network, all plants',
    'LightGBM-k + physics, all plants': 'LGBM-k + phys., all', 'LightGBM, all plants': 'LightGBM, all', 'Random forest, all plants': 'Rand. forest, all',
    'MLP (no physics)': 'MLP (no phys.)', 'Linear regression': 'Linear regr.', 'Smart persistence': 'Smart pers.', 'LSTM + physics': 'LSTM + phys.' };
  const MUTED = new Set(['Persistence', 'Smart persistence', 'CLIPER', 'Linear regression']);
  // colours by model; a baseline trained on all plants shares its per-plant colour (they are not drawn together)
  const MODEL_IDX = { 'Physics hybrid (ours)': 0, 'LightGBM-k + physics': 1, 'LightGBM-k + physics, all plants': 1, 'Random forest': 2,
    'Random forest, all plants': 2, 'LSTM': 3, 'MLP (no physics)': 4, 'TCN': 6, 'LightGBM': 7, 'LightGBM, all plants': 7 };
  const col = (i) => { const c = (window.dash && dash.colors) || []; return c.length ? c[i % c.length] : 'currentColor'; };
  PF.mcolor = (m) => MUTED.has(m) ? 'var(--cds-chart-muted)' : (m in MODEL_IDX ? col(MODEL_IDX[m]) : 'var(--cds-chart-muted)');
  PF.scolor = (s) => col({ bhadla_rj: 1, pavagada_ka: 2, rewa_mp: 3 }[s] || 0);
  PF.short = (m, narrow) => (narrow && SHORT[m]) || m;
  PF.siteLabel = SITE_LABEL; PF.SITES = SITES; PF.OURS = OURS; PF.col = col;
  // the theme's series colours as CSS variables, so the page's tints follow the look and the reader's theme
  // (a script may set style outside a drawing)
  const paint = () => { const c = (window.dash && dash.colors) || []; for (const el of document.querySelectorAll('.pf')) c.slice(0, 8).forEach((v, i) => el.style.setProperty('--pf-c' + i, v)); };
  paint();
  if (window.dash && dash.onData) dash.onData(paint);
  PF.f0 = d3.format(',.0f');
  PF.pct = (v) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + d3.format('.1f')(Math.abs(v)) + '%';
  PF.kw = (v) => v == null ? '—' : (v < 0 ? '−' : '') + PF.f0(Math.abs(v));
  PF.skw = (v) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + PF.f0(Math.abs(v));

  // status handling: true when the caller should stop drawing
  PF.wait = (el, st, keep) => {
    if (st.status === 'ok') { el.classList.remove('dash-skeleton'); return false; }
    if (st.status === 'loading') { el.classList.add('dash-skeleton'); if (!keep) el.replaceChildren(); return true; }
    el.classList.remove('dash-skeleton');
    if (st.status === 'error' || st.status === 'missing') {
      const p = document.createElement('div'); p.className = 'pf-err'; p.textContent = 'This part could not load its data.';
      el.replaceChildren(p);
    } else el.replaceChildren(document.createTextNode('—'));
    return true;
  };
  PF.txt = (el, st, fn) => { if (PF.wait(el, st, true)) { if (st.status === 'loading') el.textContent = '—'; return; } el.textContent = fn(st.data); };

  PF.tip = (el) => {
    const t = document.createElement('div'); t.className = 'pf-tip'; t.hidden = true; el.appendChild(t);
    return {
      show(x, y, title, rows) {
        t.replaceChildren();
        const h = document.createElement('div'); h.className = 'pf-tip-h'; h.textContent = title; t.appendChild(h);
        for (const [k, v, c] of rows) {
          const r = document.createElement('div'); const a = document.createElement('span');
          if (c) { const i = document.createElement('i'); i.className = 'pf-sw'; i.style.background = c; a.appendChild(i); }
          a.appendChild(document.createTextNode(k));
          const b = document.createElement('span'); b.textContent = v; r.append(a, b); t.appendChild(r);
        }
        t.hidden = false;
        const W = el.clientWidth, tw = t.offsetWidth, th = t.offsetHeight;
        let left = x + 14; if (left + tw > W) left = Math.max(0, x - tw - 14);
        let top = Math.max(0, y - th / 2);
        t.style.left = left + 'px'; t.style.top = top + 'px';
      },
      hide() { t.hidden = true; }
    };
  };

  PF.legend = (el, items) => {
    const d = document.createElement('div'); d.className = 'pf-legend';
    for (const it of items) {
      const s = document.createElement('span'); const i = document.createElement('i');
      if (it.dot) i.className = 'pf-dot';
      if (it.dash) { i.style.borderTop = '2px dashed ' + it.color; i.style.height = '0'; i.style.background = 'none'; }
      else i.style.background = it.color;
      s.append(i, document.createTextNode(it.name)); d.appendChild(s);
    }
    el.appendChild(d); return d;
  };

  // generic line chart with crosshair tooltip
  PF.lineChart = (el, o) => {
    el.replaceChildren();
    if (o.legend !== false) PF.legend(el, o.series.map((s) => ({ name: s.name, color: s.color, dash: s.dash })));
    const W = Math.max(280, el.clientWidth), H = o.H || 300, narrow = W < 520;
    const m = { t: 12, r: 16, b: 34, l: o.ml || 56 };
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.label);
    let x;
    if (o.x.type === 'point') x = d3.scalePoint().domain(o.x.domain).range([m.l, W - m.r]).padding(0.3);
    else if (o.x.type === 'log') x = d3.scaleLog().domain(o.x.domain).range([m.l, W - m.r]);
    else if (o.x.type === 'time') x = d3.scaleUtc().domain(o.x.domain).range([m.l, W - m.r]);
    else x = d3.scaleLinear().domain(o.x.domain).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain(o.y.domain).range([H - m.b, m.t]);
    if (o.y.nice !== false) y.nice();
    const [y0, y1] = y.domain();
    const cl = (v) => Math.max(y0, Math.min(y1, v));
    const yt = y.ticks(narrow ? 4 : 6);
    svg.append('g').selectAll('line').data(yt).join('line').attr('class', 'pf-gridline')
      .attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d));
    svg.append('g').selectAll('text').data(yt).join('text').attr('x', m.l - 6).attr('y', (d) => y(d))
      .attr('dy', '0.32em').attr('text-anchor', 'end').text(o.y.fmt);
    let xt = o.x.ticks || (o.x.type === 'point' ? o.x.domain : x.ticks(narrow ? 4 : 7));
    if (narrow && o.x.type === 'point') xt = xt.filter((d, i) => i % 2 === 0);
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', H - m.b).attr('y2', H - m.b).attr('stroke', 'var(--cds-chart-axis)');
    svg.append('g').selectAll('text').data(xt).join('text').attr('x', (d) => x(d)).attr('y', H - m.b + 17)
      .attr('text-anchor', 'middle').text(o.x.fmt || ((d) => d));
    for (const r of (o.yRefs || [])) {
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(r.y)).attr('y2', y(r.y)).attr('stroke', 'var(--cds-chart-reference)').attr('stroke-width', 1.5);
      if (r.text) svg.append('text').attr('x', W - m.r).attr('y', y(r.y) - 5).attr('text-anchor', 'end').text(r.text);
    }
    for (const mk of (o.marks || [])) {
      svg.append('line').attr('x1', x(mk.x)).attr('x2', x(mk.x)).attr('y1', m.t).attr('y2', H - m.b)
        .attr('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '3 3');
      svg.append('text').attr('x', x(mk.x) + 5).attr('y', m.t + 11).text(mk.text);
    }
    const line = d3.line().defined((d) => d.y != null && isFinite(d.y)).x((d) => x(d.x)).y((d) => y(cl(d.y)));
    for (const s of o.series) {
      svg.append('path').attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.width || 2)
        .attr('stroke-dasharray', s.dash || null).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('d', line(s.values));
      if (o.dots) svg.append('g').selectAll('circle').data(s.values.filter((d) => d.y != null)).join('circle')
        .attr('cx', (d) => x(d.x)).attr('cy', (d) => y(cl(d.y))).attr('r', 4).attr('fill', s.color)
        .attr('stroke', 'var(--color-panel)').attr('stroke-width', 2);
    }
    // crosshair
    const key = (v) => (v instanceof Date ? +v : String(v));
    const xsMap = new Map();
    for (const s of o.series) for (const v of s.values) xsMap.set(key(v.x), v.x);
    let xs = Array.from(xsMap.values());
    if (o.x.type === 'point') xs = o.x.domain.filter((d) => xsMap.has(key(d))); else xs.sort((a, b) => +a - +b);
    const look = o.series.map((s) => new Map(s.values.map((v) => [key(v.x), v.y])));
    const cross = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', 'var(--cds-chart-reference)').attr('visibility', 'hidden');
    const tip = PF.tip(el);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', Math.max(0, W - m.l - m.r)).attr('height', Math.max(0, H - m.t - m.b))
      .attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev);
        let best = xs[0], bd = Infinity;
        for (const v of xs) { const d = Math.abs(x(v) - px); if (d < bd) { bd = d; best = v; } }
        if (best == null) return;
        cross.attr('x1', x(best)).attr('x2', x(best)).attr('visibility', 'visible');
        const rows = o.series.map((s, i) => [s.name, (o.tipFmt || o.y.fmt)(look[i].get(key(best))), s.color])
          .filter((r) => r[1] != null && r[1] !== '—' || o.keepEmpty);
        const off = svg.node().getBoundingClientRect().top - el.getBoundingClientRect().top;
        tip.show(x(best), py + off, o.tipTitle ? o.tipTitle(best) : String(best), rows);
      })
      .on('pointerleave', () => { cross.attr('visibility', 'hidden'); tip.hide(); });
    return { x, y, svg, W, H, m };
  };

  // horizontal bars from zero (can be negative), value column on the right
  PF.hbars = (el, rows, o) => {
    el.replaceChildren();
    const W = Math.max(280, el.clientWidth), narrow = W < 560, rowH = 30;
    const m = { t: 6, r: 64, b: 26, l: o.ml || (narrow ? 118 : 200) };
    const H = m.t + m.b + rows.length * rowH;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.label);
    const lo = Math.min(0, d3.min(rows, (r) => r.value)), hi = Math.max(0, d3.max(rows, (r) => r.value));
    const x = d3.scaleLinear().domain([o.min != null ? Math.max(o.min, lo) : lo, hi]).nice().range([m.l, W - m.r]);
    const [x0, x1] = x.domain();
    const ticks = x.ticks(narrow ? 3 : 6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('class', 'pf-gridline')
      .attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('g').selectAll('text').data(ticks).join('text').attr('x', (d) => x(d)).attr('y', H - 8).attr('text-anchor', 'middle').text(o.tickFmt);
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).attr('stroke', 'var(--cds-chart-reference)').attr('stroke-width', 1.5);
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const yc = m.t + i * rowH + rowH / 2;
      const v = Math.max(x0, Math.min(x1, r.value));
      const a = Math.min(x(0), x(v)), w = Math.abs(x(v) - x(0));
      svg.append('text').attr('x', m.l - 8).attr('y', yc).attr('dy', '0.32em').attr('text-anchor', 'end')
        .attr('class', r.strong ? 'pf-strong' : null).text(PF.short(r.name, narrow));
      svg.append('rect').attr('x', a).attr('y', yc - 7).attr('width', Math.max(1, w)).attr('height', 14).attr('rx', 3).attr('fill', r.color);
      if (r.value < x0) svg.append('text').attr('x', x(x0) + 4).attr('y', yc - 9).text('off scale');
      svg.append('text').attr('x', W - m.r + 8).attr('y', yc).attr('dy', '0.32em').attr('class', r.strong ? 'pf-strong' : null).text(o.fmt(r.value));
      svg.append('rect').attr('x', 0).attr('y', yc - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [, py] = d3.pointer(ev); tip.show(Math.min(W - 180, x(v) + 4), py, r.name, r.tip); })
        .on('pointerleave', () => tip.hide());
    });
  };

  PF.redraw = (names) => { for (const n of names) dash.draw(n); };
  // A difference counts only when the bootstrap interval excludes zero AND the Holm-adjusted DM test agrees.
  PF.verdict = (r) => (r.p_holm == null || r.p_holm >= 0.05) ? 'tie' : r.ci_lo_kw > 0 ? 'better' : r.ci_hi_kw < 0 ? 'worse' : 'tie';
}
