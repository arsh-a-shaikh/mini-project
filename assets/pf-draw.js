{
  const PF = window.PF, OURS = PF.OURS, SITES = PF.SITES;
  PF.state.site = (dash.params().site) || 'all';   // the site filter is shared with the Plant energy tab
  const D = (id) => dash.data(id);
  const W_ = (el) => Math.max(280, el.clientWidth);

  dash.calc('pooled_best', {
    inputs: ['metrics'],
    title: 'Most accurate model, all sites',
    description: 'Lowest daytime RMSE pooled over the three sites, how far our network is behind it, and whether that gap is significant (bootstrap interval excludes zero and Holm-adjusted p below 0.05).',
    fn: (metrics) => {
      const all = metrics.filter((r) => r.site === 'all').sort((a, b) => a.rmse_kw - b.rmse_kw);
      const b = all[0];
      if (!b) return [];
      const ours = b.model === OURS;
      // significant only when the bootstrap interval excludes zero AND the Holm-adjusted DM test agrees (as on the Significance tab)
      return [{ model: b.model, group: b.group, rmse_kw: b.rmse_kw, skill_sp_pct: b.skill_sp_pct, gap_kw: ours ? 0 : Math.round(-b.diff_vs_ours_kw),
        ci_lo_kw: b.ci_lo_kw, ci_hi_kw: b.ci_hi_kw, p_holm: b.p_holm,
        significant: ours ? 'n/a' : (((b.ci_hi_kw < 0 || b.ci_lo_kw > 0) && b.p_holm != null && b.p_holm < 0.05) ? 'yes' : 'no') }];
    }
  });

  // ---------- headline figures
  const cell = (rows, site, model, f) => { const r = rows.find((d) => d.site === site && d.model === model); return r ? r[f] : null; };
  dash.draw('k-skill', (el) => PF.txt(el, D('metrics'), (rows) => PF.pct(cell(rows, 'all', OURS, 'skill_sp_pct'))));
  dash.draw('k-rmse', (el) => PF.txt(el, D('metrics'), (rows) => PF.kw(cell(rows, 'all', OURS, 'rmse_kw'))));
  dash.draw('k-days', (el) => PF.txt(el, D('metrics'), (rows) => PF.f0(cell(rows, 'all', OURS, 'test_days'))));
  dash.draw('k-viol', (el) => PF.txt(el, D('metrics'), (rows) => PF.f0(cell(rows, 'all', OURS, 'viol_total'))));
  dash.draw('k-viol-mlp', (el) => PF.txt(el, D('metrics'), (rows) => PF.f0(cell(rows, 'all', 'MLP (no physics)', 'viol_total'))));
  dash.draw('k-skill-best', (el) => PF.txt(el, D('pooled_best'), (rows) => rows[0] ? PF.pct(rows[0].skill_sp_pct) : '—'));
  dash.draw('k-best', (el) => PF.txt(el, D('pooled_best'), (rows) => rows[0] ? rows[0].model : '—'));
  dash.draw('k-best-rmse', (el) => PF.txt(el, D('pooled_best'), (rows) => rows[0] ? PF.kw(rows[0].rmse_kw) : '—'));
  dash.draw('k-gap', (el) => PF.txt(el, D('pooled_best'), (rows) => rows[0] ? PF.f0(rows[0].gap_kw) : '—'));
  dash.draw('k-p', (el) => PF.txt(el, D('pooled_best'), (rows) => rows[0] && rows[0].p_holm != null ? (rows[0].p_holm < 0.001 ? '<0.001' : rows[0].p_holm.toFixed(3)) : '—'));
  dash.draw('tk-pick', () => {
    const st = D('pooled_best');
    const ids = { ours: 'tk-ours', no: 'tk-tie', yes: 'tk-sig' };
    let show = null;
    if (st.status === 'ok' && st.data[0]) show = st.data[0].group === 'ours' ? 'ours' : st.data[0].significant;
    for (const [k, id] of Object.entries(ids)) for (const n of document.querySelectorAll('#' + id)) n.hidden = k !== show;
  });

  // ---------- results: skill bars + table + laws
  dash.draw('skill-chart', (el) => {
    const st = D('metrics'); if (PF.wait(el, st)) return;
    const rows = st.data.filter((r) => r.site === PF.state.site).sort((a, b) => b.skill_sp_pct - a.skill_sp_pct);
    PF.hbars(el, rows.map((r) => ({
      name: r.model, value: r.skill_sp_pct, strong: r.group === 'ours',
      color: r.group === 'ours' ? PF.mcolor(r.model) : 'var(--cds-chart-muted)',
      tip: [['Skill vs smart persistence', PF.pct(r.skill_sp_pct)], ['Skill vs CLIPER', PF.pct(r.skill_cliper_pct)],
        ['RMSE', PF.kw(r.rmse_kw) + ' kW'], ['Physics violations', PF.f0(r.viol_total)]]
    })), { label: 'Skill against smart persistence by model for ' + PF.siteLabel[PF.state.site], fmt: PF.pct, tickFmt: (d) => d + '%', min: -40 });
  });

  dash.draw('metrics-body', (tb) => {
    const st = D('metrics');
    if (st.status !== 'ok') { tb.replaceChildren(); return; }
    const rows = st.data.filter((r) => r.site === PF.state.site).sort((a, b) => a.rmse_kw - b.rmse_kw);
    tb.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.site) + ',' + encodeURIComponent(r.model);
      if (r.group === 'ours') tr.className = 'pf-ours';
      const cells = [[r.model, ''], [PF.kw(r.rmse_kw), 'n'], [PF.kw(r.mae_kw), 'n'], [PF.pct(r.skill_sp_pct), 'n'],
        [PF.pct(r.skill_cliper_pct), 'n'], [PF.f0(r.viol_total), 'n'], [PF.kw(r.rmse_guarded_kw), 'n'],
        [r.drop_f1 == null ? '—' : r.drop_f1.toFixed(2), 'n'], [r.cdrop_f1 == null ? '—' : r.cdrop_f1.toFixed(2), 'n'],
        [r.r2_power == null ? '—' : r.r2_power.toFixed(4), 'n'], [r.r2_change == null ? '—' : r.r2_change.toFixed(3), 'n'], [r.physics, '']];
      for (const [t, c] of cells) { const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td); }
      return tr;
    }));
  });

  dash.draw('laws', (el) => {
    const st = D('laws'); if (PF.wait(el, st)) return;
    const sites = PF.state.site === 'all' ? SITES : [PF.state.site];
    const items = [['ceiling_active_pct', 'Clear-sky ceiling (k ≤ 1.2) binds', 'daytime steps'],
      ['capacity_active_pct', 'Capacity limit (≤ 40 MW) binds', 'daytime steps'],
      ['clipped_targets_pct', 'Actual power at inverter clipping', 'daytime steps'],
      ['night_mask_pct', 'Night mask forces zero', 'all test steps'],
      ['energy_share_physics_pct', 'Forecast energy from the physics baseline', 'daytime energy']];
    el.replaceChildren();
    for (const [f, name, unit] of items) {
      const g = document.createElement('div'); g.className = 'pf-lawgrp';
      const h = document.createElement('h3'); h.textContent = name + ' (% of ' + unit + ')'; g.appendChild(h);
      const box = document.createElement('div'); box.className = 'pf-rows';
      for (const s of sites) {
        const r = st.data.find((d) => d.site === s); if (!r) continue;
        const row = document.createElement('div'); row.className = 'pf-row';
        const a = document.createElement('span'); a.textContent = PF.siteLabel[s];
        const tr = document.createElement('div'); tr.className = 'pf-track';
        const fl = document.createElement('div'); fl.className = 'pf-fill';
        fl.style.width = Math.min(100, Math.max(0, r[f])) + '%'; fl.style.background = PF.mcolor(OURS);
        tr.appendChild(fl);
        const v = document.createElement('span'); v.className = 'n'; v.textContent = d3.format('.1f')(r[f]) + '%';
        row.append(a, tr, v); box.appendChild(row);
      }
      g.appendChild(box); el.appendChild(g);
    }
  });

  // ---------- significance
  dash.draw('ci-chart', (el) => {
    const st = D('metrics'); if (PF.wait(el, st)) return;
    const rows = st.data.filter((r) => r.site === PF.state.site && r.model !== OURS && r.ci_lo_kw != null)
      .sort((a, b) => a.diff_vs_ours_kw - b.diff_vs_ours_kw);
    el.replaceChildren();
    const cBetter = PF.mcolor(OURS), cWorse = 'var(--cds-chart-status-critical)', cTie = 'var(--cds-chart-muted)';
    PF.legend(el, [{ name: 'Ours significantly better', color: cBetter, dot: true }, { name: 'Not significant (tie)', color: cTie, dot: true },
      { name: 'Ours significantly worse', color: cWorse, dot: true }]);
    const W = W_(el), narrow = W < 560, rowH = 30;
    const m = { t: 6, r: 70, b: 26, l: narrow ? 118 : 200 };
    const H = m.t + m.b + rows.length * rowH;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'RMSE difference of each model minus ours with 95% day-block bootstrap intervals');
    const lo = d3.min(rows, (r) => r.ci_lo_kw), hi = d3.max(rows, (r) => r.ci_hi_kw);
    const x = d3.scaleLinear().domain([Math.min(0, lo), Math.max(0, hi)]).nice().range([m.l, W - m.r]);
    const ticks = x.ticks(narrow ? 3 : 6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('class', 'pf-gridline').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('g').selectAll('text').data(ticks).join('text').attr('x', (d) => x(d)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => PF.skw(d));
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).attr('stroke', 'var(--cds-chart-reference)').attr('stroke-width', 1.5);
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const yc = m.t + i * rowH + rowH / 2;
      const v = PF.verdict(r); const c = v === 'better' ? cBetter : v === 'worse' ? cWorse : cTie;
      svg.append('text').attr('x', m.l - 8).attr('y', yc).attr('dy', '0.32em').attr('text-anchor', 'end').text(PF.short(r.model, narrow));
      svg.append('line').attr('x1', x(r.ci_lo_kw)).attr('x2', x(r.ci_hi_kw)).attr('y1', yc).attr('y2', yc).attr('stroke', c).attr('stroke-width', 2).attr('stroke-linecap', 'round');
      svg.append('circle').attr('cx', x(r.diff_vs_ours_kw)).attr('cy', yc).attr('r', 5).attr('fill', c).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2);
      svg.append('text').attr('x', W - m.r + 8).attr('y', yc).attr('dy', '0.32em').text(PF.skw(r.diff_vs_ours_kw));
      svg.append('rect').attr('x', 0).attr('y', yc - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [, py] = d3.pointer(ev); tip.show(Math.min(W - 200, x(r.ci_hi_kw) + 6), py + 30, r.model + ' minus ours',
          [['RMSE difference', PF.skw(r.diff_vs_ours_kw) + ' kW'], ['95% interval', PF.skw(r.ci_lo_kw) + ' to ' + PF.skw(r.ci_hi_kw) + ' kW'],
            ['Holm-adjusted p (DM test)', r.p_holm == null ? '—' : (r.p_holm < 0.001 ? '< 0.001' : r.p_holm.toFixed(3))]]); })
        .on('pointerleave', () => tip.hide());
    });
  });

  dash.draw('sig-body', (tb) => {
    const st = D('metrics');
    if (st.status !== 'ok') { tb.replaceChildren(); return; }
    const rows = st.data.filter((r) => r.site === PF.state.site && r.model !== OURS).sort((a, b) => a.diff_vs_ours_kw - b.diff_vs_ours_kw);
    tb.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.site) + ',' + encodeURIComponent(r.model);
      const verdict = { better: 'Ours better', worse: 'Ours worse', tie: 'Tie' }[PF.verdict(r)];
      const cells = [[r.model, ''], [PF.skw(r.diff_vs_ours_kw), 'n'], [PF.skw(r.ci_lo_kw), 'n'], [PF.skw(r.ci_hi_kw), 'n'],
        [r.p_holm == null ? '—' : (r.p_holm < 0.001 ? '<0.001' : r.p_holm.toFixed(3)), 'n'], [verdict, '']];
      for (const [t, c] of cells) { const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td); }
      return tr;
    }));
  });

  dash.draw('tiny-chart', (el) => {
    const st = D('tiny_test'); if (PF.wait(el, st)) return;
    const f = PF.state.tinyMetric === 'same' ? 'pct_same_winner' : 'pct_ci_excludes_zero';
    const sel = PF.state.site;
    const series = SITES.map((s) => ({
      name: PF.siteLabel[s], color: sel === 'all' || sel === s ? PF.scolor(s) : 'var(--cds-chart-muted)', width: sel === s ? 3 : 2,
      values: st.data.filter((r) => r.site === s && r.comparator === PF.state.comp).map((r) => ({ x: r.window_days, y: r[f] }))
    }));
    PF.lineChart(el, { series, dots: true, H: 300, label: 'Share of test windows by window length',
      x: { type: 'log', domain: [3, 180], ticks: [3, 5, 9, 15, 30, 60, 90, 180], fmt: (d) => d + 'd' },
      y: { domain: [0, 100], fmt: (d) => d + '%', nice: false },
      marks: [{ x: 9, text: 'Kaggle test: 9 days' }],
      tipTitle: (v) => v + '-day test windows', tipFmt: (v) => v == null ? '—' : d3.format('.0f')(v) + '%' });
  });

  // ---------- data efficiency
  // the learning curves were run for our network alone (version 2), so it is drawn in our colour here
  const NET = 'PINN network (v2)';
  const LC_MODELS = ['Smart persistence', 'CLIPER', 'Random forest', 'LightGBM-k + physics', 'MLP (no physics)', NET];
  dash.draw('lc-chart', (el) => {
    const st = D('learning_curve'); if (PF.wait(el, st)) return;
    const sites = PF.state.site === 'all' ? SITES : [PF.state.site];
    const days = Array.from(new Set(st.data.map((r) => r.train_days))).sort((a, b) => a - b);
    const series = LC_MODELS.map((m) => ({
      name: m === NET ? 'Our network (v2)' : m, color: m === NET ? PF.mcolor(OURS) : PF.mcolor(m), dash: m === 'CLIPER' ? '5 4' : null, width: m === NET ? 3 : 2,
      values: days.map((dd) => { const v = st.data.filter((r) => r.model === m && r.train_days === dd && sites.includes(r.site));
        return { x: dd, y: v.length ? d3.mean(v, (r) => r.skill_sp_pct) : null }; })
    }));
    PF.lineChart(el, { series, dots: true, H: 320, label: 'Skill against smart persistence by number of training days',
      x: { type: 'log', domain: [18, 400], ticks: days, fmt: (d) => d + 'd' },
      y: { domain: [-60, 15], fmt: (d) => d + '%', nice: false },
      yRefs: [{ y: 0, text: 'smart persistence' }], marks: [{ x: 20, text: 'Kaggle train: 20 days' }],
      tipTitle: (v) => v + ' training days', tipFmt: (v) => v == null ? '—' : PF.pct(v) });
  });

  const MONTH_MODELS = ['Smart persistence', 'Random forest', 'LightGBM-k + physics, all plants', 'LSTM', OURS];
  dash.draw('month-chart', (el) => {
    const st = D('monthly'); if (PF.wait(el, st)) return;
    const sites = PF.state.site === 'all' ? SITES : [PF.state.site];
    const months = Array.from(new Set(st.data.map((r) => r.month))).sort();
    const mfmt = (s) => d3.utcFormat('%b')(d3.utcParse('%Y-%m')(s));
    const series = MONTH_MODELS.map((m) => ({ name: m, color: PF.mcolor(m), width: m === OURS ? 3 : 2,
      values: months.map((mo) => { const v = st.data.filter((r) => r.model === m && r.month === mo && sites.includes(r.site));
        return { x: mo, y: v.length ? d3.mean(v, (r) => r.rmse_kw) : null }; }) }));
    const ys = series.flatMap((s) => s.values.map((v) => v.y)).filter((v) => v != null);
    PF.lineChart(el, { series, dots: true, H: 300, label: 'Daytime RMSE by test month, 2026',
      x: { type: 'point', domain: months, fmt: mfmt }, y: { domain: [0, d3.max(ys) * 1.05], fmt: (d) => PF.f0(d) },
      tipTitle: (v) => d3.utcFormat('%B %Y')(d3.utcParse('%Y-%m')(v)), tipFmt: (v) => v == null ? '—' : PF.kw(v) + ' kW' });
  });

  const SAMPLE = ['Actual', 'Clear-sky ceiling', 'Smart persistence', 'Random forest', 'LightGBM-k + physics', OURS];
  dash.draw('sample-chart', (el) => {
    const st = D('sample_days'); if (PF.wait(el, st)) return;
    const site = PF.state.site === 'all' ? 'bhadla_rj' : PF.state.site;
    const rows = st.data.filter((r) => r.site === site && r.day_type === PF.state.dayType);
    el.replaceChildren();
    if (!rows.length) { const p = document.createElement('div'); p.className = 'pf-err'; p.textContent = 'No day of this type at this site.'; el.appendChild(p); return; }
    const times = Array.from(new Set(rows.map((r) => r.time))).sort();
    const tmin = (t) => { const [h, mm] = t.split(':').map(Number); return h + mm / 60; };
    const series = SAMPLE.map((s) => ({ name: s, color: s === 'Actual' ? 'var(--color-fg)' : s === 'Clear-sky ceiling' ? 'var(--cds-chart-reference)' : PF.mcolor(s),
      dash: s === 'Clear-sky ceiling' ? '4 4' : (s === 'Smart persistence' ? '2 3' : null), width: s === 'Actual' ? 2.5 : 2,
      values: times.map((t) => { const r = rows.find((d) => d.series === s && d.time === t); return { x: tmin(t), y: r ? r.kw / 1000 : null }; }) }));
    const hdr = document.createElement('div'); hdr.className = 'pf-note';
    hdr.textContent = PF.siteLabel[site] + ', ' + d3.utcFormat('%-d %B %Y')(d3.utcParse('%Y-%m-%d')(rows[0].day)) + ' (target time, IST)';
    const tmins = times.map(tmin);
    PF.lineChart(el, { series, H: 320, label: 'Actual and forecast power on a sample day',
      x: { type: 'linear', domain: [d3.min(tmins), d3.max(tmins)], fmt: (d) => d3.format('02d')(Math.floor(d)) + ':' + d3.format('02d')(Math.round((d % 1) * 60)) },
      y: { domain: [0, 42], fmt: (d) => d + ' MW', nice: false }, ml: 52,
      tipTitle: (v) => d3.format('02d')(Math.floor(v)) + ':' + d3.format('02d')(Math.round((v % 1) * 60)) + ' IST', tipFmt: (v) => v == null ? '—' : d3.format('.1f')(v) + ' MW' });
    el.insertBefore(hdr, el.firstChild);
  });

  // ---------- dataset
  dash.draw('energy-chart', (el) => {
    const st = D('daily_energy'); if (PF.wait(el, st)) return;
    el.replaceChildren();
    const parse = d3.utcParse('%Y-%m-%d');
    const all = st.data.map((r) => ({ ...r, t: parse(r.date) }));
    const dom = d3.extent(all, (r) => r.t);
    const ymax = d3.max(all, (r) => r.energy_mwh) || 1;
    for (const s of SITES) {
      const box = document.createElement('div'); box.style.position = 'relative'; box.style.marginBottom = '8px';
      el.appendChild(box);
      const h = document.createElement('h3'); h.textContent = PF.siteLabel[s]; h.style.margin = '4px 0';
      const vals = all.filter((r) => r.site === s).map((r) => ({ x: r.t, y: r.daytime_missing_pct > 50 ? null : r.energy_mwh }));
      PF.lineChart(box, { series: [{ name: 'Daily energy', color: PF.scolor(s), width: 1.5, values: vals }], legend: false, H: 150,
        label: 'Daily energy at ' + PF.siteLabel[s], x: { type: 'time', domain: dom, fmt: d3.utcFormat('%b %y') },
        y: { domain: [0, ymax], fmt: (d) => PF.f0(d) },
        tipTitle: (v) => d3.utcFormat('%-d %b %Y')(v), tipFmt: (v) => v == null ? 'missing' : PF.f0(v) + ' MWh', keepEmpty: true });
      box.insertBefore(h, box.firstChild);
    }
  });

  dash.draw('plants-body', (tb) => {
    const st = D('plants');
    if (st.status !== 'ok') { tb.replaceChildren(); return; }
    tb.replaceChildren(...st.data.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.site_label);
      const cells = [[r.site_label, ''], [r.lat + ', ' + r.lon, ''], [PF.f0(r.elevation_m), 'n'], [PF.f0(r.tilt_deg), 'n'],
        [PF.f0(r.dc_kwp), 'n'], [PF.f0(r.ac_kw), 'n'], [PF.f0(r.days), 'n'], [d3.format('.1f')(r.daytime_missing_pct), 'n'],
        [d3.format('.1f')(r.clipped_daytime_pct), 'n'], [PF.f0(r.ghi_kwh_m2_yr_approx), 'n'], [r.climate, '']];
      for (const [t, c] of cells) { const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td); }
      return tr;
    }));
  });

  // ---------- Kaggle (reported)
  dash.draw('kaggle-chart', (el) => {
    const st = D('kaggle_reported'); if (PF.wait(el, st)) return;
    const rows = st.data.filter((r) => r.plant === 'Plant 1').sort((a, b) => a.rmse_kw - b.rmse_kw);
    const W = W_(el), narrow = W < 560, rowH = 30, m = { t: 6, r: 110, b: 26, l: narrow ? 130 : 210 };
    el.replaceChildren();
    const H = m.t + m.b + rows.length * rowH;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Reported RMSE on Kaggle Plant 1');
    const x = d3.scaleLinear().domain([2700, d3.max(rows, (r) => r.rmse_kw) + 30]).range([m.l, W - m.r]);
    const ticks = x.ticks(narrow ? 3 : 5);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('class', 'pf-gridline').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('g').selectAll('text').data(ticks).join('text').attr('x', (d) => x(d)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => PF.f0(d));
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const yc = m.t + i * rowH + rowH / 2, ours = r.model.includes('ours');
      svg.append('text').attr('x', m.l - 8).attr('y', yc).attr('dy', '0.32em').attr('text-anchor', 'end').attr('class', ours ? 'pf-strong' : null).text(r.model);
      svg.append('circle').attr('cx', x(r.rmse_kw)).attr('cy', yc).attr('r', 6).attr('fill', ours ? PF.mcolor(OURS) : 'var(--cds-chart-muted)');
      svg.append('text').attr('x', W - m.r + 8).attr('y', yc).attr('dy', '0.32em').attr('class', ours ? 'pf-strong' : null)
        .text(PF.f0(r.rmse_kw) + ' kW · ' + (r.violations == null ? '—' : PF.f0(r.violations)) + ' viol.');
      svg.append('rect').attr('x', 0).attr('y', yc - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [, py] = d3.pointer(ev); tip.show(Math.min(W - 180, x(r.rmse_kw) + 8), py, r.model, [['RMSE', PF.f0(r.rmse_kw) + ' kW'], ['Violations', r.violations == null ? '—' : PF.f0(r.violations)]]); })
        .on('pointerleave', () => tip.hide());
    });
  });

  dash.draw('kaggle-body', (tb) => {
    const st = D('kaggle_reported');
    if (st.status !== 'ok') { tb.replaceChildren(); return; }
    tb.replaceChildren(...st.data.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.plant) + ',' + encodeURIComponent(r.model);
      for (const [t, c] of [[r.plant, ''], [r.model, ''], [PF.f0(r.rmse_kw), 'n'], [r.violations == null ? 'not reported' : PF.f0(r.violations), 'n']]) {
        const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td);
      }
      return tr;
    }));
  });

  // ---------- new-plant test: each plant forecast by the hybrid trained on the other two plants only
  // (always all three plants; the plant filter does not apply here)
  const NP_ALL = 'All three';
  const SINGLE = ['PINN network (v2)', 'LightGBM-k + physics', 'LightGBM', 'Random forest', 'MLP (no physics)', 'LSTM',
    'LSTM + physics', 'TCN', 'PINN v1 (original design)', 'Linear regression'];
  dash.calc('np_best_single', {
    inputs: ['metrics'],
    title: 'Best model trained on one plant at a time',
    description: 'Lowest RMSE over the three plants among the learned models that are trained on each plant\'s own data alone (the scoreboard\'s models without "all plants", other than the hybrid).',
    fn: (metrics) => {
      const r = metrics.filter((d) => d.site === 'all' && SINGLE.includes(d.model)).sort((a, b) => a.rmse_kw - b.rmse_kw)[0];
      return r ? [{ model: r.model, rmse_kw: r.rmse_kw }] : [];
    }
  });
  const npCell = (rows, f) => { const r = rows.find((d) => d.plant === NP_ALL); return r ? r[f] : null; };
  dash.draw('np-skill-new', (el) => PF.txt(el, D('new_plant'), (rows) => PF.pct(npCell(rows, 'skill_new_pct'))));
  dash.draw('np-skill-in', (el) => PF.txt(el, D('new_plant'), (rows) => PF.pct(npCell(rows, 'skill_in_pct'))));
  dash.draw('np-cost', (el) => PF.txt(el, D('new_plant'), (rows) => d3.format('.1f')(npCell(rows, 'cost_kw'))));
  dash.draw('np-cost-lo', (el) => PF.txt(el, D('new_plant'), (rows) => d3.format('.1f')(npCell(rows, 'cost_lo_kw'))));
  dash.draw('np-cost-hi', (el) => PF.txt(el, D('new_plant'), (rows) => d3.format('.1f')(npCell(rows, 'cost_hi_kw'))));
  dash.draw('np-imp', (el) => PF.txt(el, D('new_plant'), (rows) => PF.f0(npCell(rows, 'impossible_new'))));
  dash.draw('np-imp-lgbm', (el) => PF.txt(el, D('new_plant'), (rows) => PF.f0(npCell(rows, 'impossible_lgbm_new'))));
  dash.draw('np-alpha', (el) => PF.txt(el, D('new_plant'), (rows) => d3.format('.1f')(npCell(rows, 'alpha_err_max_pct')) + '%'));
  dash.draw('np-rmse-new', (el) => PF.txt(el, D('new_plant'), (rows) => PF.f0(npCell(rows, 'rmse_new_kw'))));
  dash.draw('np-single-model', (el) => PF.txt(el, D('np_best_single'), (rows) => rows[0] ? rows[0].model : '—'));
  dash.draw('np-single-rmse', (el) => PF.txt(el, D('np_best_single'), (rows) => rows[0] ? PF.f0(rows[0].rmse_kw) : '—'));

  const NP_SERIES = [
    { f: 'skill_in_pct', r: 'rmse_in_kw', name: 'Hybrid, trained with the plant', color: () => PF.col(0) },
    { f: 'skill_new_pct', r: 'rmse_new_kw', name: 'Hybrid, plant left out of training', color: () => PF.col(5) },
    { f: 'skill_lgbm_new_pct', r: 'rmse_lgbm_new_kw', name: 'LightGBM, plant left out', color: () => PF.mcolor('LightGBM') },
  ];
  dash.draw('np-chart', (el) => {
    const st = D('new_plant'); if (PF.wait(el, st)) return;
    const rows = st.data;
    el.replaceChildren();
    PF.legend(el, NP_SERIES.map((s) => ({ name: s.name, color: s.color() })));
    const W = W_(el), narrow = W < 560, bh = 10, gap = 3;
    const groupH = NP_SERIES.length * (bh + gap) + 16;
    const m = { t: 4, r: 58, b: 26, l: narrow ? 76 : 96 };
    const H = m.t + m.b + rows.length * groupH;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'Skill against smart persistence at each plant for the hybrid trained with the plant, the hybrid with the plant left out of training, and LightGBM with the plant left out');
    const hi = d3.max(rows, (r) => d3.max(NP_SERIES, (s) => +r[s.f]));
    const x = d3.scaleLinear().domain([0, hi]).nice().range([m.l, W - m.r]);
    const ticks = x.ticks(narrow ? 3 : 6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('class', 'pf-gridline')
      .attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('g').selectAll('text').data(ticks).join('text').attr('x', (d) => x(d)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => d + '%');
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').attr('stroke-width', 1.5);
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const y0 = m.t + i * groupH + 8, mid = y0 + (NP_SERIES.length * (bh + gap) - gap) / 2;
      svg.append('text').attr('x', m.l - 8).attr('y', mid).attr('dy', '0.32em').attr('text-anchor', 'end')
        .attr('class', r.plant === NP_ALL ? 'pf-strong' : null).text(r.plant);
      NP_SERIES.forEach((s, j) => {
        const y = y0 + j * (bh + gap), v = +r[s.f];
        svg.append('rect').attr('x', x(0)).attr('y', y).attr('width', Math.max(1, x(v) - x(0))).attr('height', bh).attr('rx', 2).style('fill', s.color());
        svg.append('text').attr('x', x(v) + 4).attr('y', y + bh / 2).attr('dy', '0.32em').text(PF.pct(v));
      });
      svg.append('rect').attr('x', 0).attr('y', y0 - 6).attr('width', W).attr('height', groupH).attr('fill', 'transparent')
        .on('pointermove', (ev) => {
          const [px, py] = d3.pointer(ev);
          tip.show(px, py, r.plant, [
            ...NP_SERIES.map((s) => [s.name, PF.pct(+r[s.f]) + ' · ' + PF.f0(+r[s.r]) + ' kW', s.color()]),
            ['Cost of no training data', d3.format('.1f')(+r.cost_kw) + ' kW (' + d3.format('.1f')(+r.cost_lo_kw) + ' to ' + d3.format('.1f')(+r.cost_hi_kw) + ')'],
            ['Cost significant', r.cost_significant === 'yes' ? 'yes' : 'no (Holm p ' + (+r.cost_p_holm).toFixed(2) + ')'],
          ]);
        })
        .on('pointerleave', () => tip.hide());
    });
  });

  dash.draw('np-body', (tb) => {
    const st = D('new_plant');
    if (st.status !== 'ok') { tb.replaceChildren(); return; }
    tb.replaceChildren(...st.data.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(r.plant);
      if (r.plant === NP_ALL) tr.className = 'pf-ours';
      const one = (v) => d3.format('.1f')(+v);
      const p = +r.cost_p_holm;
      const cells = [[r.plant, ''], [PF.kw(+r.rmse_new_kw), 'n'], [PF.pct(+r.skill_new_pct), 'n'], [PF.kw(+r.rmse_in_kw), 'n'],
        [PF.pct(+r.skill_in_pct), 'n'], [one(r.cost_kw), 'n'], [one(r.cost_lo_kw), 'n'], [one(r.cost_hi_kw), 'n'],
        [p < 0.001 ? '<0.001' : p.toFixed(3), 'n'], [r.cost_significant === 'yes' ? 'Yes' : 'No', ''],
        [PF.kw(+r.gain_sp_kw), 'n'], [PF.f0(+r.impossible_new), 'n']];
      for (const [t, c] of cells) { const td = document.createElement('td'); td.textContent = t; if (c) td.className = c; tr.appendChild(td); }
      return tr;
    }));
  });

  dash.draw('site-name', (el) => { el.textContent = PF.siteLabel[PF.state.site]; });

  // ---------- controls and tabs (listen + hidden/aria only)
  const SITE_DRAWS = ['skill-chart', 'metrics-body', 'laws', 'ci-chart', 'sig-body', 'tiny-chart', 'lc-chart', 'month-chart', 'sample-chart', 'site-name'];
  for (const s of document.querySelectorAll('.pf #pf-site')) {
    s.value = PF.state.site;
    s.addEventListener('change', () => { PF.state.site = s.value; dash.setParams({ site: s.value }); PF.redraw(SITE_DRAWS); });
  }
  for (const s of document.querySelectorAll('.pf #pf-comp')) s.addEventListener('change', () => { PF.state.comp = s.value; dash.draw('tiny-chart'); });
  for (const s of document.querySelectorAll('.pf #pf-tinym')) s.addEventListener('change', () => { PF.state.tinyMetric = s.value; dash.draw('tiny-chart'); });
  for (const s of document.querySelectorAll('.pf #pf-day')) s.addEventListener('change', () => { PF.state.dayType = s.value; dash.draw('sample-chart'); });

  const tabs = Array.from(document.querySelectorAll('.pf .pf-tab'));
  const secs = Array.from(document.querySelectorAll('.pf section.pf-sec'));
  const open = (id, link) => {
    if (!secs.some((s) => s.id === id)) return;
    for (const s of secs) s.hidden = s.id !== id;
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === id));
    for (const b of document.querySelectorAll('.pf .pf-bar.pf-sitebar')) b.hidden = ['dataset', 'kaggle', 'research'].includes(id);
    if (link) dash.setLink(id);
  };
  for (const t of tabs) t.addEventListener('click', () => open(t.dataset.tab, true));
  const h = (location.hash || '').slice(1);
  if (h) open(h, false);
  let printPrev = null;
  // print every tab the signed-in role can open (the demo sign-in hides some tabs from the user role)
  window.addEventListener('beforeprint', () => { if (printPrev) return; printPrev = secs.map((s) => s.hidden); for (const s of secs) { const t = tabs.find((x) => x.dataset.tab === s.id); s.hidden = !!(t && t.hidden); } });
  window.addEventListener('afterprint', () => { if (!printPrev) return; secs.forEach((s, i) => { s.hidden = printPrev[i]; }); printPrev = null; });
}
