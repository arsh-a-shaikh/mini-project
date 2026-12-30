{
  // Plant energy tab: energy balance, losses to the weather and to dust and dew, consumption you set,
  // forecasts before and after the physics laws, and how often each law acts.
  const PF = window.PF, SITES = PF.SITES;
  const D = (id) => dash.data(id);
  const DEFAULTS = { site: 'all', period: 'all', day: '2026-04-03', base_kw: 50, aux_pct: 0.5, load_mw: 0, load_when: 'all' };
  const P = () => Object.assign({}, DEFAULTS, dash.params());
  // the user login is view-only (pf-login.js marks #pf-app): only the admin changes settings, and the user sees them
  const canEdit = () => !document.querySelector('.pf #pf-app.pf-role-user');
  const LOSSES = [
    ['loss_clouds_mwh', 'Clouds', 'Clouds'],
    ['loss_haze_mwh', 'Haze, airborne dust, mist and fog', 'Haze and mist'],
    ['loss_reflection_mwh', 'Reflection off the glass', 'Reflection'],
    ['loss_dust_mwh', 'Dust settled on the panels', 'Dust on panels'],
    ['loss_dew_mwh', 'Dew and mist settled on the panels', 'Dew on panels'],
    ['loss_temperature_mwh', 'Heat (hot cells)', 'Heat'],
    ['loss_other_dc_mwh', 'Wiring, mismatch and ageing', 'Wiring, other'],
    ['loss_inverter_mwh', 'Inverter conversion', 'Inverter'],
    ['loss_clipping_mwh', 'Clipping at 40 MW', 'Clipping']];
  const SUM = ['produced_mwh', 'potential_mwh', ...LOSSES.map((l) => l[0]), 'night_produced_mwh', 'sun_hours', 'night_hours',
    'wet_hours', 'dew_night'];
  const LOAD_HOURS = { all: 24, day: 12, night: 12 };
  const inPeriod = (period, date) => period === 'all' || String(date).startsWith(period);
  const sitesOf = (site) => (site === 'all' ? SITES : [site]);
  const lawMonth = (period) => (period === 'all' || period === '2026' ? 'all' : /^2026-\d\d$/.test(period) ? period : null);
  const mwh = d3.format(',.0f'), one = d3.format('.1f');
  const pctTxt = (v) => (v > 0 && v < 0.1 ? d3.format('.2f')(v) : one(v)) + '%';
  const C_BEFORE = PF.col(1);   // the network without physics, as in the other tabs' second colour
  const round = (v, k = 0) => (v == null || !isFinite(v) ? null : Math.round(v * 10 ** k) / 10 ** k);

  // consumption of one group of daily rows (one day or a whole period) under the current settings
  const consumption = (p, nDays, nPlants, produced) => {
    const base = p.base_kw * 24 / 1000 * nDays * nPlants;
    const aux = p.aux_pct / 100 * produced;
    const load = p.load_mw * LOAD_HOURS[p.load_when] * nDays;
    return { base, aux, load, total: base + aux + load };
  };

  dash.calc('energy_sel', {
    inputs: ['daily_energy'],
    title: 'Energy balance for the chosen plant and period',
    description: 'Adds up the daily energy rows for the chosen plant (or all three) and period. Consumption = each plant\'s base load for 24 h a day + auxiliaries as a share of production + the local load for its hours, all as set on the page.',
    fn: (daily) => {
      const p = P(), sites = sitesOf(p.site);
      const rows = daily.filter((r) => sites.includes(r.site) && inPeriod(p.period, r.date));
      if (!rows.length) return [];
      const t = {};
      for (const k of SUM) t[k] = 0;
      for (const r of rows) for (const k of SUM) t[k] += Number(r[k]) || 0;
      const days = new Set(rows.map((r) => r.date)).size;
      const c = consumption(p, days, sites.length, t.produced_mwh);
      const nightPerPlant = t.night_hours / sites.length;
      const loadNightH = p.load_when === 'all' ? nightPerPlant : p.load_when === 'night' ? 12 * days : 0;
      const nightDrawn = p.base_kw / 1000 * t.night_hours + p.load_mw * loadNightH;
      const sunW = rows.reduce((s, r) => s + (Number(r.sun_hours) || 0), 0);
      const missing = sunW ? rows.reduce((s, r) => s + (Number(r.daytime_missing_pct) || 0) * (Number(r.sun_hours) || 0), 0) / sunW : null;
      const out = { site: p.site, period: p.period, days, plants: sites.length, plant_nights: days * sites.length,
        produced_mwh: round(t.produced_mwh), potential_mwh: round(t.potential_mwh),
        consumed_mwh: round(c.total), base_mwh: round(c.base), aux_mwh: round(c.aux), load_mwh: round(c.load),
        remaining_mwh: round(t.produced_mwh - c.total),
        remaining_pct: t.produced_mwh > 0 ? round(100 * (t.produced_mwh - c.total) / t.produced_mwh, 1) : null,
        night_produced_mwh: round(t.night_produced_mwh), night_drawn_mwh: round(nightDrawn),
        ac_pct: t.potential_mwh > 0 ? round(100 * t.produced_mwh / t.potential_mwh, 1) : null,
        dust_dew_mwh: round(t.loss_dust_mwh + t.loss_dew_mwh),
        dust_dew_pct: t.potential_mwh > 0 ? round(100 * (t.loss_dust_mwh + t.loss_dew_mwh) / t.potential_mwh, 1) : null,
        missing_pct: round(missing, 1), dew_nights: round(t.dew_night) };
      for (const [k] of LOSSES) out[k] = round(t[k]);
      return [out];
    }
  });

  dash.calc('energy_series', {
    inputs: ['daily_energy'],
    title: 'Production, consumption and what remains, by month or day',
    description: 'The same balance as the headline figures, grouped by month, or by day when one month is chosen.',
    fn: (daily) => {
      const p = P(), sites = sitesOf(p.site), byDay = /^\d{4}-\d\d$/.test(p.period);
      const groups = new Map();
      for (const r of daily) {
        if (!sites.includes(r.site) || !inPeriod(p.period, r.date)) continue;
        const key = byDay ? r.date : r.month;
        const g = groups.get(key) || { produced: 0, dates: new Set() };
        g.produced += Number(r.produced_mwh) || 0; g.dates.add(r.date); groups.set(key, g);
      }
      return Array.from(groups.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([key, g]) => {
        const c = consumption(p, g.dates.size, sites.length, g.produced);
        return { key, by: byDay ? 'day' : 'month', produced_mwh: round(g.produced, 1), consumed_mwh: round(c.total, 1),
          remaining_mwh: round(g.produced - c.total, 1) };
      });
    }
  });

  dash.calc('laws_sel', {
    inputs: ['laws_monthly'],
    title: 'Physics-law activity for the chosen plant and period',
    description: 'The row of the monthly law table for the chosen plant and month; the whole forecast period (Jan to Nov 2026) for a year or the whole span.',
    fn: (laws) => {
      const p = P(), m = lawMonth(p.period);
      if (!m) return [];
      const r = laws.find((x) => x.site === p.site && x.month === m);
      return r ? [r] : [];
    }
  });

  // ---------- headline figures
  const txt = (name, src, f, fmt) => dash.draw(name, (el) => PF.txt(el, D(src), (rows) => (rows[0] && rows[0][f] != null ? fmt(rows[0][f]) : '—')));
  txt('e-produced', 'energy_sel', 'produced_mwh', mwh);
  txt('e-consumed', 'energy_sel', 'consumed_mwh', mwh);
  txt('e-base', 'energy_sel', 'base_mwh', mwh);
  txt('e-aux', 'energy_sel', 'aux_mwh', mwh);
  txt('e-load', 'energy_sel', 'load_mwh', mwh);
  txt('e-remaining', 'energy_sel', 'remaining_mwh', mwh);
  txt('e-remaining-pct', 'energy_sel', 'remaining_pct', one);
  txt('e-night', 'energy_sel', 'night_produced_mwh', mwh);
  txt('e-night-drawn', 'energy_sel', 'night_drawn_mwh', mwh);
  txt('e-dustdew', 'energy_sel', 'dust_dew_mwh', mwh);
  txt('e-dustdew-pct', 'energy_sel', 'dust_dew_pct', one);
  txt('e-missing', 'energy_sel', 'missing_pct', one);
  txt('e-acpct', 'energy_sel', 'ac_pct', one);
  txt('e-dewn', 'energy_sel', 'dew_nights', mwh);
  txt('e-nights', 'energy_sel', 'plant_nights', mwh);
  txt('e-laws-pct', 'laws_sel', 'pct_changed', one);
  txt('e-night-before', 'laws_sel', 'night_before_mwh', mwh);
  txt('e-night-after', 'laws_sel', 'night_after_mwh', mwh);
  dash.draw('e-plants', (el) => { el.textContent = P().site === 'all' ? 'all three 40 MW plants' : PF.siteLabel[P().site] + ', 40 MW'; });

  // ---------- waterfall: clean-sky potential -> losses -> AC produced -> consumption -> remaining
  dash.draw('e-wf', (el) => {
    const st = D('energy_sel'); if (PF.wait(el, st)) return;
    const r = st.data[0]; el.replaceChildren();
    if (!r) { const q = document.createElement('div'); q.className = 'pf-err'; q.textContent = 'No data for this plant and period.'; el.appendChild(q); return; }
    const narrow0 = el.clientWidth < 560;
    const steps = [{ name: narrow0 ? 'Potential' : 'Clean-sky potential', full: 'Clean-sky potential', v: r.potential_mwh, total: true }];
    for (const [k, name, short] of LOSSES) steps.push({ name: narrow0 ? short : name, full: name, v: -r[k] });
    steps.push({ name: narrow0 ? 'Produced' : 'Produced (AC output)', full: 'Produced (AC output)', v: r.produced_mwh, total: true });
    steps.push({ name: 'Consumed', full: 'Consumed', v: -r.consumed_mwh });
    steps.push({ name: narrow0 ? 'Remaining' : 'Remaining after consumption', full: 'Remaining after consumption', v: r.remaining_mwh, total: true });
    let run = 0;
    for (const s of steps) { if (s.total) { s.a = 0; s.b = s.v; } else { s.a = run; s.b = run + s.v; } run = s.b; }
    const W = Math.max(280, el.clientWidth), narrow = W < 560, rowH = 26;
    const m = { t: 4, r: narrow ? 78 : 150, b: 24, l: narrow ? 104 : 230 };
    const H = m.t + m.b + steps.length * rowH;
    const lo = Math.min(0, d3.min(steps, (s) => Math.min(s.a, s.b))), hi = d3.max(steps, (s) => Math.max(s.a, s.b));
    const x = d3.scaleLinear().domain([lo, hi]).nice().range([m.l, W - m.r]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Energy from clean-sky potential to what remains after consumption');
    svg.append('g').selectAll('line').data(x.ticks(narrow ? 3 : 5)).join('line').attr('class', 'pf-gridline')
      .attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('g').selectAll('text').data(x.ticks(narrow ? 3 : 5)).join('text').attr('x', (d) => x(d)).attr('y', H - 6)
      .attr('text-anchor', 'middle').text((d) => (narrow ? d3.format('~s')(d) : mwh(d)));
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).attr('stroke', 'var(--cds-chart-axis)');
    const tip = PF.tip(el);
    const pct = (v) => (r.potential_mwh ? pctTxt(100 * v / r.potential_mwh) : '');
    steps.forEach((s, i) => {
      const yc = m.t + i * rowH + rowH / 2;
      const col = s.total ? 'var(--cds-chart-muted)' : s.v <= 0 ? 'var(--cds-chart-status-critical)' : 'var(--cds-chart-status-good)';
      svg.append('text').attr('x', m.l - 8).attr('y', yc).attr('dy', '0.32em').attr('text-anchor', 'end')
        .attr('class', s.total ? 'pf-strong' : null).text(s.name);
      svg.append('rect').attr('x', x(Math.min(s.a, s.b))).attr('y', yc - 8).attr('width', Math.max(1, Math.abs(x(s.b) - x(s.a))))
        .attr('height', 16).attr('rx', 3).attr('fill', col).attr('fill-opacity', s.total ? 1 : 0.6);
      if (i < steps.length - 1) svg.append('line').attr('x1', x(s.b)).attr('x2', x(s.b)).attr('y1', yc + 8).attr('y2', yc + rowH - 8)
        .attr('stroke', 'var(--cds-chart-axis)').attr('stroke-dasharray', '2 2');
      svg.append('text').attr('x', W - m.r + 8).attr('y', yc).attr('dy', '0.32em').attr('class', s.total ? 'pf-strong' : null)
        .text((s.total ? '' : s.v <= 0 ? '−' : '+') + mwh(Math.abs(s.v)) + (narrow ? '' : ' MWh · ' + pct(Math.abs(s.v))));
      svg.append('rect').attr('x', 0).attr('y', yc - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [, py] = d3.pointer(ev); tip.show(Math.min(W - 200, x(Math.max(s.a, s.b)) + 6), py, s.full,
          [['Energy', mwh(Math.abs(s.v)) + ' MWh'], ['Share of potential', pct(Math.abs(s.v))]]); })
        .on('pointerleave', () => tip.hide());
    });
  });

  // ---------- production split into consumed and remaining, by month or day (click to drill in)
  dash.draw('e-balance', (el) => {
    const st = D('energy_series'); if (PF.wait(el, st)) return;
    const rows = st.data; el.replaceChildren();
    if (!rows.length) return;
    const byDay = rows[0].by === 'day';
    const cCons = 'var(--cds-chart-muted)', cRem = PF.mcolor(PF.OURS), cShort = 'var(--cds-chart-status-critical)';
    PF.legend(el, [{ name: 'Remaining after consumption', color: cRem }, { name: 'Consumed', color: cCons }, { name: 'Shortfall drawn from the grid', color: cShort }]);
    const W = Math.max(280, el.clientWidth), H = 280, m = { t: 10, r: 12, b: 30, l: 64 };
    const x = d3.scaleBand().domain(rows.map((r) => r.key)).range([m.l, W - m.r]).padding(0.25);
    const short = (r) => Math.max(0, r.consumed_mwh - r.produced_mwh);
    const y = d3.scaleLinear().domain([-d3.max(rows, short) || 0, d3.max(rows, (r) => Math.max(r.produced_mwh, r.consumed_mwh)) || 1]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Production, consumption and remaining energy by ' + (byDay ? 'day' : 'month'));
    svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('class', 'pf-gridline').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d));
    svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d)).attr('dy', '0.32em').attr('text-anchor', 'end').text((d) => mwh(d));
    svg.append('text').attr('x', 4).attr('y', m.t + 2).attr('dy', '0.8em').text('MWh');
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)');
    const lab = (k) => (byDay ? String(Number(k.slice(8))) : d3.utcFormat('%b %y')(d3.utcParse('%Y-%m')(k)));
    const every = Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l) / 46)));
    const tip = PF.tip(el);
    rows.forEach((r, i) => {
      const cons = Math.min(r.consumed_mwh, r.produced_mwh), rem = Math.max(0, r.remaining_mwh), sh = short(r);
      const g = svg.append('g').attr('class', 'pf-clickable');
      g.append('rect').attr('x', x(r.key)).attr('width', x.bandwidth()).attr('y', y(cons)).attr('height', Math.max(0, y(0) - y(cons))).attr('fill', cCons);
      g.append('rect').attr('x', x(r.key)).attr('width', x.bandwidth()).attr('y', y(cons + rem)).attr('height', Math.max(0, y(cons) - y(cons + rem))).attr('fill', cRem);
      if (sh > 0) g.append('rect').attr('x', x(r.key)).attr('width', x.bandwidth()).attr('y', y(0)).attr('height', Math.max(0, y(-sh) - y(0))).attr('fill', cShort).attr('fill-opacity', 0.6);
      if (i % every === 0) svg.append('text').attr('x', x(r.key) + x.bandwidth() / 2).attr('y', H - m.b + 16).attr('text-anchor', 'middle').text(lab(r.key));
      g.append('rect').attr('x', x(r.key) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev); tip.show(px, py, byDay ? d3.utcFormat('%-d %B %Y')(d3.utcParse('%Y-%m-%d')(r.key)) : d3.utcFormat('%B %Y')(d3.utcParse('%Y-%m')(r.key)),
          [['Produced', mwh(r.produced_mwh) + ' MWh'], ['Consumed', mwh(r.consumed_mwh) + ' MWh'], ['Remaining', mwh(r.remaining_mwh) + ' MWh']]
            .concat(canEdit() ? [[byDay ? 'Click to show this day below' : 'Click to open this month', '']] : [])); })
        .on('pointerleave', () => tip.hide())
        .on('click', () => { if (!canEdit()) return; if (byDay) { if (r.key >= '2026-01-01' && r.key <= '2026-11-30') dash.setParams({ day: r.key }); } else dash.setParams({ period: r.key, ...(r.key.startsWith('2026') ? { day: r.key + '-15' } : {}) }); });
    });
  });

  // ---------- one day at 15-minute resolution: actual, forecast before and after the physics laws, consumption
  dash.draw('e-day', (el) => {
    const p = P(), site = p.site === 'all' ? 'bhadla_rj' : p.site;
    const st = D('steps_' + site); if (PF.wait(el, st)) return;
    el.replaceChildren();
    const rows = st.data.filter((r) => String(r.t).startsWith(p.day));
    const hdr = document.createElement('div'); hdr.className = 'pf-note';
    const dayTxt = /^\d{4}-\d\d-\d\d$/.test(p.day) ? d3.utcFormat('%-d %B %Y')(d3.utcParse('%Y-%m-%d')(p.day)) : p.day;
    const daylight = rows.filter((r) => r.night === 0 && r.actual != null).length;
    if (daylight < 8) {
      // a satellite gap or a day outside the forecast period: offer nearby days of the same month that have data
      hdr.textContent = PF.siteLabel[site] + ', ' + dayTxt + ': ' + (rows.length ? 'too little daylight data on this day (a gap in the satellite record).' :
        'no forecasts for this day. Forecasts cover 1 January to 30 November 2026.');
      el.appendChild(hdr);
      const month = String(p.day).slice(0, 7), counts = new Map();
      for (const r of st.data) if (String(r.t).startsWith(month) && r.night === 0 && r.actual != null) counts.set(r.t.slice(0, 10), (counts.get(r.t.slice(0, 10)) || 0) + 1);
      const good = Array.from(counts.entries()).filter(([, n]) => n >= 30).map(([d]) => d).sort();
      const near = good.sort((a, b) => Math.abs(Date.parse(a) - Date.parse(p.day)) - Math.abs(Date.parse(b) - Date.parse(p.day))).slice(0, 6).sort();
      if (near.length) {
        const bar = document.createElement('div'); bar.className = 'pf-bar pf-admin-only';
        const lab = document.createElement('span'); lab.className = 'pf-note'; lab.textContent = 'Days with data nearby:'; bar.appendChild(lab);
        for (const d of near) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'pf-btn';
          b.textContent = d3.utcFormat('%-d %b')(d3.utcParse('%Y-%m-%d')(d));
          b.addEventListener('click', () => { if (canEdit()) dash.setParams({ day: d }); });
          bar.appendChild(b);
        }
        el.appendChild(bar);
      }
      return;
    }
    const wetDay = rows.filter((r) => r.wet === 1 && r.night === 0);
    const dust = d3.mean(rows.filter((r) => r.night === 0), (r) => r.dust);
    hdr.textContent = PF.siteLabel[site] + (p.site === 'all' ? ' (pick one plant to change)' : '') + ', ' + dayTxt +
      ' · dust on panels ' + (dust == null ? '—' : one(dust) + '%') + ' · dew on panels in daylight: ' + (wetDay.length ? (wetDay.length * 15) + ' min' : 'none');
    const slot = (t) => { const [h, mm] = String(t).slice(11, 16).split(':').map(Number); return h * 4 + Math.round(mm / 15); };
    const at = new Map(rows.map((r) => [slot(r.t), r]));
    const inLoad = (h) => (p.load_when === 'all' ? true : p.load_when === 'day' ? h >= 6 && h < 18 : h >= 18 || h < 6);
    const series = (name, color, f, extra) => ({ name, color, ...extra,
      values: d3.range(96).map((i) => { const r = at.get(i); return { x: i / 4, y: r ? f(r, i / 4) : null }; }) });
    const cons = (r, h) => (r.actual == null ? null : (p.base_kw + p.aux_pct / 100 * r.actual + (inLoad(h) ? p.load_mw * 1000 : 0)) / 1000);
    const S = [
      series('Actual', 'var(--color-fg)', (r) => (r.actual == null ? null : r.actual / 1000), { width: 2.5 }),
      series('Forecast after physics laws', PF.mcolor(PF.OURS), (r) => r.after / 1000, { width: 3 }),
      series('Forecast before physics laws', C_BEFORE, (r) => r.before / 1000, { width: 1.5 }),
      series('Clear-sky ceiling', 'var(--cds-chart-reference)', (r) => r.ceiling / 1000, { dash: '4 4' }),
      series('Consumption', 'var(--cds-chart-muted)', cons, { dash: '2 3' })];
    const ys = S.flatMap((s) => s.values.map((v) => v.y)).filter((v) => v != null);
    el.appendChild(hdr);
    const box = document.createElement('div'); box.style.position = 'relative'; el.appendChild(box);
    const c = PF.lineChart(box, { series: S, H: 320, label: 'Actual power and forecasts before and after the physics laws on one day',
      x: { type: 'linear', domain: [0, 24], ticks: [0, 3, 6, 9, 12, 15, 18, 21, 24], fmt: (d) => d3.format('02d')(d % 24) + ':00' },
      y: { domain: [Math.min(0, d3.min(ys)), Math.max(42, d3.max(ys))], fmt: (d) => d + ' MW' }, ml: 56,
      tipTitle: (v) => d3.format('02d')(Math.floor(v)) + ':' + d3.format('02d')(Math.round((v % 1) * 60)) + ' IST',
      tipFmt: (v) => (v == null ? '—' : d3.format(',.2f')(v) + ' MW') });
    const night = rows.filter((r) => r.night === 1).map((r) => slot(r.t));
    c.svg.insert('g', ':first-child').selectAll('rect').data(night).join('rect')
      .attr('x', (i) => c.x(i / 4)).attr('width', (i) => Math.max(0, c.x((i + 1) / 4) - c.x(i / 4))).attr('y', c.m.t).attr('height', c.H - c.m.t - c.m.b)
      .attr('fill', 'var(--cds-chart-grid)').attr('fill-opacity', 0.7);
    // what the laws changed: after - before, kW, for every 15-minute forecast of the day
    const h3 = document.createElement('h3'); h3.textContent = 'Change made by the physics laws (after minus before), kW'; el.appendChild(h3);
    const box2 = document.createElement('div'); box2.style.position = 'relative'; el.appendChild(box2);
    const W = Math.max(280, box2.clientWidth), H2 = 130, m2 = { t: 8, r: 16, b: 22, l: 56 };
    const diffs = d3.range(96).map((i) => { const r = at.get(i); return r ? { i, r, d: r.after - r.before } : null; }).filter(Boolean);
    const ext = Math.max(50, d3.max(diffs, (q) => Math.abs(q.d)) || 0);
    const x2 = d3.scaleLinear().domain([0, 24]).range([m2.l, W - m2.r]);
    const y2 = d3.scaleLinear().domain([-ext, ext]).nice().range([H2 - m2.b, m2.t]);
    const svg2 = d3.select(box2).append('svg').attr('width', W).attr('height', H2).attr('role', 'img').attr('aria-label', 'Change the physics laws made to each forecast');
    svg2.append('g').selectAll('line').data(y2.ticks(3)).join('line').attr('class', 'pf-gridline').attr('x1', m2.l).attr('x2', W - m2.r).attr('y1', (d) => y2(d)).attr('y2', (d) => y2(d));
    svg2.append('g').selectAll('text').data(y2.ticks(3)).join('text').attr('x', m2.l - 6).attr('y', (d) => y2(d)).attr('dy', '0.32em').attr('text-anchor', 'end').text((d) => d3.format(',')(d));
    svg2.append('line').attr('x1', m2.l).attr('x2', W - m2.r).attr('y1', y2(0)).attr('y2', y2(0)).attr('stroke', 'var(--cds-chart-axis)');
    svg2.append('g').selectAll('text').data([0, 6, 12, 18, 24]).join('text').attr('x', (d) => x2(d)).attr('y', H2 - 6).attr('text-anchor', 'middle').text((d) => d3.format('02d')(d % 24) + ':00');
    const why = (r) => (r.night === 1 ? 'Night: set to zero' : r.before < 0 ? 'Below zero: raised to zero' : r.before > 40000 ? 'Above 40 MW: cut to 40 MW' : 'Above 1.2 × clear sky: cut');
    const tip2 = PF.tip(box2);
    svg2.append('g').selectAll('rect').data(diffs.filter((q) => q.d !== 0)).join('rect')
      .attr('x', (q) => x2(q.i / 4)).attr('width', Math.max(1, x2(0.25) - x2(0) - 1))
      .attr('y', (q) => Math.min(y2(0), y2(q.d))).attr('height', (q) => Math.abs(y2(q.d) - y2(0)))
      .attr('fill', PF.mcolor(PF.OURS))
      .on('pointermove', (ev, q) => { const [px, py] = d3.pointer(ev, box2); tip2.show(px, py, q.r.t.slice(11, 16) + ' IST', [['Before', d3.format(',')(q.r.before) + ' kW'], ['After', d3.format(',')(q.r.after) + ' kW'], [why(q.r), '']]); })
      .on('pointerleave', () => tip2.hide());
    if (!diffs.some((q) => q.d !== 0)) svg2.append('text').attr('x', (m2.l + W - m2.r) / 2).attr('y', y2(0) - 8).attr('text-anchor', 'middle').text('No forecast needed correcting on this day');
  });

  // ---------- how often each law acts
  dash.draw('e-laws', (el) => {
    const st = D('laws_sel'); if (PF.wait(el, st)) return;
    const r = st.data[0]; el.replaceChildren();
    if (!r) { const q = document.createElement('div'); q.className = 'pf-err'; q.textContent = 'Forecasts were made for January to November 2026 only. Choose 2026, a 2026 month or the whole period.'; el.appendChild(q); return; }
    const block = (title, items) => {
      const h = document.createElement('h3'); h.textContent = title; el.appendChild(h);
      const b = document.createElement('div'); b.style.position = 'relative'; el.appendChild(b);
      PF.hbars(b, items.map(([name, v, strong]) => ({ name, value: v, strong, color: strong ? PF.mcolor(PF.OURS) : 'var(--cds-chart-muted)',
        tip: [['Share of all forecasts', one(v) + '%'], ['Forecasts in period', mwh(r.steps)]] })),
      { label: title, fmt: (v) => pctTxt(v), tickFmt: (d) => d + '%', ml: 172 });
    };
    block('Network without physics: forecasts the laws corrected', [['Any law', r.pct_changed, true], ['Power at night', r.pct_night],
      ['Below zero', r.pct_negative], ['Above 40 MW', r.pct_capacity], ['Above 1.2 × clear sky', r.pct_ceiling]]);
    block('Physics network (ours): how often each built-in law acted', [['Night mask', r.pinn_night_pct, true],
      ['40 MW limit', r.pinn_capacity_pct], ['Floor at zero', r.pinn_floor_pct], ['Clear-sky ceiling', r.pinn_ceiling_pct]]);
  });

  // ---------- dust and dew on the panels over time
  dash.draw('e-dust', (el) => {
    const st = D('daily_energy'); if (PF.wait(el, st)) return;
    const p = P(), sites = sitesOf(p.site);
    const rows = st.data.filter((r) => sites.includes(r.site) && inPeriod(p.period, r.date));
    el.replaceChildren();
    if (!rows.length) return;
    const parse = d3.utcParse('%Y-%m-%d');
    const series = sites.map((s) => ({ name: PF.siteLabel[s], color: PF.scolor(s), width: 1.5,
      values: rows.filter((r) => r.site === s).map((r) => ({ x: parse(r.date), y: r.dust_pct })) }));
    const dom = d3.extent(rows, (r) => parse(r.date));
    const ymax = d3.max(rows, (r) => r.dust_pct) || 1;
    const c = PF.lineChart(el, { series, H: 260, label: 'Daily mean dust loss on the panels',
      x: { type: 'time', domain: dom, fmt: d3.utcFormat(dom[1] - dom[0] < 40 * 864e5 ? '%-d %b' : '%b %y') },
      y: { domain: [0, ymax * 1.15], fmt: (d) => d + '%' },
      tipTitle: (v) => d3.utcFormat('%-d %b %Y')(v), tipFmt: (v) => (v == null ? '—' : d3.format('.2f')(v) + '%') });
    if (sites.length === 1) {
      const dew = rows.filter((r) => r.dew_night === 1);
      c.svg.append('g').selectAll('rect').data(dew).join('rect').attr('x', (r) => c.x(parse(r.date)) - 1).attr('width', 2)
        .attr('y', c.H - c.m.b - 8).attr('height', 8).attr('fill', 'var(--cds-chart-reference)');
    }
  });

  // ---------- the settings the admin chose, shown to the view-only user in place of the controls
  dash.draw('e-settings', (el) => {
    const p = P();
    const opt = document.querySelector('.pf #pf-period option[value="' + p.period + '"]');
    const when = { all: 'all day', day: '06:00–18:00', night: '18:00–06:00' }[p.load_when] || p.load_when;
    el.textContent = 'Settings chosen by the admin: period ' + (opt ? opt.textContent : p.period) + '; base load ' + PF.f0(p.base_kw) +
      ' kW per plant; auxiliaries ' + d3.format('.1f')(p.aux_pct) + '% of output; local load ' + d3.format(',.1f')(p.load_mw) + ' MW, ' + when + '.';
  });
  dash.draw('e-dayname', (el) => {
    const d = P().day;
    el.textContent = /^\d{4}-\d\d-\d\d$/.test(d) ? d3.utcFormat('%-d %B %Y')(d3.utcParse('%Y-%m-%d')(d)) : String(d);
  });

  // ---------- controls: listen and set filters only; keep the fields in step with the filters
  const CTRL = [['#pf-period', 'period'], ['#pf-base', 'base_kw'], ['#pf-aux', 'aux_pct'], ['#pf-load', 'load_mw'],
    ['#pf-loadwhen', 'load_when'], ['#pf-eday', 'day']];
  const num = (lo, hi) => (el) => { if (el.value === '') return null; const v = Number(el.value); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null; };
  const READ = { period: (el) => el.value, base_kw: num(0, 5000), aux_pct: num(0, 20), load_mw: num(0, 200), load_when: (el) => el.value,
    day: (el) => (el.value && el.validity.valid ? el.value : null) };
  const sync = () => { const p = P(); for (const [sel, key] of CTRL) for (const el of document.querySelectorAll('.pf ' + sel)) if (document.activeElement !== el) el.value = String(p[key]); };
  for (const [sel, key] of CTRL) for (const el of document.querySelectorAll('.pf ' + sel)) {
    el.addEventListener('change', () => {
      const v = READ[key](el); if (v == null) { sync(); return; }
      const upd = { [key]: v };
      if (key === 'period' && /^2026-\d\d$/.test(v) && !String(P().day).startsWith(v)) upd.day = v + '-15';
      dash.setParams(upd);
    });
    el.addEventListener('blur', sync);
  }
  for (const b of document.querySelectorAll('.pf #pf-ereset')) b.addEventListener('click', () => {
    dash.setParams({ period: DEFAULTS.period, day: DEFAULTS.day, base_kw: DEFAULTS.base_kw, aux_pct: DEFAULTS.aux_pct, load_mw: DEFAULTS.load_mw, load_when: DEFAULTS.load_when });
  });
  sync();
  dash.onData(sync);
}
