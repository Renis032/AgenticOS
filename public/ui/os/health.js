'use strict';
// Review and Health: the review page, reliability, the decision record and the agent eval.
// ================================================================ app: Health
// ================================================================ app: Review
// The review page (public/review.html) inside the window rather than a separate one. It takes the window's theme
// colours and font, and its "open in Agentic OS" link opens the job here.
const REVIEW_VARS = ['--bg', '--panel', '--panel2', '--panel3', '--line', '--line2', '--text', '--muted', '--faint', '--accent', '--run', '--deleg', '--done', '--fail', '--stop', '--code', '--sel', '--mono'];
function reviewTheme() {
  const f = $('#rvFrame'), doc = f && f.contentDocument;
  if (!doc || !doc.body) return;
  const cs = getComputedStyle(document.documentElement), bs = getComputedStyle(document.body);
  for (const v of REVIEW_VARS) { const x = cs.getPropertyValue(v).trim(); if (x) doc.documentElement.style.setProperty(v, x); }
  doc.body.style.fontFamily = bs.fontFamily;
  S.rvTheme = themeStamp();
}
const themeStamp = () => { const cs = getComputedStyle(document.documentElement); return cs.getPropertyValue('--bg') + cs.getPropertyValue('--accent') + cs.getPropertyValue('--text'); };
window.openJobFromReview = (id) => { if (S.tickets[id]) { S.job = id; S.jtab = 'thread'; openApp('jobs'); } };
APPS.review = {
  mount(root) {
    root.innerHTML = `<div class="app"><iframe id="rvFrame" title="Review" src="/review${S.rvJob ? '#' + encodeURIComponent(S.rvJob) : ''}" style="flex:1;width:100%;height:100%;border:0;background:var(--bg)"></iframe></div>`;
    S.rvJob = null;
    $('#rvFrame').onload = reviewTheme;
  },
  update() {
    if (S.rvTheme !== themeStamp()) reviewTheme();
  },
};
APPS.health = {
  mount(root) { root.innerHTML = `<div class="app"><div class="toolbar"><h1>Health</h1><span class="hint" id="hSub"></span><span class="sp"></span><button class="btn sm" data-act="healthRefresh">Refresh</button><button class="btn pri sm" data-act="selftest">Run self-test</button></div><div class="page" id="hBody"></div></div>`; S.hKey = null; S.evals = null; refreshHealth(); },
  update() {
    const h = S.health;
    if (!h) return;
    const st = S.selftest || h.selftest;
    if (!S.evals) { S.evals = 'loading'; api('GET', '/api/evals').then((e) => { S.evals = e; S.hKey = null; dirty(); }).catch(() => { S.evals = { runs: [] }; }); }
    const ev = S.evals === 'loading' ? null : S.evals;
    if (!S.opsAt || Date.now() - S.opsAt > 15000) { S.opsAt = Date.now(); api('GET', '/api/ops').then((o) => { S.ops = o; S.hKey = null; dirty(); }).catch(() => {}); }
    const key = `${JSON.stringify(S.ops || '').length}|${JSON.stringify(h).length}|${st ? st.status + st.steps.length : ''}|${ev ? ev.runs.length + '' + !!ev.running : ''}|${hwLast ? hwLast.at : ''}`;
    if (key === S.hKey) return;
    S.hKey = key;
    $('#hSub').textContent = { ok: 'Everything looks fine.', warn: 'Working, with a few things to look at.', bad: 'Something needs attention.' }[h.level];
    const lg = h.login;
    const loginTxt = !lg ? 'Could not read the Claude login.' : lg.refreshExpiresAt ? (lg.refreshExpiresAt < Date.now() ? '<b style="color:var(--fail)">Expired.</b> Run <code>claude</code> and log in again.' : `Valid; renews automatically until ${new Date(lg.refreshExpiresAt).toLocaleDateString()}.`) : 'Logged in.';
    $('#hBody').innerHTML = `<div class="cards">${hardwareCardHtml()}
      <div class="card"><h3>System</h3><div class="kv" style="margin:0"><span>status <b><span class="dot ${h.level}"></span> ${esc(h.level)}</b></span><span>server up <b>${dur(Date.now() - h.server.startedAt)}</b></span><span>${esc(h.server.claude || '')}</span><span>node <b>${esc(h.server.node)}</b></span>${h.server.dataKb ? `<span>data <b>${(h.server.dataKb / 1024).toFixed(1)} MB</b></span>` : ''}</div><div class="hint" style="margin-top:8px">${loginTxt}<br>Desktop app only: the backend answers only this window and its own agents.</div></div>
      <div class="card"><h3>Self-test</h3>${st ? `<b>${st.status === 'running' ? 'Running…' : st.status === 'passed' ? '✅ Passed' : st.status === 'interrupted' ? 'Interrupted' : '❌ Failed'}</b> <span class="hint">${ago(st.startedAt)}${st.finishedAt ? ` · ${dur(st.finishedAt - st.startedAt)} · ${money(st.costUsd)}` : ''}</span>${st.steps.map((x) => `<div class="step"><span class="i">${x.ok ? '✅' : '❌'}</span><span>${esc(x.name)}${x.detail ? ` <span class="hint">· ${esc(x.detail)}</span>` : ''}</span></div>`).join('')}${st.ticketId && S.tickets[st.ticketId] ? `<a class="hint" data-act="openJob" data-id="${st.ticketId}">open the test job</a>` : ''}` : '<div class="hint">Sends one small job through routing, search, a child process, a question, an edit and undo. About $0.15.</div>'}</div>
      <div class="card"><h3>Leads</h3>${h.residents.map((r) => `<div class="rolerow"><div class="top"><span class="pill s-${r.status}">${esc(r.status)}</span><a data-act="sel2" data-id="${r.id}"><b>${esc(r.persona)}</b></a><span class="hint">${esc(r.model)}/${esc(r.effort)}${r.upSince ? ` · up ${dur(Date.now() - r.upSince)}` : ''}${r.restarts ? ` · ${r.restarts} restarts` : ''}</span></div>${r.id !== S.root ? `<div class="hint">session ${tokens(r.contextTokens)} / ${tokens(h.refresh.contextTokens)} tokens${r.needsRefresh ? ' · refreshes after its next job' : ''}</div><div class="bar"><i style="width:${Math.min(100, (r.contextTokens / h.refresh.contextTokens) * 100)}%"></i></div>` : '<div class="hint">fresh session every job</div>'}</div>`).join('')}</div>
      <div class="card"><h3>Office scripts</h3>${(h.scripts || []).length ? h.scripts.map((x) => `<div class="step"><span class="i">⚙</span><span><a data-act="sel2" data-id="${x.id}">${esc(x.who)}</a> ran ${x.runs}${x.nudges ? ` · ${x.nudges} shell command${x.nudges === 1 ? '' : 's'} redirected` : ''}</span></div>`).join('') : '<div class="hint">No scripts used yet.</div>'}</div>
      <div class="card"><h3>Problems · 48 hours</h3>${h.errors.length ? h.errors.slice(0, 10).map((e) => `<div class="step"><span class="i">⚠️</span><span><a data-act="sel2" data-id="${e.id}">${esc(e.who)}</a> <span class="hint">${ago(e.t)}</span><br><span class="hint">${esc(short(e.text, 200))}</span></span></div>`).join('') : '<div class="hint">None.</div>'}${h.failed.length ? `<div class="label" style="margin-top:10px">Not completed · 7 days</div>${h.failed.map((x) => `<div class="hint">${esc(x.who)} · #${x.n || '?'} ${esc(short(x.title || '', 50))} · ${esc(x.outcome)} · ${ago(x.t)}</div>`).join('')}` : ''}</div>
      </div>${opsCard(S.ops)}${learningCard()}${evalCard(ev)}<div class="card" style="margin-top:12px"><h3>Server log</h3><pre style="max-height:320px">${esc(h.logTail || '(empty)')}</pre></div>`;
  },
};

// Reliability and the record of decisions (/api/ops).
function opsCard(o) {
  if (!o) return `<div class="card" style="margin-top:12px"><h3>Reliability</h3>${skel(3)}</div>`;
  const b = o.breaker, st = { closed: 'Working normally', open: 'Paused: the AI service looks down', testing: 'Testing whether the service is back' }[b.state];
  const r = o.retrieval, A = o.audit;
  return `<div class="card" style="margin-top:12px"><h3>Reliability</h3><div class="kv" style="margin:0"><span>AI service <b>${esc(st)}</b></span><span>recent failures <b>${b.recentFailures}</b></span><span>jobs at once <b>${o.maxLeadJobs || 'no limit'}</b></span><span>knowledge search <b>${r.engine === 'hybrid' ? `words and meaning · ${r.embedded} passages` : 'words'}</b></span></div>${b.why ? `<div class="hint">${esc(b.why)}</div>` : ''}
    <h3 style="margin-top:12px">Decisions</h3><div class="hint">${A.entries} recorded · ${A.ok ? 'record intact' : `<b style="color:var(--fail)">record altered at entry ${A.brokenAt}</b>`}</div>${A.recent.slice(0, 12).map((e) => `<div class="step"><span class="i">${e.actor === 'user' ? '✓' : '⚙'}</span><span>${esc(e.action)}${e.job ? ` · #${e.job}` : ''} <span class="hint">${esc(short(e.detail, 90))} · ${ago(e.t)}</span></span></div>`).join('')}</div>`;
}

// The agent eval over time (lib/evals.js): one column per run, one row per behaviour. ✓/✗ carry the result, so the
// colour is never the only signal; ◆ marks a run whose agent instructions changed since the run before.
function evalCard(ev) {
  if (!ev) return `<div class="card" style="margin-top:12px"><h3>Agent eval</h3>${skel(3)}</div>`;
  const runs = ev.runs.slice(-14);
  const every = ev.everyDays ? (ev.everyDays === 1 ? 'every day' : `every ${ev.everyDays} days`) + ' when the office has been idle for 20 minutes' : 'only when you run it';
  const head = `<h3>${ic('check')} Agent eval</h3><div class="evtop"><span class="hint">Real agents on ${esc((runs[runs.length - 1] || ev.running || {}).model || 'haiku')} in a throwaway office · runs ${every}.</span>${ev.running ? `<span class="hint"><span class="dots"><i></i><i></i><i></i></span> Running since ${ago(ev.running.startedAt)}…</span>` : '<button class="btn sm" data-act="evalRun">Run now</button>'}</div>`;
  if (!runs.length) return `<div class="card" style="margin-top:12px">${head}<div class="hint">No runs yet. Each run sends about five small jobs through the agents and checks they follow their instructions: reading big files in parts, using scripts, never committing, planning before a big team, saving project handoffs. A few cents each.</div></div>`;
  const names = [];
  for (const r of runs.slice().reverse()) for (const x of r.results || []) if (!names.includes(x.name)) names.push(x.name);
  const day = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
  const col = (r) => `<th title="${esc(new Date(r.t).toLocaleString())}${r.head ? ' · code ' + esc(r.head) : ''}${r.instructionsChanged ? ' · instructions changed since the run before' : ''} · ${money(r.cost || 0)}">${r.instructionsChanged ? '<span class="evchg">◆</span>' : ''}${day(r.t)}</th>`;
  const cell = (r, n) => {
    if (r.error) return `<td class="everr" title="Could not run: ${esc(r.error)}">!</td>`;
    const x = (r.results || []).find((y) => y.name === n);
    if (!x) return '<td class="evnone" title="Not checked in this run">·</td>';
    return x.pass ? '<td class="evok" title="Followed">✓</td>' : `<td class="evbad" title="Not followed${x.detail ? ': ' + esc(x.detail) : ''}">✗</td>`;
  };
  const last = runs[runs.length - 1];
  const total = runs.reduce((n, r) => n + (r.cost || 0), 0);
  const gate = last.gate === 'failed' ? `<div class="hint" style="color:var(--fail);margin:6px 0">The last change to the agents' instructions broke behaviour that used to pass.${ev.goodAt ? ` <button class="btn sm" data-act="evalRestore">Restore the last good instructions</button>` : ''}</div>` : '';
  const scored = runs.filter((r) => !r.error && r.total);
  const trend = scored.length > 1 ? `<div class="label" style="margin-top:8px">Share of behaviours followed, run by run</div>${lineChart(scored.map((r) => ({ label: day(r.t), v: r.passed / r.total, tip: `${new Date(r.t).toLocaleString()}: ${r.passed} of ${r.total} followed${r.instructionsChanged ? ' · instructions changed before this run' : ''}` })), { fmt: pct, max: 1, color: 'var(--k3)', axis: [day(scored[0].t), day(scored[scored.length - 1].t)] })}` : '';
  return `<div class="card" style="margin-top:12px">${head}${gate}${trend}<div style="overflow-x:auto;margin-top:10px"><table class="evgrid"><thead><tr><th class="evname"></th>${runs.map(col).join('')}</tr></thead><tbody>
    ${names.map((n) => `<tr><td class="evname">${esc(n)}</td>${runs.map((r) => cell(r, n)).join('')}</tr>`).join('')}
    <tr class="evsum"><td class="evname">followed</td>${runs.map((r) => `<td>${r.error ? '–' : `${r.passed}/${r.total}`}</td>`).join('')}</tr></tbody></table></div>
    <div class="hint" style="margin-top:8px">Last run ${ago(last.t)}${last.error ? ' could not run' : `: ${last.passed} of ${last.total} followed · ${money(last.cost || 0)} · ${dur(last.ms || 0)}`} · ${runs.length} runs shown cost ${money(total)}. ◆ = the agents' instructions changed since the run before. Change how often it runs in Preferences → Agents &amp; teams.</div></div>`;
}

// What the team learned, week by week: lessons you kept (lib/lessons.js). Dropped lessons leave no trace, so only
// kept ones and the ones still waiting for you are counted.
function learningCard() {
  const WEEKS = 12, WEEK = 7 * 86400000, now = Date.now();
  const kept = Array(WEEKS).fill(0);
  let total = 0, waiting = 0;
  for (const a of Object.values(S.agents)) {
    for (const l of a.lessons || []) { total++; const k = WEEKS - 1 - Math.floor((now - l.t) / WEEK); if (k >= 0 && k < WEEKS) kept[k]++; }
    waiting += (a.lessonDrafts || []).length;
  }
  if (!total) return '';  // nothing kept yet: lessons still waiting are on Today and in Needs you
  const wk = (i) => `week to ${new Date(now - (WEEKS - 1 - i) * WEEK).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  return `<div class="card" style="margin-top:12px"><h3>${ic('memory')} Lessons kept, by week</h3>${colChart(kept.map((v, i) => ({ label: wk(i), parts: { kept: v } })), [{ key: 'kept', label: 'kept', color: 'var(--k3)' }], { fmt: (v) => String(Math.round(v)), max: Math.max(4, 2 * Math.ceil(Math.max(...kept) / 2)), last: true, axis: [wk(0), 'this week'] })}
    <div class="hint" style="margin-top:8px">${total} lesson${total === 1 ? '' : 's'} in use across the team${waiting ? ` · <a data-act="app" data-app="inbox">${waiting} waiting for you</a>` : ''}. Lessons come from jobs that failed, were reworked, rated down or undone.</div></div>`;
}
