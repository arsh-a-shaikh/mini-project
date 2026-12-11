{
  // Published models tab: our network's forecast skill next to skills reported in published papers.
  const PF = window.PF, OURS = PF.OURS;
  const D = (id) => dash.data(id);
  const DEF = { pub_base: 'sp', pub_inputs: 'all', pub_hz: 'any' };
  const P = () => Object.assign({ site: 'all' }, DEF, dash.params());
  const BASE = { sp: 'smart persistence', p: 'persistence' };
  const BASE_LABEL = { sp: 'smart persistence', p: 'plain persistence' };
  const GROUP_COLOR = () => ({ 'Our model': PF.mcolor(OURS), 'Sky camera': PF.col(1), 'Plant data only': PF.col(2) });
  const sgn = (fmt) => (v) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v)) + '%');
  const pct = sgn((v) => d3.format('.1f')(Math.round(v * 10 + 1e-6) / 10));   // one decimal, halves rounded up (21.45 -> 21.5)
  // a published skill with the decimals the paper printed: two where the second is not 0 (21.45), else one (24.0)
  const pctP = sgn((v) => d3.format(Math.round(v * 100) % 10 === 0 ? '.1f' : '.2f')(v));
  const rowPct = (r) => (r.is_ours ? pct : pctP)(r.skill_pct);
  const author = (s) => { const y = (s.split('(')[1] || '').slice(0, 4); return s.split(' et al.')[0].split(' (')[0] + (y ? ' ' + y : ''); };
  const SHORT = { 'Temporal Fusion Transformer': 'TFT', 'Quantile random forest': 'Quantile RF', 'Single-step approach': 'Single-step' };
  const shortModel = (m) => SHORT[m] || m.split(/[:(]/)[0].trim();
  const hz = (r) => (r.horizon_min == null ? '10–110 min avg.' : r.horizon_label);

  dash.calc('pub_sel', {
    inputs: ['published', 'metrics'],
    title: 'Published results shown, with our model',
    description: 'Published results that match the chosen baseline, model inputs and horizon, plus our network at the chosen plant, most skilful first. Our skill against smart persistence is skill_sp_pct from metrics; against plain persistence it is 1 minus our RMSE over the persistence RMSE on the same test days.',
    fn: (pub, metrics) => {
      const p = P(), base = BASE[p.pub_base] || BASE.sp;
      const keep = (r) => r.baseline === base
        && (p.pub_inputs === 'all' || (p.pub_inputs === 'camera' ? r.group === 'Sky camera' : r.group === 'Plant data only'))
        && (p.pub_hz === 'any' || (r.horizon_min != null && r.horizon_min >= 10 && r.horizon_min <= 20));
      const rows = pub.filter(keep).map((r) => Object.assign({}, r, { is_ours: 0 }));
      const o = metrics.find((r) => r.site === p.site && r.model === OURS);
      const pers = metrics.find((r) => r.site === p.site && r.model === 'Persistence');
      if (o) {
        const skill = base === BASE.sp ? o.skill_sp_pct : (pers ? Math.round(1000 * (1 - o.rmse_kw / pers.rmse_kw)) / 10 : null);
        rows.push({ id: 'ours', study: 'This project', title: 'Physics hybrid on IndiaPV-15', url: '', site: PF.siteLabel[p.site] + ', India (simulated 40 MW plants)',
          target: 'Plant AC power, 40 MW', test: o.test_days + ' site-days, Jan-Nov 2026, monthly folds', model: OURS, group: 'Our model',
          inputs: 'Past plant power and clear-sky index, sun position, time, satellite diffuse share, and 16 satellite pixels up to 30 km away (15 minutes old); a neural network and a LightGBM tree model averaged inside the physics layers', horizon_min: 15, horizon_label: '15 min',
          baseline: base, skill_pct: skill, rmse: PF.f0(o.rmse_kw) + ' kW', where: 'This dashboard, Forecast results tab', note: '', is_ours: 1 });
      }
      rows.sort((a, b) => b.skill_pct - a.skill_pct || b.is_ours - a.is_ours);
      rows.forEach((r, i) => { r.rank = i + 1; });
      return rows;
    }
  });

  dash.calc('pub_summary', {
    inputs: ['pub_sel'],
    title: 'Our skill against the published results shown',
    description: 'Our skill, and the number, median and range of the published skills shown. rank is our place among all rows (1 = most skilful); ahead_of counts published results with a lower skill than ours.',
    fn: (rows) => {
      const o = rows.find((r) => r.is_ours), pub = rows.filter((r) => !r.is_ours);
      const s = pub.map((r) => r.skill_pct);
      return [{ ours_skill: o ? o.skill_pct : null, n: pub.length, papers: new Set(pub.map((r) => r.study)).size,
        median: s.length ? Math.round(100 * d3.median(s)) / 100 : null, lo: s.length ? d3.min(s) : null, hi: s.length ? d3.max(s) : null,
        rank: o ? o.rank : null, total: rows.length, ahead_of: o ? pub.filter((r) => r.skill_pct < o.skill_pct).length : null }];
    }
  });

  dash.calc('pub_groups', {
    inputs: ['published'],
    title: 'Published skill by model inputs',
    description: 'For the chosen baseline and horizon: how many published results use sky cameras or plant data only, and their lowest, median and highest skill.',
    fn: (pub) => {
      const p = P(), base = BASE[p.pub_base] || BASE.sp;
      const inHz = (r) => p.pub_hz === 'any' || (r.horizon_min != null && r.horizon_min >= 10 && r.horizon_min <= 20);
      return ['Plant data only', 'Sky camera'].map((g) => {
        const s = pub.filter((r) => r.baseline === base && r.group === g && inHz(r)).map((r) => r.skill_pct);
        return { group: g, n: s.length, lo: s.length ? d3.min(s) : null, median: s.length ? Math.round(100 * d3.median(s)) / 100 : null, hi: s.length ? d3.max(s) : null };
      });
    }
  });

  // ---------- headline figures
  const sum = (fn) => (el) => PF.txt(el, D('pub_summary'), (rows) => (rows[0] ? fn(rows[0]) : '—'));
  dash.draw('p-ours', sum((r) => pct(r.ours_skill)));
  dash.draw('p-median', sum((r) => (r.n ? pct(r.median) : '—')));
  dash.draw('p-n', sum((r) => (!r.n ? 'No published result matches' : r.n === 1 ? '1 result' : r.n + ' results')));
  dash.draw('p-papers', sum((r) => (!r.n ? '' : r.papers === 1 ? ' from 1 paper' : ' from ' + r.papers + ' papers')));
  dash.draw('p-range-l', sum((r) => (r.n > 1 ? '; range ' : '')));
  dash.draw('p-range', sum((r) => (r.n > 1 ? pct(r.lo) + ' to ' + pct(r.hi) : '')));
  dash.draw('p-rank', sum((r) => (r.rank == null ? '—' : r.rank + ' of ' + r.total)));
  dash.draw('p-ahead', sum((r) => String(r.ahead_of)));
  dash.draw('p-base', (el) => { el.textContent = BASE_LABEL[P().pub_base] || BASE_LABEL.sp; });
  dash.draw('p-site', (el) => { el.textContent = PF.siteLabel[P().site]; });

  // one sentence that places our skill against each group, for the chosen baseline
  dash.draw('p-take', (el) => {
    const st = D('pub_groups'), so = D('pub_summary');
    if (PF.wait(el, st, true) || PF.wait(el, so, true)) return;
    const ours = so.data[0] && so.data[0].ours_skill, g = Object.fromEntries(st.data.map((r) => [r.group, r]));
    const base = BASE_LABEL[P().pub_base] || BASE_LABEL.sp, pl = g['Plant data only'], cam = g['Sky camera'];
    const where = (r) => (ours < r.lo ? 'below all of them' : ours > r.hi ? 'above all of them' : ours >= r.median ? 'above their median' : 'below their median');
    const parts = [];
    if (pl && pl.n) parts.push(pl.n === 1 ? 'the one published model that uses only plant data scores ' + pct(pl.lo)
      : 'the ' + pl.n + ' published models that use only plant data score ' + pct(pl.lo) + ' to ' + pct(pl.hi) + ' (median ' + pct(pl.median) + '), so ours is ' + where(pl));
    if (!pl || !pl.n) parts.push('no published model that uses only plant data matches this horizon');
    if (cam && cam.n) parts.push('the ' + cam.n + ' sky-camera results score ' + pct(cam.lo) + ' to ' + pct(cam.hi) + ', so ours is ' + where(cam));
    el.textContent = 'Against ' + base + ', our model scores ' + pct(ours) + (parts.length ? '; ' + parts.join('; ') + '.' : '.')
      + (cam && cam.n && ours < cam.lo ? ' Sky cameras see clouds minutes before they reach the panels; our model sees satellite pixels that are 15 minutes old.' : '');
  });

  // ---------- ranked dot plot of skill
  dash.draw('p-chart', (el) => {
    const st = D('pub_sel'); if (PF.wait(el, st)) return;
    const rows = st.data, p = P(), GC = GROUP_COLOR();
    el.replaceChildren();
    if (rows.length < 2) {
      const m = document.createElement('p'); m.className = 'pf-note';
      m.textContent = 'No published result matches these filters. Choose Any horizon or All published models.';
      el.appendChild(m); return;
    }
    PF.legend(el, Object.entries(GC).map(([name, color]) => ({ name, color, dot: true })));
    const W = Math.max(280, el.clientWidth), narrow = W < 600, rowH = 26;
    const mg = { t: 8, r: narrow ? 62 : 74, b: 30, l: narrow ? 150 : 300 };
    const H = mg.t + mg.b + rows.length * rowH;
    const vals = rows.map((r) => r.skill_pct);
    const lo = Math.min(0, d3.min(vals)), hi = Math.max(0, d3.max(vals)), pad = (hi - lo) * 0.05 || 1;
    const x = d3.scaleLinear().domain([lo - pad, hi + pad]).nice().range([mg.l, W - mg.r]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'Forecast skill against ' + BASE_LABEL[p.pub_base] + ' for our model and ' + (rows.length - 1) + ' published results, most skilful first');
    const ticks = x.ticks(narrow ? 3 : 7), tickFmt = sgn(d3.format('.0f'));
    svg.append('g').selectAll('line').data(ticks).join('line').attr('class', 'pf-gridline').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', mg.t).attr('y2', H - mg.b);
    svg.append('g').selectAll('text').data(ticks).join('text').attr('x', (d) => x(d)).attr('y', H - 10).attr('text-anchor', 'middle').text((d) => tickFmt(d));
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', mg.t).attr('y2', H - mg.b).attr('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '3 3');
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const yc = mg.t + i * rowH + rowH / 2, isO = !!r.is_ours, c = GC[r.group] || 'var(--cds-chart-muted)';
      const label = isO ? 'Physics hybrid (ours) · 15 min' : narrow ? shortModel(r.model) + ', ' + author(r.study).split(' ')[0]
        : shortModel(r.model) + ' · ' + author(r.study) + ' · ' + hz(r);
      svg.append('text').attr('x', mg.l - 8).attr('y', yc).attr('dy', '0.32em').attr('text-anchor', 'end').attr('class', isO ? 'pf-strong' : null).text(label);
      svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yc).attr('y2', yc).attr('stroke', 'var(--cds-chart-grid)');
      svg.append('line').attr('x1', x(0)).attr('x2', x(r.skill_pct)).attr('y1', yc).attr('y2', yc).attr('stroke', c).attr('stroke-width', 2).attr('opacity', 0.5);
      svg.append('circle').attr('cx', x(r.skill_pct)).attr('cy', yc).attr('r', isO ? 7 : 5).attr('fill', c).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2);
      svg.append('text').attr('x', W - mg.r + 8).attr('y', yc).attr('dy', '0.32em').attr('class', isO ? 'pf-strong' : null).text(rowPct(r));
      svg.append('rect').attr('x', 0).attr('y', yc - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
        .on('pointermove', (ev) => {
          const [, py] = d3.pointer(ev);
          tip.show(Math.min(W - 260, x(r.skill_pct) + 10), py, r.model, [[r.study, ''], ['Site', r.site], ['Forecasts', r.target],
            ['Inputs', r.inputs], ['Horizon', r.horizon_label], ['Test data', r.test], ['Skill', rowPct(r)], ...(r.rmse ? [['RMSE', r.rmse]] : []),
            ['Source', r.where]]);
        })
        .on('pointerleave', () => tip.hide());
    });
  });

  // ---------- the table
  dash.draw('p-rows', (tb) => {
    const st = D('pub_sel');
    if (st.status !== 'ok' || !st.data) { tb.replaceChildren(); return; }
    tb.replaceChildren(...st.data.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.id);
      if (r.is_ours) tr.className = 'pf-ours';
      const study = document.createElement('td');
      if (r.url) { const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.study; a.title = r.title; study.appendChild(a); }
      else study.textContent = r.study;
      tr.appendChild(study);
      for (const [t, c] of [[r.model, ''], [r.site, ''], [r.target, ''], [r.inputs, ''], [r.horizon_label, 'n'], [rowPct(r), 'n'],
        [r.rmse || '—', ''], [r.test, ''], [r.where + (r.note ? '. ' + r.note : ''), '']]) {
        const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td);
      }
      return tr;
    }));
  });

  // ---------- controls: listen and set filters only; keep the fields in step with the filters
  const CTRL = [['#pf-pbase', 'pub_base'], ['#pf-pinputs', 'pub_inputs'], ['#pf-phz', 'pub_hz']];
  const sync = () => { const p = P(); for (const [sel, k] of CTRL) for (const el of document.querySelectorAll('.pf ' + sel)) if (document.activeElement !== el) el.value = String(p[k]); };
  for (const [sel, k] of CTRL) for (const el of document.querySelectorAll('.pf ' + sel)) el.addEventListener('change', () => dash.setParams({ [k]: el.value }));
  sync();
  dash.onData(sync);
}
