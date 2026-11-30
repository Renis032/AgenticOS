'use strict';
// Today and Needs you: what waits, what runs, what finished, lessons to review.
// ================================================================ app: Today (what needs you, what is running, what finished, where projects stand)
// Today's extras: what happened lately, what jobs cost day by day, and what is worth doing next.
function activityFeed(tickets) {
  const since = Date.now() - 2 * 86400000;
  const rows = [];
  for (const t of tickets) for (const e of t.thread) {
    if (e.t < since) continue;
    const by = e.from && e.from !== 'user' && e.from !== 'system' && e.from !== 'script' ? who(e.from) : null;
    let text = null;
    if (e.kind === 'user') text = `You started <b>#${t.n}</b>`;
    else if (e.kind === 'followup' || e.kind === 'reply') text = `You replied on <b>#${t.n}</b>`;
    else if (e.kind === 'answer' && by) text = `${esc(by)} answered <b>#${t.n}</b>${t.changes && t.changes.length ? ` · ${t.changes.length} file${t.changes.length === 1 ? '' : 's'} changed` : ''}${t.costUsd ? ` · ${money(t.costUsd)}` : ''}`;
    else if (e.kind === 'plan' && by) text = `${esc(by)} proposed a plan on <b>#${t.n}</b> · ${money(e.estimateUsd)}`;
    else if (e.kind === 'plandecision') text = `Plan ${/reject/i.test(e.text || '') ? 'rejected' : 'approved'} on <b>#${t.n}</b>`;
    else if (e.kind === 'question' && by) text = `${esc(by)} asked you something on <b>#${t.n}</b>`;
    if (text) rows.push({ t: e.t, id: t.id, text, title: t.title });
  }
  rows.sort((a, b) => b.t - a.t);
  if (!rows.length) return '<div class="hint">Nothing in the last two days. Start a job and it shows up here.</div>';
  return rows.slice(0, 10).map((r) => `<div class="li" data-act="openJob" data-id="${r.id}"><span class="hint mono" style="width:92px;flex:none">${new Date(r.t).toDateString() === new Date().toDateString() ? clock(r.t) : `${new Date(r.t).toLocaleDateString(undefined, { weekday: 'short' })} ${clock(r.t)}`}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(r.title)}">${r.text} <span class="hint">${esc(short(r.title, 60))}</span></span></div>`).join('');
}
function spendChart(tickets) {
  const days = 14, dayMs = 86400000, start = new Date(); start.setHours(0, 0, 0, 0);
  const sums = Array(days).fill(0);
  for (const t of tickets) {
    const at = t.closedAt || t.createdAt; const k = days - 1 - Math.floor((start.getTime() + dayMs - at) / dayMs);
    if (k >= 0 && k < days) sums[k] += t.costUsd || 0;
  }
  const max = Math.max(...sums), week = sums.slice(-7).reduce((a, b) => a + b, 0);
  if (!max) return '';
  const labels = sums.map((_, i) => new Date(start.getTime() - (days - 1 - i) * dayMs).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }));
  return `<div class="spark">${sparkBars(sums, labels, { label: 'Job costs over the last 14 days' })}<span class="hint">last 14 days · <b>${money(week)}</b> this week</span></div>`;
}
function suggestions(tickets, finished) {
  const out = [];
  const stale = (S.board || []).filter((c) => c.handoff && c.handoff.updated && Date.now() - new Date(c.handoff.updated).getTime() > 7 * 86400000).slice(0, 2);
  for (const c of stale) out.push(`<div class="li" data-act="boardContinue" data-name="${esc(c.name)}" data-lead="${esc(c.lead)}">${ic('projects')}<span style="flex:1"><b>${esc(c.name)}</b> hasn't moved since ${esc(agoDay(c.handoff.updated))}</span><span class="hint">continue</span></div>`);
  const failed = tickets.filter((t) => ['failed', 'interrupted'].includes(t.status) && t.closedAt > Date.now() - 3 * 86400000).slice(0, 2);
  for (const t of failed) out.push(`<div class="li" data-act="openJob" data-id="${t.id}">${ic('reload')}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Retry <b>#${t.n}</b> ${esc(short(t.title, 50))}</span><span class="hint">${esc(t.status)}</span></div>`);
  const unrated = tickets.filter((t) => t.status === 'done' && t.answer && rateAsked(t) && t.closedAt > Date.now() - 7 * 86400000);
  if (unrated.length) out.push(`<div class="li" data-act="openJob" data-id="${unrated[0].id}">${ic('check')}<span style="flex:1">Rate ${unrated.length} recent answer${unrated.length === 1 ? '' : 's'}: it teaches your team what you like</span><a class="hint" data-act="rateSkipAll" title="Stop asking about these answers">clear</a><span class="hint">rate</span></div>`);
  if (!tickets.length) out.push(`<div class="li" data-act="tour">${ic('info')}<span style="flex:1">New here? Take the 1-minute tour</span><span class="hint">start</span></div>`);
  return out.length ? out.join('') : '<div class="hint">Nothing to suggest. You\'re all caught up.</div>';
}
// Getting set up: a short checklist on Today that ticks itself off and goes away once done (or dismissed).
function setupChecklist(tickets) {
  if (pref('setupHidden', '0') === '1') return '';
  const steps = [
    { done: S.projects.some((p) => p.department && p.department !== S.root), label: 'Tell the office about your projects', hint: 'so jobs go straight to the right lead', act: 'data-act="app" data-app="settings"', cta: 'Teams & roles' },
    { done: tickets.length > 0, label: 'Start your first job', hint: 'a safe first one is ready: the team reads a project and reports back, changing nothing', act: 'data-act="firstJob"', cta: 'Try it' },
    { done: tickets.some((t) => t.rating), label: 'Rate an answer', hint: 'it teaches your team what you like', act: (() => { const t = tickets.find((x) => x.status === 'done' && x.answer); return t ? `data-act="openJob" data-id="${t.id}"` : 'data-act="app" data-app="jobs"'; })(), cta: 'Rate' },
    { done: !!(S.tg && S.tg.linked), label: 'Connect Telegram', hint: 'approve plans from your phone', act: 'data-act="prefs" data-sec="notifications"', cta: 'Connect', skip: S.tg && S.tg.unavailable },
    { done: pref('toured', '0') === '1', label: 'Take the 1-minute tour', hint: 'where everything is', act: 'data-act="tour"', cta: 'Start' },
  ].filter((x) => !x.skip);
  const left = steps.filter((x) => !x.done).length;
  if (!left) return '';
  return `<div class="card wide setup"><h3>${ic('check')} Getting set up <span class="hint">${steps.length - left} of ${steps.length} done</span><span style="flex:1"></span><a class="hint" data-act="setupHide">hide</a></h3>
    <div class="sbar"><i style="width:${Math.round(((steps.length - left) / steps.length) * 100)}%"></i></div>
    ${steps.map((x) => `<div class="li ${x.done ? 'done' : ''}" ${x.done ? '' : x.act}><span class="ck">${x.done ? '✓' : ''}</span><span style="flex:1"><b>${esc(x.label)}</b> <span class="hint">${esc(x.hint)}</span></span>${x.done ? '' : `<span class="hint">${esc(x.cta)}</span>`}</div>`).join('')}</div>`;
}
// Lessons the agents wrote after a job went wrong, waiting for the user (lib/lessons.js): keep, edit or drop each.
function lessonDrafts() {
  const hid = S.hiddenDrafts || new Set();
  return Object.values(S.agents).flatMap((a) => (a.lessonDrafts || []).filter((l) => !hid.has(l.id)).map((l) => ({ a, l }))).sort((x, y) => y.l.t - x.l.t);
}
// Changes whenever the review cards must redraw; the apps that show them put it in their render key.
function lessonKey() { return JSON.stringify([lessonDrafts().map((x) => [x.l.id, x.l.text, (x.l.chat || []).length]), S.lessonEdit, S.lessonChat, S.lessonBusy && S.lessonBusy.lid]); }
function lessonRedraw() { S.tdKey = null; S.memKey = null; S.nyKey = null; dirty(); }
// Don't redraw over a lesson being edited or a message being typed to its lead.
function lessonTyping() { const el = document.activeElement; return !!(el && ((el.classList.contains('lrin') && S.lessonEdit) || (el.classList.contains('lcin') && el.value))); }
function lessonChatHtml(a, l) {
  const busy = S.lessonBusy && S.lessonBusy.lid === l.id;
  const msgs = [...(l.chat || []), ...(busy ? [{ from: 'user', text: S.lessonBusy.text }] : [])];
  const open = S.lessonChat === l.id || busy;
  if (!msgs.length && !open) return '';
  return `<div class="lchat">${msgs.map((m) => `<div class="lm ${m.from}"><b>${m.from === 'user' ? 'You' : esc(a.persona)}</b> ${esc(m.text)}</div>`).join('')}
    ${busy ? `<div class="lm agent"><b>${esc(a.persona)}</b> <span class="dots"><i></i><i></i><i></i></span></div>` : ''}
    ${l.original ? `<div class="hint">First draft: ${esc(l.original)}</div>` : ''}
    ${open ? `<div class="row lcrow"><input id="lc-${l.id}" class="in lcin" maxlength="1500" placeholder="Explain what you mean; ${esc(a.persona)} answers and rewrites the lesson" data-id="${a.id}" data-lid="${l.id}" aria-label="Message to ${esc(a.persona)} about this lesson" ${busy ? 'disabled' : ''}><button class="btn sm pri" data-act="lessonSay" data-id="${a.id}" data-lid="${l.id}" ${busy ? 'disabled' : ''}>Send</button></div>` : ''}</div>`;
}
function lessonReviewHtml(list, wide) {
  if (!list.length) return '';
  return `<div class="card ${wide ? 'wide' : ''} lreview"><h3>${ic('memory')} Lessons to review <span class="pill s-ask">${list.length}</span></h3><div class="hint">Written by the leads after a job went wrong. They reach the agents only once you keep them.</div>
    ${list.map(({ a, l }) => `<div class="lr"><div class="lh"><b>${esc(a.persona)}</b> <span class="hint">${l.ticketN ? `after <a data-act="openJobN" data-n="${l.ticketN}">#${l.ticketN}</a> · ` : ''}${ago(l.t)}</span></div>
      ${S.lessonEdit === l.id ? `<input id="lr-${l.id}" class="in lrin" maxlength="220" value="${esc(l.text)}" data-id="${a.id}" data-lid="${l.id}" aria-label="Lesson text">` : `<div class="lt">${esc(l.text)}</div>`}
      ${l.reason || l.trigger ? `<div class="hint lwhy">${l.trigger ? `<b>Asked because</b> ${esc(l.trigger)}.` : ''}${l.reason ? ` <b>${esc(a.persona)}'s reasoning:</b> ${esc(l.reason)}` : ''}</div>` : ''}
      <div class="row"><button class="btn sm pri" data-act="lessonKeep" data-id="${a.id}" data-lid="${l.id}">${S.lessonEdit === l.id ? 'Keep as edited' : 'Keep'}</button>${S.lessonEdit === l.id ? '' : `<button class="btn sm" data-act="lessonEdit" data-lid="${l.id}">Edit</button>`}<button class="btn sm" data-act="lessonChat" data-lid="${l.id}" title="Explain your idea to ${esc(a.persona)} instead of only keeping or dropping it">${ic('messages')} Discuss</button><button class="btn sm danger" data-act="lessonDrop" data-id="${a.id}" data-lid="${l.id}">Drop</button></div>${lessonChatHtml(a, l)}</div>`).join('')}</div>`;
}
// What a job that needs the user is waiting for, in a few words.
const needWhy = (t) => (t.status === 'interrupted' ? 'interrupted · resume' : wsToReview(t) ? 'changes to apply' : t.stuck ? `${t.stuck.persona} looks stuck` : t.waiting ? 'a question' : t.plan && t.plan.status === 'pending' ? `a plan · ${money(t.plan.estimateUsd)}${ticketShare(t.plan.estimateUsd) ? ` · ${ticketShare(t.plan.estimateUsd).replace(/^≈ /, '').split(' · ')[0]}` : ''}` : pendingCmd(t) ? 'a command to run' : 'budget stop');
APPS.today = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="toolbar"><h1>Today</h1><span class="hint" id="tdHint"></span><span class="sp"></span><button class="btn sm" data-act="report" data-tip="What the team did, ready to send to a client or manager">${ic('file')} Share a report</button><button class="btn sm" data-act="app" data-app="newjob">${ic('newjob')} New job</button></div><div class="page" id="tdBody"></div></div>`;
    loadBoard().then(() => { if (S.app === 'today') { S.tdKey = null; APPS.today.update(); } });
    if (!S.tg) api('GET', '/api/telegram').then((r) => { S.tg = r; S.tdKey = null; if (S.app === 'today') APPS.today.update(); }).catch(() => { S.tg = { unavailable: true }; });
    api('GET', '/api/skill-proposals').then((l) => { S.tdProps = l.filter((x) => x.status === 'pending'); S.tdKey = null; if (S.app === 'today') APPS.today.update(); }).catch(() => {});
    S.tdKey = null;
  },
  update() {
    const tickets = Object.values(S.tickets).filter((t) => !t.archived);
    const day = Date.now() - 86400000;
    const need = tickets.filter(needsYou);
    const busy = Object.values(S.agents).filter((a) => agentJob(a) && (ACTIVE.includes(a.status) || (a.resident && a.current)));
    const finished = tickets.filter((t) => t.closedAt && t.closedAt > day && ['done', 'failed', 'interrupted'].includes(t.status)).sort((a, b) => b.closedAt - a.closedAt);
    const spentToday = tickets.filter((t) => (t.closedAt || t.updatedAt || t.createdAt) > day).reduce((s2, t) => s2 + (t.costUsd || 0), 0);
    const projects = (S.board || []).filter((c) => c.handoff).slice(0, 4);
    const props = S.tdProps || [];
    const R = S.restart || {};
    const key = JSON.stringify([need.map((t) => t.id + t.thread.length), busy.map((a) => a.id + (S.live[a.id] || {}).t), finished.map((t) => t.id), projects.length, props.length, R.codeChanged, Math.floor(Date.now() / 30000), tickets.length, tickets.filter((t) => t.rating).length, !!(S.tg && S.tg.linked), pref('toured', '0'), pref('setupHidden', '0'), lessonKey(), pref('askRate', '1'), (prefObj('rateSkip') || []).length]);
    if (key === S.tdKey) return;
    if (lessonTyping()) return; // don't wipe an edit in progress
    S.tdKey = key;
    const h = new Date().getHours();
    $('#tdHint').textContent = `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`;
    const jobLink = (t, extra) => `<div class="li" data-act="openJob" data-id="${t.id}"><span class="hint mono">#${t.n}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.title)}</span>${extra || ''}</div>`;
    const why = needWhy;
    const meters = ['five_hour', 'seven_day'].map((k) => { const w = windowOf(k); if (!w) return ''; const u = live(w); return `<div class="hbar"><span class="n">${k === 'five_hour' ? '5-hour window' : 'This week'}</span><span class="t"><i style="width:${Math.min(100, u * 100)}%;background:${meterColor(u)}"></i></span><span class="v">${pct(u)}</span></div>`; }).join('');
    $('#tdBody').innerHTML = `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(360px,1fr))">${setupChecklist(tickets)}${lessonReviewHtml(lessonDrafts(), true)}
      <div class="card"><h3>${ic('bell')} Needs you ${need.length ? `<span class="pill s-ask">${need.length}</span>` : ''}</h3>${need.length ? need.map((t) => jobLink(t, `<span class="hint">${why(t)}</span>`) + (t.waiting ? qoptsHtml(t.waiting, t.id) : '')).join('') : '<div class="hint">Nothing is waiting for you.</div>'}
        ${props.length ? `<div class="li" data-act="app" data-app="skills">${ic('skills')}<span style="flex:1">${props.length} skill proposal${props.length === 1 ? '' : 's'} from your agents</span><span class="hint">review</span></div>` : ''}
        ${R.codeChanged ? `<div class="li" data-act="restartIdle">${ic('reload')}<span style="flex:1">An update is ready</span><span class="hint">restart when idle</span></div>` : ''}</div>
      <div class="card"><h3>${ic('processes')} Working now</h3>${busy.length ? busy.map((a) => { const t = agentJob(a); const L = S.live[a.id] || {}; return `<div class="li" data-act="openJob" data-id="${t.id}"><span class="dots"><i></i><i></i><i></i></span><b>${esc(a.persona)}</b><span class="hint" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">#${t.n} · ${esc(L.thought || a.progress || 'working')}</span></div>`; }).join('') : '<div class="hint">Nobody is working right now.</div>'}</div>
      <div class="card"><h3>${ic('check')} Finished in the last 24 hours</h3>${finished.length ? finished.slice(0, 8).map((t) => jobLink(t, `${pill(t.status)}<span class="hint">${ago(t.closedAt)}</span>`) + (t.answer ? `<div class="hint" style="margin:-4px 0 6px 12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(short(plainText(t.answer), 140))}</div>` : '')).join('') : '<div class="hint">No jobs finished today.</div>'}</div>
      <div class="card"><h3>${ic('projects')} Projects</h3>${projects.length ? projects.map((c) => { const next = nextSteps(c.handoff.state); return `<div class="li" data-act="boardContinue" data-name="${esc(c.name)}" data-lead="${esc(c.lead)}" title="Continue ${esc(c.name)}"><b>${esc(c.name)}</b><span class="hint" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${next.length ? 'next: ' + esc(next[0]) : 'updated ' + esc(c.handoff.updated ? agoDay(c.handoff.updated) : '?')}</span><span class="hint">continue</span></div>`; }).join('') + '<div class="hint" style="margin-top:6px"><a data-act="app" data-app="projects">All projects</a></div>' : '<div class="hint">No project handoffs yet. They appear after a job on a personal project.</div>'}</div>
      <div class="card"><h3>${ic('usage')} Usage</h3>${meters || '<div class="hint">No usage data yet.</div>'}<div class="hint" style="margin-top:6px">Jobs in the last 24 hours: <b>${money(spentToday)}</b> at API prices · <a data-act="app" data-app="usage">details</a></div>${spendChart(tickets)}</div>
      <div class="card"><h3>${ic('recos')} Suggested next</h3>${suggestions(tickets, finished)}</div>
      <div class="card wide"><h3>${ic('processes')} Activity</h3>${activityFeed(tickets)}</div>
    </div>`;
  },
};

// ================================================================ app: Needs you
// Everything waiting on the user in one place: lessons to review (and talk over with their lead), plans, questions,
// commands and edit access to approve, budget stops, changes to apply, and skill proposals. The sidebar badge counts them.
function needsCount() {
  return Object.values(S.tickets).filter((t) => !t.archived && needsYou(t)).length + lessonDrafts().length + (S.skPending || 0) + (S.restart && S.restart.codeChanged ? 1 : 0);
}
APPS.inbox = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="toolbar"><h1>Needs you</h1><span class="hint">Approvals, questions and lessons waiting for you.</span></div><div class="page" id="nyBody"></div></div>`;
    S.nyKey = null;
  },
  update() {
    const need = Object.values(S.tickets).filter((t) => !t.archived && needsYou(t)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const R = S.restart || {};
    const key = JSON.stringify([need.map((t) => t.id + needWhy(t) + t.thread.length), lessonKey(), S.skPending, R.codeChanged]);
    if (key === S.nyKey || lessonTyping()) return;
    S.nyKey = key;
    const jobs = need.map((t) => `<div class="li" data-act="openJob" data-id="${t.id}"><span class="hint mono">#${t.n}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.title)}</span><span class="pill s-ask">${esc(needWhy(t))}</span></div>` + (t.waiting ? qoptsHtml(t.waiting, t.id) : '')).join('');
    const other = (S.skPending ? `<div class="li" data-act="app" data-app="skills">${ic('skills')}<span style="flex:1">${S.skPending} skill proposal${S.skPending === 1 ? '' : 's'} to approve or reject</span><span class="hint">review</span></div>` : '')
      + (R.codeChanged ? `<div class="li" data-act="restartIdle">${ic('reload')}<span style="flex:1">An update is ready</span><span class="hint">restart when idle</span></div>` : '');
    const lessons = lessonReviewHtml(lessonDrafts(), true);
    $('#nyBody').innerHTML = !jobs && !other && !lessons ? `<div class="empty">${ic('check')}<div style="margin-top:8px">Nothing is waiting for you.</div></div>`
      : `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(360px,1fr))">
        ${jobs || other ? `<div class="card wide"><h3>${ic('bell')} Jobs and approvals ${need.length ? `<span class="pill s-ask">${need.length}</span>` : ''}</h3>${jobs}${other}</div>` : ''}${lessons}</div>`;
  },
};
// A notification for anything newly waiting on the user that the server didn't already announce (changes to apply,
// an interrupted job). Questions, plans, commands, access, lessons and skill proposals notify from the server.
let needSeen = null;
setInterval(() => {
  if (!Object.keys(S.tickets).length) return;
  const now = new Set(Object.values(S.tickets).filter((t) => !t.archived && needsYou(t)).map((t) => t.id));
  if (needSeen) for (const id of now) {
    if (needSeen.has(id)) continue;
    const t = S.tickets[id];
    if (!S.notes.some((n) => n.ticketId === id && Date.now() - n.t < 15000)) notify('question', `Job #${t.n} needs you`, needWhy(t), id);
  }
  needSeen = now;
}, 4000);
