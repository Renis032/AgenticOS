'use strict';
// Usage: plan limits, spend, and what a successful job costs.
// ================================================================ app: Usage
// What it costs to get a job done well (lib/outcomes.js): successes are jobs done with passing checks, not rated down,
// not undone and not followed up within two hours.
// Week by week: is a success getting cheaper, and is more of the work succeeding?
function trendHtml(trend) {
  if (trend.filter((w) => w.jobs).length < 2) return '';
  const wk = (w) => `week to ${new Date(w.end).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  const axis = [wk(trend[0]), wk(trend[Math.floor(trend.length / 2)]), 'this week'];
  return `<div class="trend2"><div><div class="label">Cost per successful job, by week</div>${lineChart(trend.map((w) => ({ label: wk(w), v: w.costPerSuccess, tip: `${wk(w)}: ${w.costPerSuccess == null ? 'no successes' : money(w.costPerSuccess)} per success · ${w.succeeded} of ${w.jobs} jobs` })), { axis })}</div>
    <div><div class="label">Share of jobs that succeeded, by week</div>${lineChart(trend.map((w) => ({ label: wk(w), v: w.successRate, tip: `${wk(w)}: ${w.successRate == null ? 'no jobs' : pct(w.successRate)} · ${w.succeeded} of ${w.jobs} jobs · ${money(w.costUsd)}` })), { axis, fmt: pct, max: 1, color: 'var(--k3)' })}</div></div>`;
}
function outcomesHtml(o, L) {
  const O = o.overall;
  const rate = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
  const row = (g) => `<tr><td>${esc(g.name)}</td><td class="num">${g.jobs}</td><td class="num">${rate(g.successRate)}</td><td class="num">${g.checked ? `${g.checkFails}` : '–'}</td><td class="num">${g.retries}</td><td class="num">${g.medianMinutes == null ? '–' : dur(g.medianMinutes * 60000)}</td><td class="num">${money(g.costUsd)}</td><td class="num"><b>${g.costPerSuccess == null ? '–' : money(g.costPerSuccess)}</b></td></tr>`;
  const table = (rows, first) => rows.length ? `<table class="ps otab"><thead><tr><th>${first}</th><th class="num">Jobs</th><th class="num">Success</th><th class="num">Check fails</th><th class="num">Retries</th><th class="num">Median time</th><th class="num">Cost</th><th class="num">Per success</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table>` : '<div class="hint">No finished jobs yet.</div>';
  return `<div class="cards" style="margin-top:12px"><div class="card wide"><h3>${ic('check')} Cost per successful job · last ${o.days} days</h3>
    <div class="ostats"><div><div class="big">${O.costPerSuccess == null ? '–' : money(O.costPerSuccess)}</div><div class="hint">per successful job</div></div><div><div class="big">${rate(O.successRate)}</div><div class="hint">${O.succeeded} of ${O.jobs} jobs succeeded</div></div><div><div class="big">${O.costPerJob == null ? '–' : money(O.costPerJob)}</div><div class="hint">per job, any outcome</div></div><div><div class="big">${O.checkFails}</div><div class="hint">check failures · ${O.retries} retries</div></div>${L.dailyCap ? `<div><div class="big">${money(L.today)}</div><div class="hint">today, of ${money(L.dailyCap)} limit</div></div>` : ''}</div>
    <div class="hint" style="margin:6px 0 10px">A success is a job that ended done, with its checks passing, not rated down, not undone and not followed up within two hours. Failed and reworked jobs still cost money, which is why cost per success is the number to watch.</div>
    ${trendHtml(o.trend || [])}
    <div class="label">By lead</div>${table(o.byLead, 'Lead')}
    ${o.byProject.length ? `<div class="label" style="margin-top:12px">By project</div>${table(o.byProject, 'Project')}` : ''}
    ${o.estimates && o.estimates.rows.length ? `<div class="label" style="margin-top:12px">Plans against what they cost${o.estimates.ratio != null ? ` · finished plans ended at a median of <b>${o.estimates.ratio}×</b> their estimate (${o.estimates.n} plans)` : ''}</div>${o.estimates.rows.map((r) => { const x = r.estimateUsd ? r.actualUsd / r.estimateUsd : 0; return `<div class="li" data-act="openJob" data-id="${r.id}"><span class="hint mono">#${r.n}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.title)}</span><span class="hint">estimated ${money(r.estimateUsd)} · spent <b style="color:${x > 1.3 ? 'var(--fail)' : 'inherit'}">${money(r.actualUsd)}</b> · ${x.toFixed(1)}×${x > 1.3 ? ' over' : ''}</span></div>`; }).join('')}` : ''}
    ${o.failing.length ? `<div class="label" style="margin-top:12px">Recent jobs that didn't succeed</div>${o.failing.map((t) => `<div class="li" data-act="openJob" data-id="${t.id}"><span class="hint mono">#${t.n}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.title)}</span><span class="hint">${esc(t.why)} · ${money(t.costUsd)}</span></div>`).join('')}` : ''}</div></div>`;
}
APPS.usage = {
  mount(root) { root.innerHTML = `<div class="app"><div class="toolbar"><h1>Usage</h1><span class="hint">Plan limits as Anthropic reports them on every agent run, and office spend.</span><span class="sp"></span><button class="btn sm" data-act="limRefresh">Refresh</button></div><div class="page" id="usBody"></div></div>`; S.usKey = null; },
  update() {
    if (!S.spend || Date.now() - S.spend.at > 60000) { S.spend = { at: Date.now(), data: S.spend && S.spend.data }; api('GET', '/api/spend').then((d) => { S.spend = { at: Date.now(), data: d }; S.usKey = null; dirty(); }).catch(() => {}); }
    const L = S.limits || { windows: {} };
    if (!S.outc || Date.now() - S.outc.at > 60000) { S.outc = { at: Date.now(), data: S.outc && S.outc.data }; api('GET', '/api/outcomes?days=30').then((d) => { S.outc = { at: Date.now(), data: d }; S.usKey = null; dirty(); }).catch(() => {}); }
    const key = `${L.updatedAt}|${L.probing}|${!!L.hold}|${S.spend.data ? S.spend.at : 0}|${S.outc.data ? S.outc.at : 0}|${Math.floor(Date.now() / 30000)}`;
    if (key === S.usKey) return;
    S.usKey = key;
    const wins = Object.entries(L.windows || {}).sort(([a], [b]) => (a === 'five_hour' ? -1 : b === 'five_hour' ? 1 : a.localeCompare(b)));
    const names = { five_hour: '5-hour window', seven_day: 'Weekly', seven_day_opus: 'Weekly · Opus', seven_day_sonnet: 'Weekly · Sonnet' };
    let html = `<div class="hint" style="margin-bottom:12px">Claude ${L.plan ? esc(L.plan) : ''} plan · updated ${L.updatedAt ? ago(L.updatedAt) : 'never'}. New work pauses at ${pct(L.pauseAt || 0.85)} and asks you whether to continue.${L.hold ? ' <b style="color:var(--fail)">Paused now.</b> <button class="btn pri sm" data-act="limContinue">Continue anyway</button>' : ''}</div><div class="cards">`;
    for (const [k, w] of wins) {
      const u = live(w), e = w.est || {};
      html += `<div class="card"><h3>${esc(names[k] || k)}</h3><div class="big">${pct(u)}</div><div class="wbar"><i style="width:${Math.min(100, u * 100)}%;background:${meterColor(u)}"></i></div>
        ${w.resetsAt && w.resetsAt > Date.now() ? burnChart(e.curve, w, e, k === 'five_hour' ? 5 * 3600000 : 7 * 86400000, L.pauseAt || 0.85) : ''}
        <div class="hint">${w.resetsAt ? (w.resetsAt < Date.now() ? 'has reset since the last reading' : `resets ${whenAt(w.resetsAt)} (in ${dur(w.resetsAt - Date.now())})`) : ''}</div>
        ${e.hitsAt ? (e.hitsAt < (w.resetsAt || Infinity) ? `<div style="color:var(--fail);margin-top:6px">At the last hour's pace (${pctFine(e.perHour)}/h) you'd hit it around <b>${whenAt(e.hitsAt)}</b>.</div>` : `<div class="hint" style="margin-top:6px">At the last hour's pace (${pctFine(e.perHour)}/h) you won't reach it before the reset.</div>`) : ''}
        ${e.fullUsd ? `<div style="margin-top:8px">Whole window ≈ <b>${money(e.fullUsd)}</b> of office work${e.fullTokens ? ` · ≈ <b>${tokens(e.fullTokens)}</b> tokens` : ''}<br>Left ≈ <b>${money(e.remainingUsd)}</b></div>` : `<div class="hint" style="margin-top:8px">Window size: still learning (${money(e.calibratedOnUsd || 0)} of office spend seen; needs $1 and 3 points of movement).</div>`}</div>`;
    }
    html += '</div>';
    const sp = S.spend.data;
    if (sp) {
      const hb = (rows) => { const mx = Math.max(0.01, ...rows.map((r) => r.usd)); return rows.map((r) => `<div class="hbar"><span class="n">${esc(r.label || r.key)}</span><span class="t" data-tip="${esc(r.label || r.key)}: ${money(r.usd)}"><i style="width:${(r.usd / mx) * 100}%"></i></span><span class="v">${money(r.usd)}</span></div>`).join(''); };
      const teamLabel = (r) => (r.key === S.root ? 'Dispatcher (routing)' : `${r.label}'s team`);
      // The teams that spent in these 14 days, biggest first; past seven they fold into "other" so colours stay distinct.
      const seen = {};
      for (const d of sp.days) for (const [k, v] of Object.entries(d.teams || {})) seen[k] = (seen[k] || 0) + v;
      const ranked = Object.keys(seen).sort((x, y) => seen[y] - seen[x]);
      const shown = ranked.slice(0, 7), folded = ranked.slice(7);
      const keys = shown.map((k, i) => ({ key: k, color: K_COLORS[i], label: teamLabel(sp.teams.find((r) => r.key === k) || { key: k, label: k }) }));
      if (folded.length) keys.push({ key: '~other', color: 'var(--queue)', label: 'other teams' });
      if (!keys.length) keys.push({ key: '~none', color: 'var(--k1)', label: 'spend' });
      const cols = sp.days.map((d) => ({ label: dayLabel(d.day), parts: { ...(d.teams || {}), '~other': folded.reduce((x, k) => x + ((d.teams || {})[k] || 0), 0) } }));
      html += `<div class="cards" style="margin-top:12px"><div class="card" style="grid-column:span 2"><h3>Office spend by team · last 14 days · ${money(sp.days.reduce((x, d) => x + d.usd, 0))}</h3>
        ${colChart(cols, keys, { last: true, axis: [dayLabel(sp.days[0].day, { month: 'short', day: 'numeric' }), dayLabel(sp.days[7].day, { month: 'short', day: 'numeric' }), 'today'] })}</div>
        <div class="card"><h3>By team</h3>${hb(sp.teams.map((r) => ({ ...r, label: teamLabel(r) })))}</div>
        <div class="card"><h3>By model</h3>${hb(sp.models)}</div>
        ${sp.calendar ? `<div class="card wide"><h3>Activity · last 26 weeks</h3>${calendarHeat(sp.calendar)}</div>` : ''}</div>`;
    }
    if (S.outc.data) html += outcomesHtml(S.outc.data, L);
    html += `<div class="hint" style="margin-top:14px;max-width:820px">Anthropic reports limits as percentages, not tokens; the window size is estimated from how far the bar moves while the office spends. Other Claude use moves the same bars, so estimates lean low. Dollars are API-equivalent prices, covered by your plan.</div>`;
    $('#usBody').innerHTML = html;
  },
};
