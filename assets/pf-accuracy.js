{
  // Model accuracy tab: our network against any other model, on the accuracy measure the reader picks.
  const PF = window.PF, OURS = PF.OURS, SITES = PF.SITES;
  const D = (id) => dash.data(id);
  const DEF = { acc_metric: 'rmse_kw', acc_comp: 'LightGBM-k + physics, all plants' };
  const P = () => Object.assign({ site: 'all' }, DEF, dash.params());
  const f = (n) => d3.format(',.' + n + 'f');
  const sgn = (fmt) => (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v));
  // better: 'low' = smaller is more accurate, 'high' = larger is, 'zero' = closest to zero is
  const METRICS = {
    rmse_kw: { label: 'RMSE', unit: 'kW', better: 'low', dec: 0 },
    mae_kw: { label: 'Mean absolute error', unit: 'kW', better: 'low', dec: 0 },
    nrmse_pct: { label: 'RMSE as % of capacity', unit: '%', better: 'low', dec: 2 },
    skill_sp_pct: { label: 'Skill against smart persistence', unit: '%', better: 'high', dec: 1, signed: true },
    skill_cliper_pct: { label: 'Skill against CLIPER', unit: '%', better: 'high', dec: 1, signed: true },
    within10_pct: { label: 'Forecasts within ±10% of capacity (±4 MW)', unit: '%', better: 'high', dec: 1 },
    within5_pct: { label: 'Forecasts within ±5% of capacity (±2 MW)', unit: '%', better: 'high', dec: 1 },
    r2_change: { label: 'R² of the 15-minute change', unit: '', better: 'high', dec: 3 },
    r2_power: { label: 'R² of power', unit: '', better: 'high', dec: 4 },
    bias_kw: { label: 'Bias (mean error)', unit: 'kW', better: 'zero', dec: 0, signed: true },
    cdrop_f1: { label: 'Cloud-drop F1', unit: '', better: 'high', dec: 2 },
  };
  for (const m of Object.values(METRICS)) { m.num = (v) => f(m.dec)(Math.abs(v)); m.fmt = m.signed ? sgn(m.num) : (v) => f(m.dec)(v); }
  const diffUnit = (m) => (m.unit === 'kW' ? ' kW' : m.unit === '%' ? ' points' : '');
  const M = () => METRICS[P().acc_metric] || METRICS.rmse_kw;
  const key = () => (METRICS[P().acc_metric] ? P().acc_metric : 'rmse_kw');
  const score = (m, v) => (m.better === 'low' ? -v : m.better === 'zero' ? -Math.abs(v) : v);   // larger = more accurate
  const C_OURS = PF.mcolor(OURS), C_COMP = PF.col(1);
  const withUnit = (m, v) => (v == null ? '—' : m.fmt(v) + (m.unit === 'kW' ? ' kW' : m.unit));

  dash.calc('acc_pair', {
    inputs: ['metrics'],
    title: 'Our model against the chosen model',
    description: 'For the chosen plant and accuracy measure: our network’s value, the comparison model’s value, the difference (ours minus theirs) and which is more accurate. Significance comes from the RMSE test: the day-block bootstrap interval must exclude zero and the Holm-adjusted Diebold-Mariano p must be below 0.05.',
    fn: (metrics) => {
      const p = P(), k = key(), m = METRICS[k];
      const ours = metrics.find((r) => r.site === p.site && r.model === OURS);
      const comp = metrics.find((r) => r.site === p.site && r.model === p.acc_comp);
      if (!ours || !comp || ours[k] == null || comp[k] == null) return [];
      const so = score(m, ours[k]), sc = score(m, comp[k]);
      const sig = comp.p_holm != null && comp.p_holm < 0.05 && (comp.ci_lo_kw > 0 || comp.ci_hi_kw < 0);
      return [{ site: p.site, metric: k, comparator: p.acc_comp, ours_value: ours[k], comp_value: comp[k],
        diff: Math.round((ours[k] - comp[k]) * 10000) / 10000, better_by: Math.round(Math.abs(ours[k] - comp[k]) * 10000) / 10000,
        winner: so > sc ? 'ours' : so < sc ? 'comparator' : 'tie', rmse_p_holm: comp.p_holm, rmse_significant: sig ? 'yes' : 'no' }];
    }
  });

  dash.calc('acc_sites', {
    inputs: ['metrics'],
    title: 'Our model against the chosen model, by plant',
    description: 'The chosen accuracy measure for our network and the comparison model at each plant and for all three together.',
    fn: (metrics) => {
      const p = P(), k = key(), m = METRICS[k];
      return [...SITES, 'all'].map((s) => {
        const o = metrics.find((r) => r.site === s && r.model === OURS), c = metrics.find((r) => r.site === s && r.model === p.acc_comp);
        if (!o || !c) return null;
        const so = score(m, o[k]), sc = score(m, c[k]);
        return { site: s, site_label: PF.siteLabel[s], ours: o[k], comp: c[k], diff: Math.round((o[k] - c[k]) * 10000) / 10000,
          better: so > sc ? 'Our model' : so < sc ? p.acc_comp : 'Tie' };
      }).filter(Boolean);
    }
  });

  dash.calc('acc_months', {
    inputs: ['monthly'],
    title: 'Monthly RMSE: our model, the chosen model and smart persistence',
    description: 'Daytime RMSE in each test month; for all plants, the mean of the three plants’ monthly RMSEs. wins counts the months where our network has the lower RMSE.',
    fn: (monthly) => {
      const p = P(), sites = p.site === 'all' ? SITES : [p.site];
      const months = Array.from(new Set(monthly.map((r) => r.month))).sort();
      const val = (model, mo) => { const v = monthly.filter((r) => r.model === model && r.month === mo && sites.includes(r.site)); return v.length ? d3.mean(v, (r) => r.rmse_kw) : null; };
      return months.map((mo) => {
        const o = val(OURS, mo), c = val(p.acc_comp, mo);
        return { month: mo, ours_kw: o == null ? null : Math.round(o), comp_kw: c == null ? null : Math.round(c),
          sp_kw: val('Smart persistence', mo) == null ? null : Math.round(val('Smart persistence', mo)), ours_better: o != null && c != null && o < c ? 1 : 0 };
      });
    }
  });

  dash.calc('acc_month_wins', {
    inputs: ['acc_months'],
    title: 'Months where our model is more accurate',
    description: 'How many test months our network had the lower daytime RMSE than the comparison model.',
    fn: (rows) => [{ wins: rows.reduce((s, r) => s + r.ours_better, 0), months: rows.length }],
  });

  // ---------- headline: ours, theirs, the difference
  const pair = (fn) => (el) => PF.txt(el, D('acc_pair'), (rows) => (rows[0] ? fn(rows[0]) : '—'));
  dash.draw('a-ours', pair((r) => M().fmt(r.ours_value)));
  dash.draw('a-comp', pair((r) => M().fmt(r.comp_value)));
  dash.draw('a-diff', pair((r) => M().num(r.better_by)));
  dash.draw('a-unit', (el) => { el.textContent = diffUnit(M()).trim(); });
  dash.draw('a-vunit', (el) => { el.textContent = M().unit === 'kW' ? String.fromCharCode(160) + 'kW' : M().unit; });
  dash.draw('a-metric', (el) => { el.textContent = M().label; });
  dash.draw('a-comp-name', (el) => { el.textContent = P().acc_comp; });
  dash.draw('a-site', (el) => { el.textContent = PF.siteLabel[P().site]; });
  dash.draw('a-winner', pair((r) => (r.winner === 'ours' ? 'Our model is more accurate' : r.winner === 'tie' ? 'The two are level' : r.comparator + ' is more accurate')));
  dash.draw('a-better-word', (el) => { const m = M(); el.textContent = m.better === 'low' ? 'lower is better' : m.better === 'zero' ? 'closest to zero is better' : 'higher is better'; });
  dash.draw('a-sig', pair((r) => (r.rmse_significant === 'yes' ? 'significant' : 'not significant')));
  dash.draw('a-p', pair((r) => (r.rmse_p_holm == null ? '—' : r.rmse_p_holm < 0.001 ? '<0.001' : r.rmse_p_holm.toFixed(3))));
  dash.draw('a-wins', (el) => PF.txt(el, D('acc_month_wins'), (rows) => (rows[0] ? String(rows[0].wins) : '—')));
  dash.draw('a-months-n', (el) => PF.txt(el, D('acc_month_wins'), (rows) => (rows[0] ? String(rows[0].months) : '—')));

  // ---------- every model on the chosen measure: a ranked dot plot (click a model to compare with it)
  dash.draw('a-rank', (el) => {
    const st = D('metrics'); if (PF.wait(el, st)) return;
    const p = P(), k = key(), m = M();
    const rows = st.data.filter((r) => r.site === p.site && r[k] != null).sort((a, b) => score(m, b[k]) - score(m, a[k]));
    el.replaceChildren();
    PF.legend(el, [{ name: 'Our model', color: C_OURS, dot: true }, { name: 'Comparison model', color: C_COMP, dot: true }, { name: 'Other models', color: 'var(--cds-chart-muted)', dot: true }]);
    const W = Math.max(280, el.clientWidth), narrow = W < 560, rowH = 28;
    const mg = { t: 8, r: narrow ? 70 : 96, b: 28, l: narrow ? 128 : 230 };
    const H = mg.t + mg.b + rows.length * rowH;
    const vals = rows.map((r) => r[k]);
    let lo = d3.min(vals), hi = d3.max(vals);
    if (m.better === 'zero') { const e = d3.max(vals, Math.abs) || 1; lo = -e; hi = e; }
    const pad = (hi - lo) * 0.06 || 1;
    const x = d3.scaleLinear().domain([lo - pad, hi + pad]).nice().range([mg.l, W - mg.r]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Every model on ' + m.label + ', most accurate first');
    svg.append('g').selectAll('line').data(x.ticks(narrow ? 3 : 6)).join('line').attr('class', 'pf-gridline').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', mg.t).attr('y2', H - mg.b);
    svg.append('g').selectAll('text').data(x.ticks(narrow ? 3 : 6)).join('text').attr('x', (d) => x(d)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => m.fmt(d));
    if (x.domain()[0] < 0 && x.domain()[1] > 0) svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', mg.t).attr('y2', H - mg.b).attr('stroke', 'var(--cds-chart-axis)');
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const yc = mg.t + i * rowH + rowH / 2, isO = r.model === OURS, isC = r.model === p.acc_comp;
      const c = isO ? C_OURS : isC ? C_COMP : 'var(--cds-chart-muted)';
      svg.append('text').attr('x', mg.l - 8).attr('y', yc).attr('dy', '0.32em').attr('text-anchor', 'end').attr('class', isO || isC ? 'pf-strong' : null)
        .text((i + 1) + '. ' + PF.short(r.model, narrow));
      svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yc).attr('y2', yc).attr('stroke', 'var(--cds-chart-grid)');
      svg.append('circle').attr('cx', x(r[k])).attr('cy', yc).attr('r', isO || isC ? 6.5 : 5).attr('fill', c).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2);
      svg.append('text').attr('x', W - mg.r + 8).attr('y', yc).attr('dy', '0.32em').attr('class', isO || isC ? 'pf-strong' : null).text(withUnit(m, r[k]));
      svg.append('rect').attr('x', 0).attr('y', yc - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent').style('cursor', isO ? null : 'pointer')
        .on('pointermove', (ev) => { const [, py] = d3.pointer(ev); tip.show(Math.min(W - 220, x(r[k]) + 10), py, r.model,
          [[m.label, withUnit(m, r[k])], ['Rank', (i + 1) + ' of ' + rows.length], isO ? ['This is our model', ''] : ['Click to compare with ours', '']]); })
        .on('pointerleave', () => tip.hide())
        .on('click', () => { if (!isO) dash.setParams({ acc_comp: r.model }); });
    });
  });

  // ---------- month by month: ours, the comparison model and smart persistence
  dash.draw('a-months', (el) => {
    const st = D('acc_months'); if (PF.wait(el, st)) return;
    const rows = st.data, p = P();
    if (!rows || !rows.length) { el.replaceChildren(); return; }
    const mfmt = (s) => d3.utcFormat('%b')(d3.utcParse('%Y-%m')(s));
    const series = [
      { name: 'Our model', color: C_OURS, width: 3, values: rows.map((r) => ({ x: r.month, y: r.ours_kw })) },
      { name: p.acc_comp, color: C_COMP, values: rows.map((r) => ({ x: r.month, y: r.comp_kw })) },
      { name: 'Smart persistence', color: 'var(--cds-chart-muted)', dash: '4 4', values: rows.map((r) => ({ x: r.month, y: r.sp_kw })) }];
    const ys = rows.flatMap((r) => [r.ours_kw, r.comp_kw, r.sp_kw]).filter((v) => v != null);
    PF.lineChart(el, { series, dots: true, H: 300, label: 'Daytime RMSE by test month for our model and the comparison model',
      x: { type: 'point', domain: rows.map((r) => r.month), fmt: mfmt }, y: { domain: [0, d3.max(ys) * 1.05], fmt: (d) => PF.f0(d) },
      tipTitle: (v) => d3.utcFormat('%B %Y')(d3.utcParse('%Y-%m')(v)), tipFmt: (v) => (v == null ? '—' : PF.f0(v) + ' kW') });
  });

  // ---------- by plant
  dash.draw('a-sites', (tb) => {
    const st = D('acc_sites');
    if (st.status !== 'ok' || !st.data) { tb.replaceChildren(); return; }
    const m = M();
    tb.replaceChildren(...st.data.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.site);
      if (r.site === 'all') tr.className = 'pf-ours';
      for (const [t, c] of [[r.site_label, ''], [withUnit(m, r.ours), 'n'], [withUnit(m, r.comp), 'n'], [sgn(m.num)(r.diff) + diffUnit(m), 'n'], [r.better, '']]) {
        const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td);
      }
      return tr;
    }));
  });

  // ---------- controls: listen and set filters only; keep the fields in step with the filters
  const CTRL = [['#pf-ametric', 'acc_metric'], ['#pf-acomp', 'acc_comp']];
  const sync = () => { const p = P(); for (const [sel, k] of CTRL) for (const el of document.querySelectorAll('.pf ' + sel)) if (document.activeElement !== el) el.value = String(p[k]); };
  for (const [sel, k] of CTRL) for (const el of document.querySelectorAll('.pf ' + sel)) el.addEventListener('change', () => dash.setParams({ [k]: el.value }));
  sync();
  dash.onData(sync);
}
