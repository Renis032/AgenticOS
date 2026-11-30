'use strict';
// The Jobs app: the job list, the conversation, banners, changes and timeline.
// ================================================================ app: Jobs
APPS.jobs = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="split jobs" id="jobsWrap"><div class="joblist">
        <div class="toolbar"><input class="in" id="jq" placeholder="Search jobs…" value="${esc(S.jq)}" style="flex:1"><button class="btn sm" id="jfBtn" data-act="jobFilters" title="Filter by state, project, lead, date and cost"></button><button class="btn pri sm" data-act="app" data-app="newjob">+ New</button></div>
        <div class="jfilters" id="jfilters"></div>
        <div class="scroll" style="flex:1" id="jlist"></div>
        <div class="toolbar" style="border-top:1px solid var(--line);border-bottom:0"><span class="hint" id="jcount"></span><span class="sp"></span><a id="jarch" data-act="toggleArch"></a></div></div>
      <section class="jview" id="jview"></section></div></div>`;
    $('#jq').oninput = (e) => { S.jq = e.target.value; APPS.jobs.update(); };
    $('#jfilters').onchange = (e) => { const k = e.target.dataset.jf; if (!k) return; S.jf[k] = e.target.value; setPref('jobFilters', JSON.stringify(S.jf)); APPS.jobs.update(); };
    S.jf = S.jf || { ...JF_NONE, ...(prefObj('jobFilters') || {}) };
    S.jfKey = null;
    S.jviewFor = null;
  },
  update() {
    const q = S.jq.toLowerCase().split(/\s+/).filter(Boolean);
    const all = Object.values(S.tickets).filter((t) => !(S.hiddenJobs && S.hiddenJobs.has(t.id))).sort((a, b) => needsYou(b) - needsYou(a) || b.createdAt - a.createdAt);
    const arch = all.filter((t) => t.archived).length;
    renderJobFilters(all);
    const active = jobFiltersActive();
    const list = jobSort(all.filter((t) => (S.showArchived || !t.archived || t.id === S.job) && (t.id === S.job || jobMatches(t)) && q.every((w) => [t.title, t.text, t.answer || '', '#' + t.n, t.project || ''].join(' ').toLowerCase().includes(w))));
    $('#jcount').textContent = `${list.length} job${list.length === 1 ? '' : 's'}${active ? ` of ${all.filter((t) => S.showArchived || !t.archived).length}` : ''}`;
    $('#jarch').textContent = arch ? (S.showArchived ? 'hide archived' : `show archived (${arch})`) : '';
    $('#jlist').innerHTML = list.map((t) => {
      const people = [...new Set([t.direct, ...t.assignees].filter((k) => k && k !== S.root))].map((k) => S.agents[k]).filter(Boolean);
      const team = Object.values(S.agents).filter((a) => (a.tickets || []).includes(t.id)).length;
      const unread = isUnread(t);
      return `<div class="jl ${S.job === t.id ? 'on' : ''} ${unread ? 'unread' : ''}" data-act="openJob" data-id="${t.id}"><div class="t1">${unread ? '<span class="newdot" title="New reply"></span>' : ''}<span class="n">#${t.n}</span><span class="t">${esc(t.title)}</span>${jobPill(t)}</div>
        ${listProgress(t)}<div class="meta">${t.waiting ? '<span class="pill s-ask">needs your answer</span>' : ''}${t.plan && t.plan.status === 'pending' ? '<span class="pill s-delegating">plan needs OK</span>' : ''}${t.overBudget && t.status === 'open' ? '<span class="pill s-paused">budget stop</span>' : ''}${t.status === 'scheduled' ? `${heldWord(t)} · ` : ''}${people.map((a) => esc(a.persona)).join(', ') || 'routing'}${team ? ` +${team}` : ''} · ${money(t.costUsd)}${(t.changes || []).length ? ` · ${t.changes.length} file${t.changes.length === 1 ? '' : 's'}` : ''} · ${ago(t.createdAt)}${t.rating ? (t.rating.score > 0 ? ` · ${thumb(true)}` : ` · ${thumb(false)}`) : ''}</div>${t.answer && t.status !== 'open' && pref('previews', '1') === '1' ? `<div class="prev">${esc(short(plainText(t.answer), 140))}</div>` : ''}</div>`;
    }).join('') || (q.length || active ? `<div class="empty">No jobs match${active ? ' these filters' : ' your search'}.${active ? ' <a data-act="jobFiltersClear">Clear filters</a>' : ''}</div>`
      : `<div class="empty welcome"><b>No jobs yet.</b><div>Ask your team for anything: a bug to fix, a feature, research, a summary.</div><div class="row" style="justify-content:center"><button class="btn pri sm" data-act="app" data-app="newjob">Start a job</button><button class="btn sm" data-act="tour">Take the 1-minute tour</button></div></div>`);
    $('#jobsWrap').classList.toggle('withjob', !!S.job);
    renderJob();
  },
};
// Filters for the job list (remembered per window): state, project, lead, when it started, what it cost, and the order.
const JF_NONE = { state: '', project: '', lead: '', when: '', cost: '', sort: '' };
const jobFiltersActive = () => Object.entries(S.jf || {}).filter(([k, v]) => v && k !== 'open').length;
const jobLead = (t) => { const k = t.direct || (t.assignees || []).find((x) => x !== S.root); const a = k && S.agents[k]; return a && a.twinOf ? a.twinOf : k || ''; };
function jobMatches(t) {
  const f = S.jf || JF_NONE;
  if (f.state === 'needs' ? !needsYou(t) : f.state === 'running' ? !['open', 'paused'].includes(t.status) : f.state === 'notdone' ? !['failed', 'interrupted', 'stopped'].includes(t.status) : f.state && t.status !== f.state) return false;
  if (f.project && (t.project || '~none') !== f.project) return false;
  if (f.lead && jobLead(t) !== f.lead) return false;
  if (f.when && t.createdAt < Date.now() - Number(f.when) * 86400000) return false;
  if (f.cost && (t.costUsd || 0) < Number(f.cost)) return false;
  return true;
}
function jobSort(list) {
  const how = (S.jf || JF_NONE).sort;
  if (how === 'cost') return list.sort((a, b) => (b.costUsd || 0) - (a.costUsd || 0));
  if (how === 'oldest') return list.sort((a, b) => a.createdAt - b.createdAt);
  if (how === 'active') return list.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  return list;  // jobs that need you first, then newest
}
function renderJobFilters(all) {
  const f = S.jf, n = jobFiltersActive();
  const projects = [...new Set(all.map((t) => t.project).filter(Boolean))].sort();
  const leadIds = [...new Set(all.map(jobLead).filter(Boolean))];
  const key = `${f.open}|${JSON.stringify(f)}|${projects.join()}|${leadIds.join()}`;
  $('#jfBtn').textContent = n ? `Filters · ${n}` : 'Filters';
  $('#jfBtn').classList.toggle('on', !!n || !!f.open);
  if (key === S.jfKey) return;
  S.jfKey = key;
  const sel = (k, label, opts) => `<label><span>${label}</span><select data-jf="${k}" aria-label="${label}">${opts.map(([v, text]) => `<option value="${esc(v)}" ${String(f[k] || '') === String(v) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  $('#jfilters').classList.toggle('on', !!f.open);
  $('#jfilters').innerHTML = !f.open ? '' : sel('state', 'State', [['', 'any'], ['needs', 'needs you'], ['running', 'in progress'], ['scheduled', 'scheduled'], ['done', 'done'], ['notdone', 'failed or stopped']])
    + sel('project', 'Project', [['', 'any'], ...projects.map((x) => [x, x]), ['~none', 'no project']])
    + sel('lead', 'Lead', [['', 'any'], ...leadIds.map((k) => [k, who(k)])])
    + sel('when', 'Started', [['', 'any time'], ['1', 'last 24 hours'], ['7', 'last 7 days'], ['30', 'last 30 days'], ['90', 'last 90 days']])
    + sel('cost', 'Cost', [['', 'any'], ['0.5', '$0.50 or more'], ['2', '$2 or more'], ['10', '$10 or more'], ['25', '$25 or more']])
    + sel('sort', 'Order', [['', 'needs you, then newest'], ['active', 'latest activity'], ['cost', 'most expensive'], ['oldest', 'oldest first']])
    + (n ? '<a data-act="jobFiltersClear">clear</a>' : '');
}
// A thin bar and "step 3 of 5" under a job in the list while an approved plan is being worked through.
function listProgress(t) {
  if (t.status !== 'open' || !t.plan || !['approved', 'changed'].includes(t.plan.status)) return '';
  const steps = planSteps(t.plan.text);
  if (steps.length < 2) return '';
  const cur = Math.min(steps.length, t.plan.step || 0);
  return `<div class="lprog" title="${esc(cur ? `Step ${cur}: ${steps[cur - 1]}` : 'Plan approved, starting')}"><b class="trk"><i style="width:${Math.round(((cur ? cur - 0.5 : 0) / steps.length) * 100)}%"></i></b><span>${cur ? `step ${cur} of ${steps.length}` : `${steps.length}-step plan`}</span></div>`;
}
function jobTree(t) {
  const nodes = new Map();
  const add = (id, parent, why, at, choice) => { if (!S.agents[id] || nodes.has(id)) return; nodes.set(id, { id, parent, why, at, choice, kids: [] }); };
  const assign = t.thread.filter((e) => e.kind === 'assign');
  const top = assign.length ? S.root : t.direct || t.assignees[0];
  if (!top) return null;
  add(top, null, assign.length ? 'routed the job' : 'owns the job', t.createdAt);
  for (const e of t.thread) {
    if (e.kind === 'assign') add(e.to, e.from, 'assigned by the dispatcher', e.t);
    if (e.kind === 'team') for (const k of e.agents || []) add(k, e.from, (String(e.text || '').split('\n').find((l) => l.includes(S.agents[k] ? S.agents[k].persona : '\u0000')) || '').replace(/^[^—]*—\s*/, '').replace(/ · \w+\/\w+$/, ''), e.t, ((e.choices || []).find((c) => c.id === k) || {}).why);
  }
  if (!assign.length && t.direct) for (const k of t.assignees) add(k, t.direct, '', t.createdAt);
  for (const a of Object.values(S.agents)) if ((a.tickets || []).includes(t.id) && !nodes.has(a.id)) add(a.id, nodes.has(a.parentId) ? a.parentId : top, '', t.createdAt);
  for (const n of nodes.values()) if (n.parent && nodes.has(n.parent)) nodes.get(n.parent).kids.push(n);
  return nodes.get(top);
}
function nodeState(t, id) {
  const a = S.agents[id];
  if (!a) return 'idle';
  if ((agentJob(a) || {}).id === t.id) return a.resident && a.current ? 'running' : a.status;
  if (a.resident) return t.status === 'open' && t.pending.includes(id) ? 'queued' : ['done', 'failed', 'stopped', 'interrupted', 'paused'].includes(t.status) ? (t.status === 'paused' ? 'paused' : 'done') : 'done';
  const h = (a.history || []).filter((x) => x.ticketId === t.id).pop();
  return h ? (h.outcome === 'done' ? 'done' : h.outcome) : 'idle';
}
function jobTreeHtml(t, tl, at) {
  const rootN = jobTree(t);
  if (!rootN) return '<div class="empty">Nobody has picked this job up yet.</div>';
  const costs = {}; const spansOf = {};
  for (const r of (tl && tl.rows) || []) { costs[r.id] = r.spans.reduce((x, y) => x + y.costUsd, 0); spansOf[r.id] = r.spans; }
  const out = [];
  const walk = (n, prefix, last, depth) => {
    const a = S.agents[n.id];
    const hot = at && (spansOf[n.id] || []).some((sp) => sp.start <= at && (sp.end || Date.now()) >= at);
    const st = at ? (hot ? 'running' : (spansOf[n.id] || []).some((sp) => (sp.end || Infinity) < at) ? 'done' : 'queued') : nodeState(t, n.id);
    out.push(`<div class="nd ${hot ? 'hot' : ''}" data-act="sel2" data-id="${n.id}"><span class="tree">${esc(depth ? prefix + (last ? '└─ ' : '├─ ') : '')}</span><span class="hint mono">${a.no || ''}</span><b>${esc(a.persona)}</b><span class="hint">${esc(a.id === S.root ? 'router' : a.name)}</span><span ${n.choice ? `data-tip="${esc(n.choice)}"` : ''}>${modelChip(a)}</span>${pill(st)}<span class="why">${esc(n.why || '')}</span><span class="num">${costs[n.id] != null ? money(costs[n.id]) : ''}</span></div>`);
    n.kids.forEach((k, i) => walk(k, depth ? prefix + (last ? '   ' : '│  ') : '', i === n.kids.length - 1, depth + 1));
  };
  walk(rootN, '', true, 0);
  return `<div class="jtree">${out.join('')}</div>`;
}
function fileUrl(p) { return '/api/uploads/' + p.split('/uploads/')[1].split('/').map(encodeURIComponent).join('/'); }
const isImg = (p) => /\.(png|jpe?g|gif|webp)$/i.test(p);
function fileChip(p, removable) { return `<span class="file">${isImg(p) ? `<img src="${fileUrl(p)}" alt="">` : ic('file')}<a href="${fileUrl(p)}" target="_blank" rel="noopener">${esc(p.split('/').pop())}</a>${removable ? `<span class="x" data-act="unfile" data-path="${esc(p)}">✕</span>` : ''}</span>`; }
// What you and the leads say stays in view; the work between (assignments, reports, teammates talking, system notes) folds into one line.
const FOREGROUND = ['user', 'followup', 'answer', 'question', 'reply', 'plan', 'plandecision', 'rating', 'command', 'access'];
// Long threads open on their latest blocks only (a block is one message or one folded group); earlier ones render
// when you scroll to the top or click "Show earlier", so a job with hundreds of entries opens at once.
// S.threadFrom holds how many blocks are hidden; it stays put as new messages arrive, so the view never jumps.
const THREAD_PAGE = 30;
function threadBlocks(t) {
  let n = 0, inGrp = false;
  for (const e of t.thread) { if (FOREGROUND.includes(e.kind)) { n++; inGrp = false; } else if (!inGrp) { n++; inGrp = true; } }
  return n;
}
function threadFrom(t) {
  if (S.threadFrom[t.id] == null) S.threadFrom[t.id] = Math.max(0, threadBlocks(t) - THREAD_PAGE);
  return S.threadFrom[t.id];
}
function threadMore(id) {
  const body = $('#jbody'), t = S.tickets[id];
  if (!body || !t || !threadFrom(t)) return;
  const fromEnd = body.scrollHeight - body.scrollTop;
  S.threadFrom[id] = Math.max(0, threadFrom(t) - THREAD_PAGE);
  S.jbodyKey = null;
  renderJob();
  body.scrollTop = body.scrollHeight - fromEnd;
}
function threadHtml(t, upTo) {
  const out = [];
  let grp = [];
  const flush = () => {
    if (!grp.length) return;
    const g = grp;
    out.push(() => {
      const k = `${t.id}:${g[0].t}`;
      const people = [...new Set(g.map((e) => e.from).filter((f) => f && !['system', 'user', 'script'].includes(f)))].map(who);
      const span = g[g.length - 1].t - g[0].t;
      return `<details class="bg" ${(pref('bgOpen', '0') === '1') !== S.openGroups.has(k) ? 'open' : ''}><summary data-act="bgGroup" data-k="${esc(k)}"><b>${esc(people.length ? (people.length > 3 ? `${people.slice(0, 3).join(', ')} +${people.length - 3}` : people.join(', ')) : 'The office')}</b> worked${span >= 1000 ? ` ${dur(span)}` : ''} · ${g.length} step${g.length === 1 ? '' : 's'} <span class="hint">behind the scenes</span></summary>${entryHtml(g, t)}</details>`;
    });
    grp = [];
  };
  for (const e of t.thread.filter((x) => !upTo || x.t <= upTo)) {
    if (FOREGROUND.includes(e.kind)) { flush(); out.push(() => entryHtml([e], t)); } else grp.push(e);
  }
  flush();
  // Replay shows the whole history up to its moment; the live thread shows a window.
  const from = upTo ? 0 : Math.min(threadFrom(t), out.length);
  const more = from ? `<button class="btn sm threadmore" data-act="threadMore" data-id="${t.id}">Show earlier · ${from} more</button>` : '';
  return more + out.slice(from).map((f) => f()).join('');
}
const CMD_STATE = { pending: 'waiting for your OK', running: 'running', done: 'done', failed: 'failed', denied: 'not run', stopped: 'stopped', 'timed out': 'timed out' };
function commandHtml(e, t) {
  const c = ((t && t.commands) || []).find((x) => x.id === e.cid) || { status: 'denied', command: e.text };
  const out = c.status === 'running' ? S.cmdLive[c.id] || '' : c.output || '';
  const took = c.endedAt && c.startedAt ? ` · ${dur(c.endedAt - c.startedAt)}` : '';
  return `<div class="ev cmd st-${esc(c.status.replace(' ', '-'))}"><div class="h">${esc(who(e.from))} · terminal · <span class="cst">${esc(CMD_STATE[c.status] || c.status)}${c.exitCode != null && c.status !== 'done' ? ` (exit ${c.exitCode})` : ''}${took}</span><span class="ts">${clock(e.t)}</span></div>
    <div class="cmdline"><span class="pr">$</span><code>${esc(c.command)}</code><button class="copy" data-act="copyCmd" data-cid="${esc(c.id || '')}" title="Copy the command">Copy</button></div>
    <div class="hint">in ${esc(String(c.cwd || '').replace(/^\/home\/[^/]+/, '~'))}${c.reason ? ` · ${esc(c.reason)}` : ''}${c.known ? ' · ran without asking: it worked before in this folder' : ''}${c.note ? ` · you said: “${esc(c.note)}”` : ''}</div>
    ${c.status === 'pending' ? `<div class="hint wait-below">Waiting for your OK in <b>Needs you</b>, below.</div>` : ''}
    ${c.status === 'running' ? `<div class="row"><span class="dots"><i></i><i></i><i></i></span><button class="btn sm danger" data-act="cmdStop" data-cid="${c.id}">Stop</button></div>` : ''}
    ${out || c.status === 'running' ? `<pre class="cmdout" id="cmdo-${c.id}">${esc(out)}</pre>` : ''}</div>`;
}
function entryHtml(list, t) {
  return list.map((e) => {
    const ts = `<span class="ts">${clock(e.t)}</span>`;
    if (e.kind === 'command') return commandHtml(e, t);
    if (e.kind === 'access') {
      const r = ((t && t.access) || []).find((x) => x.id === e.aid) || { status: 'denied', folder: e.text };
      return `<div class="ev cmd st-${r.status === 'pending' ? 'pending' : r.status === 'allowed' ? 'done' : 'failed'}"><div class="h">${esc(who(e.from))} · edit access · <span class="cst">${r.status === 'pending' ? 'waiting for your OK' : r.status}</span>${ts}</div>
        <div class="cmdline"><span class="pr">${ic('projects')}</span><code>${esc(String(r.folder).replace(/^\/home\/[^/]+/, '~'))}</code></div>${r.reason ? `<div class="hint">${esc(r.reason)}</div>` : ''}
        ${r.status === 'pending' ? `<div class="row"><button class="btn pri sm" data-act="accessDecide" data-id="${r.id}" data-d="allow">Allow on this job</button><button class="btn sm danger" data-act="accessDecide" data-id="${r.id}" data-d="deny">Don't allow</button></div>` : ''}</div>`;
    }
    const files = (e.attachments || []).length ? `<div class="files">${e.attachments.map((p) => fileChip(p)).join('')}</div>` : '';
    switch (e.kind) {
      case 'user': return `<div class="ev user"><div class="h">You${e.to ? ' → ' + esc(who(e.to)) : ''}${forkLink(e, t)}${ts}</div><div class="b md">${mdRich(e.text)}</div>${files}</div>`;
      case 'followup': if (e.fid && e.fid === queuedFid(t)) return `<div class="ev user queued"><div class="h">You · follow-up · <span class="qtag">queued</span> <a data-act="recallMsg">edit (↑)</a> · <a data-act="sendQueuedNow" title="Deliver it now instead of after the agent's current turn">send now</a>${ts}</div><div class="b md">${mdRich(e.text)}</div>${files}</div>`;
        return `<div class="ev user"><div class="h">You · follow-up${forkLink(e, t)}${ts}</div><div class="b md">${mdRich(e.text)}</div>${files}</div>`;
      case 'assign': return `<div class="ev assign"><div class="h">${esc(who(e.from))} → ${esc(who(e.to))} · assigned${ts}</div><details><summary>brief</summary><div class="b md">${mdRich(e.text)}</div></details></div>`;
      case 'team': return `<div class="ev team"><div class="h">${esc(who(e.from))} started${ts}</div><div class="b">${esc(e.text)}</div></div>`;
      case 'report': return `<div class="ev report"><div class="h">${esc(who(e.from))} → ${esc(who(e.to))} · report${forkLink(e, t)}${ts}</div><details><summary>read</summary><div class="b md">${mdRich(e.text)}</div></details></div>`;
      case 'chat': return `<div class="ev chat"><div class="h">${esc(who(e.from))} → ${esc(who(e.to))}${e.ask ? ' · question' : ''}${ts}</div><div class="b md">${mdRich(e.text)}</div></div>`;
      case 'note': return `<div class="ev"><div class="h">${esc(who(e.from))}${ts}</div><div class="b md">${mdRich(e.text)}</div></div>`;
      case 'answer': return `<div class="ev answer"><div class="h">${esc(who(e.from))} · answer${t && rateAsked(t) && ['done', 'failed', 'interrupted'].includes(t.status) && e === [...t.thread].reverse().find((x) => x.kind === 'answer') ? `<span class="quickrate"><button class="xbtn" data-act="rate" data-s="1" title="Good answer">${thumb(true)}</button><button class="xbtn" data-act="rate" data-s="-1" title="Not what I needed">${thumb(false)}</button></span>` : ''}${t && t.rework ? '<span class="hint"> · followed up</span>' : ''}${forkLink(e, t)}${ts}</div><div class="b md">${mdRich(e.text)}</div></div>`;
      case 'question': return `<div class="ev question"><div class="h">${esc(who(e.from))} asks you${ts}</div><div class="b md">${mdRich(e.text)}</div></div>`;
      case 'reply': return `<div class="ev reply"><div class="h">You → ${esc(who(e.to))}${ts}</div><div class="b md">${mdRich(e.text)}</div></div>`;
      case 'plan': return `<div class="ev plan"><div class="h">${esc(who(e.from))} · plan · est. ${money(e.estimateUsd)}${ts}</div><details><summary>read the plan</summary><div class="b md">${mdRich(e.text)}${doneWhenHtml(e.criteria)}</div></details></div>`;
      case 'plandecision': if (e.auto) return `<div class="line-ev">Plan ${esc(e.auto)} · ${clock(e.t)}</div>`;
        return `<div class="line-ev">You ${e.decision === 'rejected' ? 'rejected' : e.decision === 'changed' ? 'approved with changes' : 'approved'} the plan${e.text ? `: “${esc(e.text)}”` : ''} · ${clock(e.t)}</div>`;
      case 'rating': return `<div class="line-ev">You rated this ${e.score > 0 ? thumb(true) : thumb(false)}${e.text ? `: “${esc(e.text)}”` : ''} · ${clock(e.t)}</div>`;
      case 'verify': return `<div class="line-ev ${e.ok ? 'vok' : 'vbad'}">${e.ok ? '✓' : '✕'} ${md(e.text).replace(/^<p>|<\/p>$/g, '')} · ${clock(e.t)}</div>`;
      default: return `<div class="line-ev">${esc(e.text || '')} · ${clock(e.t)}</div>`;
    }
  }).join('');
}
// The strip under a job's thread: who is working on it right now, what they are doing and what it has cost so far, refreshed every second.
const busyOn = (t) => Object.values(S.agents).filter((a) => agentJob(a) === t).sort((x, y) => !!y.resident - !!x.resident);
const queuedOn = (t) => Object.values(S.agents).find((a) => (a.inbox || []).some((i) => i.ticketId === t.id));
const pendingCmd = (t) => (t.commands || []).find((c) => c.status === 'pending');
const pendingAccess = (t) => (t.access || []).find((r) => r.status === 'pending');
// Also: a recently interrupted job to resume, a finished job's workspace to review, and a lead that looks stuck.
const wsToReview = (t) => !!(t.workspace && t.workspace.status === 'active' && !['open', 'paused', 'scheduled'].includes(t.status));
const needsYou = (t) => !!(t.waiting || (t.plan && t.plan.status === 'pending') || (t.overBudget && t.status === 'open') || pendingCmd(t) || pendingAccess(t)
  || (t.status === 'interrupted' && !t.archived && Date.now() - (t.closedAt || 0) < 3 * 86400000) || wsToReview(t) || (t.stuck && t.status === 'open'));
// Rating prompts can be cleared per job ("don't ask") or all at once, or turned off in Preferences → Jobs & chat.
function rateSkipped() { return new Set(prefObj('rateSkip') || []); }
const rateAsked = (t) => pref('askRate', '1') === '1' && !t.rating && !rateSkipped().has(t.id);
function skipRating(ids) { setPref('rateSkip', JSON.stringify([...new Set([...rateSkipped(), ...ids])].slice(-500))); S.tdKey = null; S.jbodyKey = null; dirty(); }
function jobLiveHtml(t) {
  if (t.status !== 'open' || needsYou(t)) return '';
  const busy = busyOn(t);
  if (!busy.length) {
    const inbox = queuedOn(t);
    if (!inbox) return '';
    const on = agentJob(inbox);
    return `<div class="r"><span class="dots wait"><i></i><i></i><i></i></span><b>${esc(inbox.persona)}</b><span class="act">${inbox.status === 'offline' ? 'is restarting, then picks this up' : on ? `finishes <a data-act="openJob" data-id="${on.id}">#${on.n} “${esc(short(on.title, 50))}”</a> first${t.queue && t.queue.position > 1 ? ` (${t.queue.position - 1} more ahead)` : ''}, then picks this up. Your message is safe.` : 'picks this up next'}</span></div>`;
  }
  const asked = [...t.thread].reverse().find((e) => ['user', 'followup', 'reply'].includes(e.kind));
  const spent = (t.costUsd || 0) + busy.reduce((sum, a) => sum + (a.liveUsd || 0), 0);
  return busy.slice(0, 4).map((a, n) => {
    const L = S.live[a.id] || {};
    const quiet = L.t ? Date.now() - L.t : 0;
    const text = S.drafts[a.id] ? 'Writing the answer…' : L.thought || a.progress || 'Starting up…';
    const since = n === 0 && asked ? ` · working ${dur(Date.now() - asked.t)} · ≈ ${money(spent)} so far` : '';
    const stale = quiet > 90000 ? ` · no new output for ${dur(quiet)}, still running` : '';
    const stop = a.resident ? '<button class="xbtn" data-act="pause" title="Pause the job (resume it any time)">⏸</button>'
      : `<button class="xbtn" data-act="stopAgent" data-id="${a.id}" title="Stop ${esc(a.persona)}; ${esc(busy[0].persona)} gets told and carries on">⏹</button>`;
    return `<div class="r"><span class="dots"><i></i><i></i><i></i></span><b>${esc(a.persona)}</b><span class="act ${L.kind === 'think' && !S.drafts[a.id] ? 'th' : ''}" title="${esc(text)}">${esc(text)}</span><span class="hint mono">${since}${stale}</span>${stop}</div>`;
  }).join('') + (busy.length > 4 ? `<div class="hint">and ${busy.length - 4} more teammates</div>` : '') + planProgressHtml(t, busy);
}
function planSteps(text) {
  const lines = String(text || '').split('\n');
  let steps = lines.map((l) => l.match(/^\s{0,3}(\d+)[.)]\s+(.*)/)).filter(Boolean).map((m) => m[2]);
  if (steps.length < 2) steps = lines.map((l) => l.match(/^[-*]\s+(.*)/)).filter(Boolean).map((m) => m[1]);
  return steps.map((x) => plainText(x)).filter(Boolean);
}
function planProgressHtml(t, busy) {
  if (!t.plan || !['approved', 'changed'].includes(t.plan.status)) return '';
  const steps = planSteps(t.plan.text);
  if (!steps.length) return '';
  const lead = busy.find((a) => a.resident);
  const cur = Math.min(steps.length, t.plan.step || 0);
  const frac = lead && typeof lead.percent === 'number' ? lead.percent / 100 : cur ? (cur - 1) / steps.length : 0;
  const head = cur ? `Step ${cur} of ${steps.length}: ${steps[cur - 1]}` : `Plan: ${steps.length} steps`;
  return `<div class="plan-prog"><div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div>
    <a class="hint" data-act="planOpen">${S.planOpen ? '▾' : '▸'} ${esc(short(head, 140))}</a>
    ${S.planOpen ? `<ol class="steps">${steps.map((x, i) => `<li class="${i + 1 < cur ? 'done' : i + 1 === cur ? 'cur' : ''}">${esc(short(x, 160))}</li>`).join('')}</ol>` : ''}</div>`;
}
// The lead's answer as it is being written, at the end of the thread.
function jobDraftHtml(t) {
  if (t.status !== 'open') return '';
  const a = busyOn(t).find((x) => x.resident && S.drafts[x.id]);
  return a ? `<div class="ev answer draft"><div class="h">${esc(a.persona)} · writing…</div><div class="b md">${md(S.drafts[a.id])}</div></div>` : '';
}
const lastReplyAt = (t) => { for (let i = t.thread.length - 1; i >= 0; i--) if (['answer', 'question', 'plan'].includes(t.thread[i].kind)) return t.thread[i].t; return 0; };
const isUnread = (t) => !t.archived && lastReplyAt(t) > (S.seen[t.id] || 0) && !(S.app === 'jobs' && S.job === t.id);
function markSeen(t) { if (lastReplyAt(t) > (S.seen[t.id] || 0)) { S.seen[t.id] = Date.now(); setPref('seen', JSON.stringify(S.seen)); } }
function jobPill(t) {
  if (t.status !== 'open') return pill(t.status);
  if (needsYou(t)) return pill('ask', 'needs you');
  if (busyOn(t).length) return pill('running', 'working');
  return pill('queued', queuedOn(t) ? 'queued' : 'waiting');
}
function updateJobLive() {
  const el = $('#jlive');
  if (!el) return;
  const t = S.app === 'jobs' && S.tickets[S.job];
  const on = t && S.jtab === 'thread' && !S.replay;
  const h = on ? jobLiveHtml(t) : '';
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  const d = $('#jdraft');
  const dh = on ? jobDraftHtml(t) : '';
  if (d && d.dataset.h !== dh) {
    const body = $('#jbody');
    const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    const started = dh && !d.dataset.h;
    d.innerHTML = dh; d.dataset.h = dh;
    if (atEnd) body.scrollTop = body.scrollHeight;
    else if (started) newPill(body, 1, 'writing');
  }
}
function ticketShare(usd) {
  const ws = Object.entries((S.limits && S.limits.windows) || {}).filter(([, w]) => w.est && w.est.pctPerUsd);
  return ws.length ? '≈ ' + ws.map(([k, w]) => `${pctFine(usd * w.est.pctPerUsd)} of ${k === 'five_hour' ? '5h' : k === 'seven_day' ? 'week' : k}`).join(' · ') : '';
}
async function getTimeline(t) {
  if (S.timeline[t.id] && Date.now() - S.timeline[t.id].at < 8000) return S.timeline[t.id].data;
  const d = await api('GET', `/api/tickets/${t.id}/timeline`).catch(() => null);
  S.timeline[t.id] = { at: Date.now(), data: d };
  return d;
}
const diffHtml = (text) => esc(text || '').split('\n').map((l) => (l.startsWith('@@') ? `<span class="hh">${l}</span>` : l.startsWith('+') && !l.startsWith('+++') ? `<span class="a">${l}</span>` : l.startsWith('-') && !l.startsWith('---') ? `<span class="d">${l}</span>` : l + '\n')).join('');
// What changed, right in the conversation: one line per file that opens to its diff.
function changesCard(t) {
  const n = (t.changes || []).length;
  if (!n) return '';
  const key = `${n}|${t.changes.map((c) => c.revertedAt || 0).join()}|${t.status}`;
  const c = S.chg[t.id];
  if ((!c || c.key !== key) && !(c && c.loading === key)) {
    S.chg[t.id] = { key: c && c.key, loading: key, list: c && c.list };
    api('GET', `/api/tickets/${t.id}/changes`).then((list) => { S.chg[t.id] = { key, list: Array.isArray(list) ? list : [] }; S.jbodyKey = null; dirty(); }).catch(() => { S.chg[t.id] = { key, list: null }; });
  }
  const list = (S.chg[t.id] && S.chg[t.id].list) || null;
  const live = list ? list.filter((x) => x.state !== 'unchanged') : null;
  if (live && !live.length) return `<div class="chgcard"><b>All file changes on this job were undone.</b> <a data-act="jtab" data-tab="changes">view</a></div>`;
  const files = live || t.changes;
  const names = files.slice(0, 4).map((x) => `<code class="fref" data-act="openFile" data-p="${esc(x.path)}" title="${esc(x.path)}">${esc(x.path.split('/').pop())}</code>`).join(' ');
  const more = files.length > 4 ? ` +${files.length - 4} more` : '';
  const nums = live ? ` · <span class="a">+${live.reduce((s2, x) => s2 + x.added, 0)}</span> <span class="d">−${live.reduce((s2, x) => s2 + x.removed, 0)}</span>` : '';
  const inline = live ? live.slice(0, 8).map((x) => `<details class="idiff"><summary><code title="${esc(x.path)}">${esc(x.path.replace(/^\/home\/[^/]+/, '~'))}</code> <span class="a">+${x.added}</span> <span class="d">−${x.removed}</span>${x.state === 'added' ? ' <span class="hint">new file</span>' : x.state === 'deleted' ? ' <span class="hint">deleted</span>' : ''}</summary>${x.diff ? `<pre class="diff">${diffHtml(x.diff)}</pre>` : '<div class="hint">No text diff (binary or too large).</div>'}</details>`).join('') + (live.length > 8 ? `<div class="hint">${live.length - 8} more in <a data-act="jtab" data-tab="changes">Changes</a></div>` : '') : '';
  return `<div class="chgcard"><div class="row" style="margin:0;align-items:baseline"><b>Changed ${files.length} file${files.length === 1 ? '' : 's'}</b>${nums}${inline ? '' : ` · ${names}${more}`}<span style="flex:1"></span><a data-act="jtab" data-tab="changes">all changes</a>${live && live.length ? ' · <a data-act="revert" data-path="">undo all</a>' : ''}</div>${inline}</div>`;
}
// The user's latest follow-up while it still waits in an agent's inbox (it can be taken back and edited).
function queuedFid(t) {
  if (!t) return null;
  const last = [...t.thread].reverse().find((e) => e.kind === 'followup');
  return last && last.fid && Object.values(S.agents).some((a) => (a.inbox || []).some((i) => i.fid === last.fid)) ? last.fid : null;
}
function flushSend() {
  const p = S.pendingSend;
  if (!p) return;
  clearTimeout(p.timer); S.pendingSend = null;
  showSendBar();
  api('POST', `/api/tickets/${p.id}/message`, { text: p.text, attachments: p.files }).catch((e) => {
    S.compose[p.id] = p.text; setPref('compose', JSON.stringify(S.compose));
    notify('warn', 'Your message was not sent', `${e.message}. It is back in the message box.`, p.id);
    if (S.job === p.id && $('#jtext') && !$('#jtext').value) $('#jtext').value = p.text;
  });
}
function showSendBar() {
  const el = $('#jsend');
  if (!el) return;
  const p = S.pendingSend;
  const h = p && p.id === S.job ? `Sending in ${Math.max(1, p.secs - Math.floor((Date.now() - p.at) / 1000))}s · <a data-act="undoSend">Undo</a> · <a data-act="sendNow">Send now</a>` : '';
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
}
window.addEventListener('beforeunload', () => {
  const p = S.pendingSend;
  if (p) navigator.sendBeacon(`/api/tickets/${p.id}/message`, new Blob([JSON.stringify({ text: p.text, attachments: p.files })], { type: 'application/json' }));
});
function failBanner(t) {
  if (t.status === 'interrupted') {
    return `<div class="banner fail"><b>This job was interrupted</b>${t.interruptedWhy ? `: ${esc(t.interruptedWhy)}` : ''}. Resume sends the lead what already happened (files changed, commands run), so nothing is done twice.<div class="row"><button class="btn pri sm" data-act="jobContinue">Resume</button></div></div>`;
  }
  if (t.status !== 'failed') return '';
  const why = t.verify && t.verify.status === 'failed' ? `Its checks failed: \`${(t.verify.runs.find((r) => r.code !== 0) || {}).cmd || '?'}\`.` : short(String(t.answer || 'No reason was given.').replace(/\s+/g, ' '), 300);
  return `<div class="banner fail"><b>This job failed.</b> ${md(why).replace(/^<p>|<\/p>$/g, '')}<div class="row"><button class="btn pri sm" data-act="retry">Retry</button></div></div>`;
}
// A lead that has shown no activity for a while (lib/recovery.js).
function stuckBanner(t) {
  const s = t.stuck;
  if (!s || t.status !== 'open') return '';
  return `<div class="banner"><b>${esc(s.persona)} has shown no activity for ${dur(Date.now() - s.since)}.</b> ${s.nudgedAt ? `Nudged ${ago(s.nudgedAt)}.` : 'It may be stuck, or thinking through something long.'}<div class="row"><button class="btn sm pri" data-act="jobNudge">Ask for a status</button><button class="btn sm danger" data-act="jobRestartStuck" title="Stop its turn; the job becomes interrupted and can be resumed">Restart ${esc(s.persona)}</button></div></div>`;
}
// Why a job hasn't started, in the list and on its page.
const heldWord = (t) => (t.heldBy === 'night' ? 'overnight queue' : t.afterJob && !t.afterMet ? `after #${t.afterJob.n}` : t.scheduledFor ? `starts ${whenAt(t.scheduledFor)}` : 'waiting');
function heldText(t) {
  if (t.heldBy === 'night') return t.afterJob && !t.afterMet ? `It runs with the queue once #${t.afterJob.n} is done.` : 'It starts when you press Work while I sleep.';
  if (t.heldBy === 'chain') return `It starts when #${t.afterJob.n} is done${t.afterNote ? `, and ${esc(t.afterNote)} for now` : ''}.`;
  return `Starts ${whenAt(t.scheduledFor)}${t.heldBy === 'daily' ? ': today\'s spending limit is reached' : ', after the 5-hour limit resets'}.`;
}
// Where this job sits among the jobs it starts from: a fork's origin, and the chain before and after it.
function linksHtml(t) {
  const before = [];
  for (let p = t, guard = 0; p && p.afterJob && guard < 50; guard++) { p = S.tickets[p.afterJob.id]; if (p) before.unshift(p); }
  const after = [];
  for (let c = t, guard = 0; c && guard < 50; guard++) { const id = c.id; c = Object.values(S.tickets).find((x) => x.afterJob && x.afterJob.id === id); if (c) after.push(c); }
  const link = (x) => `<a data-act="openJob" data-id="${x.id}" title="${esc(x.title)}">#${x.n}</a> <span class="hint">${esc(stateLabel(x.status))}</span>`;
  const chain = before.length || after.length ? `<span class="hint">Chain:</span> ${[...before.map(link), `<b>#${t.n}</b>`, ...after.map(link)].join(' → ')}` : '';
  const P = t.forkOf && S.tickets[t.forkOf.id];
  const fork = P ? `<span class="hint">Forked from</span> <a data-act="openJob" data-id="${P.id}">#${P.n}</a> <span class="hint">at ${clock(t.forkOf.at)}</span>` : '';
  return chain || fork ? `<div class="joblinks">${[fork, chain].filter(Boolean).join(' &nbsp;·&nbsp; ')}</div>` : '';
}
// Every job connected to this one by a chain or a fork, drawn as a graph (public/ui/os/charts.js).
function linkedJobs(t) {
  const all = Object.values(S.tickets);
  const edges = [];
  for (const x of all) {
    if (x.afterJob && S.tickets[x.afterJob.id]) edges.push({ from: x.afterJob.id, to: x.id, kind: 'then' });
    if (x.forkOf && S.tickets[x.forkOf.id]) edges.push({ from: x.forkOf.id, to: x.id, kind: 'fork' });
  }
  const seen = new Set([t.id]);
  for (let grew = true; grew;) { grew = false; for (const e of edges) { if (seen.has(e.from) !== seen.has(e.to)) { seen.add(e.from); seen.add(e.to); grew = true; } } }
  return { nodes: [...seen].map((id) => S.tickets[id]).sort((a, b) => a.n - b.n), edges: edges.filter((e) => seen.has(e.from) && seen.has(e.to)) };
}
function linkedJobsHtml(t) {
  const g = linkedJobs(t);
  return g.nodes.length > 1 ? `<div class="label" style="margin-top:16px">Jobs linked to this one</div>${jobGraph(g.nodes, g.edges, t.id)}` : '';
}
const forkLink = (e, t) => (t && t.status !== 'scheduled' ? ` <a class="forkat" data-act="forkAt" data-at="${e.t}" title="Start a new job from this moment, with a different instruction. This job stays as it is.">⑂ fork</a>` : '');
// A plan's acceptance criteria, as the user sees them before approving.
const doneWhenHtml = (list) => ((list || []).length ? `<div class="donewhen"><b>Done when</b><ul>${list.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : '');
// The approved plan's acceptance criteria with the lead's evidence (lib/plans.js) and what the reviewer made of them.
function criteriaCard(t) {
  const list = t.plan && ['approved', 'changed'].includes(t.plan.status) ? t.plan.criteria || [] : [];
  if (!list.length) return '';
  const met = list.filter((c) => c.met === true).length;
  const state = list.some((c) => c.met === false) ? 'failed' : met === list.length ? 'passed' : 'running';
  const R = t.reviewer && t.reviewer.status;
  const who = R === 'passed' ? 'reported by the lead, reviewer found no problems' : R === 'flagged' ? 'reported by the lead, reviewer has concerns' : R === 'failed' ? 'reported by the lead, reviewer sent it back' : R === 'running' ? 'reported by the lead, reviewer is reading' : 'reported by the lead, not reviewed';
  const rows = list.map((c) => `<div class="vrow ${c.met === true ? 'ok' : c.met === false ? 'bad' : ''}"><span class="vic">${c.met === true ? '✓' : c.met === false ? '✕' : '–'}</span><span>${esc(c.text)}</span></div><div class="hint vev">${c.met == null ? 'No evidence reported.' : esc(c.evidence)}</div>`).join('');
  return `<div class="vcard s-${state}"><div class="vh"><span class="vbig">${state === 'passed' ? '✓' : state === 'failed' ? '✕' : '⋯'}</span><b>Acceptance criteria · ${met} of ${list.length} met</b><span class="hint">${who}</span></div>${rows}</div>`;
}
// The job's checks (lib/verify.js): running, passed or failed, with the failing output.
function verifyCard(t) {
  const V = t.verify;
  if (!V) return '';
  const icon = V.status === 'passed' ? '✓' : V.status === 'failed' ? '✕' : '⋯';
  const runs = (V.cmds || []).map((c) => { const r = (V.runs || []).find((x) => x.cmd === c); return `<div class="vrow ${r ? (r.code === 0 ? 'ok' : 'bad') : ''}"><span class="vic">${r ? (r.code === 0 ? '✓' : '✕') : V.status === 'running' ? '⋯' : '–'}</span><code>${esc(c)}</code><span class="hint">${r ? `exit ${r.code} · ${(r.ms / 1000).toFixed(1)} s` : V.status === 'running' ? 'waiting' : 'not run'}</span></div>${r && r.code !== 0 && r.out ? `<details class="vout"><summary>output</summary><pre>${esc(r.out)}</pre></details>` : ''}`; }).join('');
  return `<div class="vcard s-${V.status}"><div class="vh"><span class="vbig">${icon}</span><b>${V.status === 'passed' ? 'Checks passed' : V.status === 'failed' ? 'Checks failed' : 'Checking the work…'}</b><span class="hint">${V.attempt > 1 ? `attempt ${V.attempt} · ` : ''}run by the office, not the agent</span></div>${runs}</div>`;
}
// The job's isolated workspace (lib/workspaces.js): review the diff, apply it to the project or discard it.
function workspaceCard(t) {
  const W = t.workspace;
  if (!W) return '';
  if (W.status === 'applied') return `<div class="wcard"><b>${ic('check')} Changes applied to the project.</b> <span class="hint">${(W.files || []).length} file${(W.files || []).length === 1 ? '' : 's'} · nothing committed</span></div>`;
  if (W.status === 'discarded') return '<div class="wcard"><b>Workspace discarded.</b> <span class="hint">The project was not changed.</span></div>';
  const running = ['open', 'paused'].includes(t.status);
  const cached = S.ws && S.ws.id === t.id ? S.ws : null;
  const R = cached && cached.r;
  if (!running && !cached) { S.ws = { id: t.id, r: null }; api('GET', `/api/tickets/${t.id}/workspace`).then((r) => { S.ws = { id: t.id, r }; S.jbodyKey = null; dirty(); }).catch(() => {}); }
  const files = R && R.files ? R.files : [];
  return `<div class="wcard"><div class="vh"><b>${ic('projects')} ${W.status === 'conflicts' ? 'Applied with conflicts' : 'Separate workspace'}</b><span class="hint">${esc(String(W.path).replace(/^\/home\/[^/]+/, '~'))}</span></div>
    ${running ? '<div class="hint">This job works in its own copy of the project. When it ends, review its changes here and apply them.</div>'
      : W.status === 'conflicts' ? '<div class="hint">The project changed while the job ran. Resolve the conflict markers (&lt;&lt;&lt;&lt;&lt;&lt;&lt;) in the project, then remove the workspace.</div><div class="row"><button class="btn sm" data-act="wsDiscard">Remove the workspace</button></div>'
      : !R ? skel(2) : files.length ? `<div class="hint">${files.length} file${files.length === 1 ? '' : 's'} changed. Apply copies them into the project folder (nothing is committed).</div>
        ${files.slice(0, 12).map((f) => `<div class="wfile"><span class="pill">${esc(f.status)}</span><code>${esc(f.path)}</code></div>`).join('')}
        ${R.diff ? `<details class="idiff"><summary>Show the diff</summary>${diffHtml(R.diff.slice(0, 120000))}</details>` : ''}
        <div class="row"><button class="btn sm pri" data-act="wsApply">Apply to the project</button><button class="btn sm danger" data-act="wsDiscard">Discard</button></div>`
      : '<div class="hint">The job changed nothing in its workspace.</div><div class="row"><button class="btn sm" data-act="wsDiscard">Remove the workspace</button></div>'}</div>`;
}
function handoffBanner(t) {
  return (t.handoffs || []).map((name) => {
    const d = handoffDoc(name);
    const open = S.handoffOpen === `${t.id}:${name}`;
    const meta = d && d.text ? ` · updated ${esc(d.updated || '?')} · ${d.sessions} earlier session${d.sessions === 1 ? '' : 's'}` : '';
    return `<div class="banner info">↻ Continuing <b>${esc(name)}</b> from its handoff${meta} · <a data-act="handoff" data-k="${esc(`${t.id}:${name}`)}">${open ? 'hide' : 'show'}</a>${open && d && d.text ? `<div class="md" style="margin-top:6px;max-height:320px;overflow:auto">${md(d.text)}</div>` : ''}</div>`;
  }).join('');
}
function handoffDoc(name) {
  if (S.handoffDocs[name] !== undefined) return S.handoffDocs[name];
  S.handoffDocs[name] = null;
  api('GET', '/api/teams').then((teams) => {
    const pg = teams.flatMap((x) => x.pages).find((x) => x.group === 'Project handoffs' && x.name === `${name}.md`);
    return pg && api('GET', `/api/teams/page?path=${encodeURIComponent(pg.path)}`);
  }).then((r) => {
    if (!r || !r.text) return;
    const log = r.text.split(/^## Session log$/m)[1] || '';
    S.handoffDocs[name] = { text: r.text, updated: (r.text.match(/^Updated (\S+)/m) || [])[1], sessions: (log.match(/^### /gm) || []).length };
    dirty();
  }).catch(() => {});
  return null;
}
// Everything waiting on you for this job, in one compact panel above the reply box: a plan (first steps, then
// "show all"), edit access, a command, a question. Each decision appears once; the thread only points here.
const PLAN_PREVIEW = 5;
const ticketIdByN = (n) => (Object.values(S.tickets).find((x) => x.n === n) || {}).id || '';
function needYouHtml(t) {
  const items = [];
  if (t.plan && t.plan.status === 'pending') {
    const lines = String(t.plan.text || '').split('\n').filter((l) => l.trim());
    const steps = lines.filter((l) => /^\s*(\d+[.)]|[-*•])\s/.test(l)).length;
    const full = (S.planFull || {})[t.id] || lines.length <= PLAN_PREVIEW + 1;
    const shown = full ? t.plan.text : lines.slice(0, PLAN_PREVIEW).join('\n');
    const noteOpen = (S.planNoteOpen || {})[t.id];
    items.push(`<div class="need plan"><div class="nh"><span class="nt"><b>${esc(who(t.plan.from))} wants your OK on a plan</b> · estimated <b>${money(t.plan.estimateUsd)}</b>${ticketShare(t.plan.estimateUsd) ? ` <span class="hint">(${ticketShare(t.plan.estimateUsd)})</span>` : ''}${t.plan.expectedUsd && Math.abs(t.plan.expectedUsd - t.plan.estimateUsd) >= 0.05 ? ` <span class="hint" title="The median of what the last ${t.plan.calibration.n} finished plans${t.plan.calibration.lead ? ' by this lead' : ''} spent, over their estimates">· likely about <b>${money(t.plan.expectedUsd)}</b>: past plans ended at ${t.plan.calibration.ratio}× their estimate</span>` : ''}${steps ? ` · ${steps} steps` : ''}</span>
      <button class="btn pri sm" data-act="plan" data-d="approve">Approve</button><button class="btn sm" data-act="plan" data-d="always" title="Approve this one and every later plan on this job">Approve, don't ask again here</button><button class="btn sm danger" data-act="plan" data-d="reject">Reject</button></div>
      <div class="md plantext ${full ? 'full' : ''}">${md(shown)}</div>${doneWhenHtml((t.plan.criteria || []).map((c) => c.text))}
      <div class="nfoot">${full || lines.length <= PLAN_PREVIEW ? '' : `<a data-act="planFull">Show all ${steps || lines.length} ${steps ? 'steps' : 'lines'}</a>`}${noteOpen ? '' : `<a data-act="planNoteOpen">Suggest changes…</a>`}</div>
      ${noteOpen ? '<textarea id="planNote" placeholder="What should change? Then press Approve." style="min-height:40px;margin-top:6px"></textarea>' : ''}</div>`);
  }
  const acc = pendingAccess(t);
  if (acc) items.push(`<div class="need"><div class="nh"><span class="nt"><b>${esc(acc.persona)} asks to edit outside this job's project:</b> <code>${esc(String(acc.folder).replace(/^\/home\/[^/]+/, '~'))}</code>${acc.reason ? ` <span class="hint">· ${esc(acc.reason)}</span>` : ''}</span><button class="btn pri sm" data-act="accessDecide" data-id="${acc.id}" data-d="allow">Allow on this job</button><button class="btn sm danger" data-act="accessDecide" data-id="${acc.id}" data-d="deny">Don't allow</button></div></div>`);
  const cmd = pendingCmd(t);
  if (cmd) items.push(`<div class="need"><div class="nh"><span class="nt"><b>${esc(cmd.persona)} wants to run a command</b>${cmd.reason ? ` <span class="hint">· ${esc(cmd.reason)}</span>` : ''}</span><button class="btn pri sm" data-act="cmdRun" data-cid="${cmd.id}">Run</button><button class="btn sm" data-act="cmdAll" data-cid="${cmd.id}" title="Run this and every later command on this job without asking">Run all on this job</button><button class="btn sm danger" data-act="cmdDeny" data-cid="${cmd.id}">Don't run</button></div><div class="cmdline"><span class="pr">$</span><code>${esc(cmd.command)}</code></div></div>`);
  const q = t.waiting;
  if (q) items.push(`<div class="need"><div class="nh"><span class="nt"><b>${esc(who(q.from))} is waiting for your answer</b> <span class="hint">· or type it below</span></span></div><div class="md">${md(q.text)}</div>${qoptsHtml(q)}</div>`);
  return items.length ? `<div class="needs"><div class="nlabel">Needs you${items.length > 1 ? ` · ${items.length}` : ''}</div>${items.join('')}</div>` : '';
}
// One-click answers to a question: the agent's own choices, or ones suggested from its wording (lib/suggest-answers.js).
// Keys 1-5 pick one on an open job. id: answer a job other than the open one (Today).
function qoptsHtml(q, id) {
  const o = (q.options || []).slice(0, 5);
  if (!o.length) return '';
  return `<div class="row qopts">${q.suggested ? '<span class="hint">Suggested:</span>' : ''}${o.map((v, i) => `<button class="btn sm" data-act="qopt" data-v="${esc(v)}"${id ? ` data-id="${id}"` : ''} title="${id ? 'Send this answer' : `Send this answer · key ${i + 1}`}">${id ? '' : `<kbd>${i + 1}</kbd>`}${esc(v)}</button>`).join('')}</div>`;
}
function renderJob() {
  const v = $('#jview');
  const t = S.tickets[S.job];
  if (!t) { if (S.jviewFor !== '') { S.jviewFor = ''; v.innerHTML = `<div class="empty">Select a job, or start one with <kbd>N</kbd>.</div>`; } return; }
  if (S.jviewFor !== t.id) {
    S.jviewFor = t.id; S.jbodyFor = null; S.jbodyKey = null; S.followFiles = []; S.rerate = false; S.threadFrom = {};
    v.innerHTML = `<div class="jhead" id="jhead"></div><div id="jban"></div><div class="tabs" id="jtabs"></div><div class="jbody" id="jbody"></div><div class="jlive" id="jlive" aria-live="polite"></div><div id="jneed" role="region" aria-label="Needs you"></div>
      <div class="composer"><textarea id="jtext"></textarea><div class="files" id="jfiles"></div><div id="jDeeper"></div><div class="row"><button class="btn sm ibtn" data-act="attachJob" title="Attach files" aria-label="Attach files">${ic('clip')}</button>${undoBtns('jtext')}<button class="btn sm" data-act="deepen" data-box="jtext" data-note="jDeeper" title="Rewrite this draft as a deeper version of the same task. You review it before anything runs.">Deeper</button><span class="hint" id="jhint" style="flex:1"></span><span id="jsend" class="hint"></span><button class="btn pri sm" data-act="jobSend">Send</button></div></div>`;
    $('#jbody').addEventListener('scroll', (e) => { if (S.jtab === 'thread' && !S.replay && e.target.scrollTop < 80 && e.target.querySelector(':scope > .threadmore')) threadMore(S.job); }, { passive: true });
    wireDrop($('#jtext'), () => S.followFiles, () => { $('#jfiles').innerHTML = S.followFiles.map((p) => fileChip(p, true)).join(''); });
    const box = $('#jtext');
    box.value = S.compose[t.id] || '';
    wireUndo(box, 'jtext:' + t.id);
    box.oninput = () => { if (box.value) S.compose[t.id] = box.value; else delete S.compose[t.id]; setPref('compose', JSON.stringify(S.compose)); };
    box.onkeydown = (e) => {
      if (e.key === 'ArrowUp' && !box.value && !e.shiftKey && !e.ctrlKey) { e.preventDefault(); ACT.recallMsg(); return; }
      if (e.key !== 'Enter' || e.isComposing) return;
      const ctrl = pref('sendKey', 'enter') === 'ctrl';
      if (ctrl ? (e.ctrlKey || e.metaKey) : !e.shiftKey && !e.ctrlKey) { e.preventDefault(); ACT.jobSend(); }
    };
  }
  if (S.app === 'jobs') markSeen(t);
  const owner = t.direct || t.assignees.find((k) => k !== S.root);
  const canWrap = owner && S.roles[owner] && S.roles[owner].handoffs && t.status !== 'scheduled';
  const people = [...new Set([t.direct, ...t.assignees].filter((k) => k && k !== S.root))];
  $('#jhead').innerHTML = `<h2><button class="btn sm jback" data-act="jobBack" aria-label="Back to the job list">‹ Jobs</button><span class="hint mono">#${t.n}</span><span class="jt" title="${esc(t.title)}">${esc(t.title)}</span>${pill(t.status)}<span style="flex:1"></span>
      ${t.status === 'open' ? '<button class="btn sm" data-act="pause">Pause</button><button class="btn sm danger" data-act="stop">Stop</button>' : ''}${t.status === 'paused' ? '<button class="btn sm pri" data-act="resume">Resume</button><button class="btn sm danger" data-act="stop">Stop</button>' : ''}
      ${!['stopped', 'failed'].includes(t.status) ? '<button class="btn sm" data-act="thenJob" title="Start another job when this one is done, with its result">Then…</button>' : ''}${jobGithubHtml(t)}${!['open', 'paused'].includes(t.status) ? `<button class="btn sm" data-act="archive">${t.archived ? 'Unarchive' : 'Archive'}</button>` : ''}${canWrap ? `<button class="btn sm" data-act="wrapUp" title="Ask ${esc(who(owner))} to save the project handoff and sum up">Wrap up</button>` : ''}<button class="btn sm" data-act="delJob">Delete</button></h2>
    <div class="kv"><span>cost <b>${money(t.costUsd)}</b>${t.budgetUsd != null ? ` of ${money(t.budgetUsd)}` : ''}</span>${t.costUsd && ticketShare(t.costUsd) ? `<span>limits <b>${ticketShare(t.costUsd)}</b></span>` : ''}${t.plan && ['approved', 'changed'].includes(t.plan.status) && t.plan.estimateUsd > 0 ? `<span title="What the job has spent since its plan was approved, against the plan's estimate">plan est. <b>${money(t.plan.estimateUsd)}</b> → <b>${money(Math.max(0, (t.costUsd || 0) - (t.plan.costAtDecision || 0)))}</b>${t.closedAt ? '' : ' so far'}</span>` : ''}<span>owner <b>${esc(people.map(who).join(', ') || 'routing')}</b></span>${t.project ? `<span>project <b>${esc(t.project)}</b></span>` : ''}<span>lead effort <b>${esc(t.leadEffort || 'high')}</b></span><span>opened <b>${ago(t.createdAt)}</b></span>${t.closedAt ? `<span>took <b>${dur(t.closedAt - t.createdAt)}</b></span>` : ''}</div>`;
  const q = t.waiting;
  const banHtml = failBanner(t) + stuckBanner(t) + handoffBanner(t) + (t.overBudget && t.status === 'open' ? `<div class="banner"><b>Paused at the budget.</b> ${money(t.costUsd)} of ${money(t.budgetUsd)} spent. <div class="row"><button class="btn pri sm" data-act="budget" data-add="5">+ $5</button><button class="btn sm" data-act="budget" data-add="10">+ $10</button><button class="btn sm danger" data-act="stop">Stop job</button></div></div>` : '')
    + (t.status === 'paused' ? '<div class="banner"><b>Paused.</b> Nothing runs on this job until you resume it.</div>' : '')
    + (t.status === 'scheduled' ? `<div class="banner"><b>${t.heldBy === 'night' ? 'In the overnight queue.' : t.heldBy === 'chain' ? 'Waiting.' : 'Scheduled.'}</b> ${heldText(t)} <div class="row"><button class="btn pri sm" data-act="startNow">Start now</button></div></div>` : '')
    + linksHtml(t);
  const ban = $('#jban');
  if (ban.dataset.h !== banHtml) { ban.innerHTML = banHtml; ban.dataset.h = banHtml; }
  const need = $('#jneed');
  const needHtml = needYouHtml(t);
  if (need.dataset.h !== needHtml) {
    const note = $('#planNote') && $('#planNote').value;
    const scrolls = [...need.querySelectorAll('.plantext, .md')].map((x) => x.scrollTop);
    need.innerHTML = needHtml; need.dataset.h = needHtml;
    if (note && $('#planNote')) $('#planNote').value = note;
    [...need.querySelectorAll('.plantext, .md')].forEach((x, k) => { x.scrollTop = scrolls[k] || 0; });
  }
  const nCh = (t.changes || []).length;
  $('#jtabs').innerHTML = [['thread', 'Thread'], ['tree', 'Process tree'], ['changes', `Changes${nCh ? ` (${nCh})` : ''}`], ['preview', 'Preview'], ['timeline', 'Timeline'], ['hardware', 'Hardware']].map(([k, l]) => `<button class="${S.jtab === k ? 'on' : ''}" data-act="jtab" data-tab="${k}">${l}</button>`).join('');
  $('#jtext').placeholder = q ? `Answer ${who(q.from)}…` : t.status === 'open' ? 'Add to this job…' : 'Reply to reopen this job…';
  $('#jhint').textContent = (q ? `Answers ${who(q.from)}.` : `Goes to ${who(t.direct || (t.assignees.length === 1 ? t.assignees[0] : S.root))}.`) + (pref('sendKey', 'enter') === 'ctrl' ? ' Ctrl+Enter sends.' : ' Enter sends, Shift+Enter adds a line.') + (queuedFid(t) ? ' ↑ edits your queued message.' : '');
  const key = `${t.id}|${S.jtab}|${t.thread.length}|${threadFrom(t)}|${t.verify ? t.verify.status + (t.verify.runs || []).length : ''}|${t.plan && t.plan.criteria ? t.plan.criteria.map((c) => c.at || 0).join() : ''}|${t.reviewer ? t.reviewer.status : ''}|${t.walkthrough ? t.walkthrough.status + t.walkthrough.at : ''}|${t.workspace ? t.workspace.status : ''}|${S.ws && S.ws.id === t.id && S.ws.r ? 'w' : ''}|${queuedFid(t)}|${t.status}|${(t.commands || []).map((c) => c.status).join()}|${(t.access || []).map((r) => r.status).join()}|${nCh}|${(t.changes || []).map((c) => c.revertedAt || 0).join()}|${t.rating ? t.rating.score : 0}|${S.rerate}|${S.replay ? Math.round(S.replay.t / 1000) : ''}|${S.jtab === 'hardware' ? Math.floor(Date.now() / 4000) : ''}${S.jtab === 'tree' || S.jtab === 'timeline' ? Math.floor(Date.now() / 5000) + Object.values(S.agents).map((a) => a.status).join('') : ''}`;
  if (key === S.jbodyKey) return;
  S.jbodyKey = key;
  const body = $('#jbody');
  if (S.jtab === 'thread') {
    const closed = ['done', 'failed', 'interrupted', 'stopped'].includes(t.status) && t.answer;
    const rate = !closed || (!t.rating && !S.rerate && !rateAsked(t)) ? '' : (t.rating && !S.rerate ? `<div class="sec">You rated this ${t.rating.score > 0 ? thumb(true) : thumb(false)}${t.rating.note ? `: “${esc(t.rating.note)}”` : ''} <a class="hint" data-act="rerate">change</a></div>`
      : `<div class="sec"><div class="label">How was this answer?</div><div class="row" style="margin-top:0"><input class="in" id="rateNote" placeholder="Optional: what was good or missing" style="flex:1;min-width:160px"><button class="btn sm" data-act="rate" data-s="1">${thumb(true)}</button><button class="btn sm" data-act="rate" data-s="-1">${thumb(false)}</button></div><div class="hint" style="margin-top:4px">Goes to the lead as feedback. <a data-act="rateSkip" data-id="${t.id}">Don't ask for this job</a></div></div>`);
    const same = S.jbodyFor === t.id;
    const prevLen = S.jbodyLen || 0;
    const fresh = same ? t.thread.slice(prevLen) : [];
    const mine = fresh.some((e) => ['user', 'followup', 'reply'].includes(e.kind));
    const jump = stickyRender(body, same && !mine, () => { body.innerHTML = threadHtml(t) + '<div id="jdraft"></div>' + criteriaCard(t) + verifyCard(t) + workspaceCard(t) + changesCard(t) + rate; });
    if (!same) body.scrollTop = q ? 0 : body.scrollHeight;
    else if (jump && fresh.some((e) => FOREGROUND.includes(e.kind) && !['user', 'followup', 'reply'].includes(e.kind))) newPill(body, fresh.length);
    S.jbodyFor = t.id; S.jbodyLen = t.thread.length;
  } else if (S.jtab === 'tree') {
    getTimeline(t).then((tl) => { if (S.job === t.id && S.jtab === 'tree') body.innerHTML = `<div class="hint" style="margin:10px 0">Who started whom on this job, with each process's state and its cost here. Click a process to inspect it.</div>${jobTreeHtml(t, tl)}`; });
  } else if (S.jtab === 'changes') renderChanges(t, body);
  else if (S.jtab === 'preview') renderPreview(t, body);
  else if (S.jtab === 'hardware') renderHardware(t, body);
  else renderTimeline(t, body).then(() => { if (S.job === t.id && S.jtab === 'timeline' && t.traceId && !body.querySelector('[data-act=downloadTrace]')) { const html = `<button class="btn sm" data-act="downloadTrace" data-id="${t.id}" data-n="${t.n}" title="This job's spans as OpenTelemetry JSON">Export trace</button> `, replay = [...body.querySelectorAll('button')].find((b) => /Replay/.test(b.textContent)); if (replay) replay.insertAdjacentHTML('beforebegin', html); else body.insertAdjacentHTML('afterbegin', html); } });
}
// The guided tour of a job's changes (lib/walkthrough.js).
function walkthroughHtml(t, list) {
  const shown = list.filter((c) => c.state !== 'unchanged');
  if (!shown.length) return '';
  const W = t.walkthrough;
  const startBtn = (label) => `<button class="btn sm" data-act="wtStart" title="One Sonnet call, usually a few cents">${label}</button>`;
  if (!W) return `<div class="wtcard"><div class="row" style="margin:0"><span class="hint" style="flex:1">Reviewing this? Get the files in a sensible reading order, with why each one changed.</span>${startBtn('Walk me through it')}</div></div>`;
  if (W.status === 'running') return '<div class="wtcard"><b>Reading the changes…</b> <span class="hint">the tour appears here in a moment.</span></div>';
  if (W.status === 'failed') return `<div class="wtcard"><div class="row" style="margin:0"><span style="flex:1">The walkthrough didn't work: ${esc(W.error || 'unknown problem')}</span>${startBtn('Try again')}</div></div>`;
  const sig = shown.map((c) => `${c.path}:${c.added}:${c.removed}`).join('|');
  const steps = W.steps;
  const i = Math.max(0, Math.min(steps.length - 1, (S.wtStep || {})[t.id] || 0));
  const s = steps[i];
  const c = list.find((x) => x.path === s.path);
  const stale = W.sig !== sig;
  return `<div class="wtcard"><div class="row" style="margin:0 0 6px"><b style="flex:1">Walkthrough · step ${i + 1} of ${steps.length}</b><button class="btn sm" data-act="wtGo" data-to="${i - 1}" ${i ? '' : 'disabled'}>← Back</button><button class="btn sm ${i < steps.length - 1 ? 'pri' : ''}" data-act="wtGo" data-to="${i + 1}" ${i < steps.length - 1 ? '' : 'disabled'}>Next →</button></div>
    ${i === 0 && W.intro ? `<div class="wtintro">${esc(W.intro)}</div>` : ''}
    ${stale ? `<div class="banner" style="margin:6px 0">The changes have moved on since this tour. ${startBtn('Make a new one')}</div>` : ''}
    <div class="p mono"><bdi>${esc(s.path)}</bdi></div>
    ${s.missed ? '<div class="hint">The tour left this file out, so you get its diff with no explanation.</div>' : `<div class="wtwhy">${esc(s.why)}</div>`}
    ${s.look ? `<div class="wtlook"><b>Worth checking:</b> ${esc(s.look)}</div>` : ''}
    ${(W.cut || []).includes(s.path) ? '<div class="hint">This file\'s diff was too long to read in full, so the explanation may be partial.</div>' : ''}
    ${c && c.diff ? `<pre class="diff">${diffHtml(c.diff)}</pre>` : '<div class="hint">No diff to show for this file now.</div>'}
    <div class="hint" style="margin-top:6px">Tour cost ${money(W.costUsd || 0)}, added to this job.</div></div>`;
}
// A diff you can comment on: every line knows its file and line number; your comments wait on the job until you send
// them to the lead as one follow-up (S.review[job id] = [{ path, line, code, text }]).
function reviewDiffHtml(text, path, notes) {
  let oldN = 0, newN = 0;
  return String(text || '').split('\n').map((raw, i) => {
    const h = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if (h) { oldN = Number(h[1]); newN = Number(h[2]); return `<span class="hh">${esc(raw)}</span>`; }
    if (raw.startsWith('+++') || raw.startsWith('---')) return esc(raw) + '\n';
    const kind = raw.startsWith('+') ? 'a' : raw.startsWith('-') ? 'd' : '';
    const line = kind === 'd' ? oldN : newN;
    if (kind === 'd') oldN++; else if (kind === 'a') newN++; else { oldN++; newN++; }
    const mine = notes.filter((n) => n.path === path && n.i === i);
    return `<span class="dl ${kind}" data-act="diffNote" data-path="${esc(path)}" data-i="${i}" data-line="${line}" data-tip="Click to comment on this line"><i class="ln">${line || ''}</i>${esc(raw) || ' '}</span>${mine.map((n) => `<span class="dnote"><b>You:</b> ${esc(n.text)} <a data-act="diffNoteDel" data-id="${n.id}" title="Remove this comment">remove</a></span>`).join('')}`;
  }).join('');
}
function reviewMessage(notes) {
  return `Review comments on your changes (${notes.length}). Address each one, then tell me what you changed:\n\n${notes.map((n, k) => `${k + 1}. \`${n.path}\`${n.line ? ` line ${n.line}` : ''}\n   > ${n.code.slice(0, 200)}\n   ${n.text}`).join('\n\n')}`;
}
// Committing a job's changes (lib/commit.js): you review the files and the drafted message, then commit. Never pushed.
function commitCardHtml(t) {
  const done = t.commit ? `<div class="wcard"><b>${ic('check')} Committed</b> <code>${esc(t.commit.sha.slice(0, 8))}</code> <span class="hint">on ${esc(t.commit.branch)} · ${t.commit.files} file${t.commit.files === 1 ? '' : 's'} · ${ago(t.commit.at)} · not pushed</span><div class="hint">${esc(t.commit.subject)}</div></div>` : '';
  const C = S.commit && S.commit.id === t.id ? S.commit : null;
  if (!C) return done;
  if (!C.pv) return `${done}<div class="wcard">${skel(3)}</div>`;
  if (!C.pv.can) return `${done}<div class="wcard"><b>Nothing to commit.</b> <span class="hint">${esc(C.pv.why)}</span> <a data-act="commitClose">close</a></div>`;
  const pv = C.pv;
  return `${done}<div class="wcard commitcard"><div class="vh"><b>Commit to ${esc(pv.branch)}</b><span class="hint">${esc(String(pv.repo).replace(/^\/home\/[^/]+/, '~'))}</span></div>
    <textarea id="commitMsg" rows="6" aria-label="Commit message" spellcheck="true">${esc(C.message != null ? C.message : pv.message)}</textarea>
    <div class="cfiles">${pv.files.map((f) => `<label class="chk"><input type="checkbox" class="commitFile" value="${esc(f.path)}" ${C.off && C.off.has(f.path) ? '' : 'checked'}> <span class="pill">${esc(f.status)}</span> <code>${esc(f.path)}</code></label>`).join('')}</div>
    <div class="hint">Only the ticked files are committed${pv.others ? `; ${pv.others} other changed file${pv.others === 1 ? '' : 's'} in the project stay${pv.others === 1 ? 's' : ''} as ${pv.others === 1 ? 'it is' : 'they are'}` : ''}. Nothing is pushed.</div>
    <div class="row"><button class="btn pri sm" data-act="commitDo">Commit</button><button class="btn sm" data-act="commitClose">Cancel</button></div></div>`;
}
async function renderChanges(t, body) {
  const list = await api('GET', `/api/tickets/${t.id}/changes`).catch((e) => ({ error: e.message }));
  if (S.job !== t.id || S.jtab !== 'changes') return;
  if (list.error) { body.innerHTML = `<div class="empty">${esc(list.error)}</div>`; return; }
  if (!list.length) { body.innerHTML = '<div class="empty">No files changed on this job.</div>'; return; }
  const live = list.filter((c) => c.state !== 'unchanged').length;
  S.review = S.review || {};
  const notes = S.review[t.id] || [];
  const openFiles = new Set([...body.querySelectorAll('details.dfile[open]')].map((d) => d.dataset.path));
  const bar = notes.length ? `<div class="reviewbar"><b>${notes.length} comment${notes.length === 1 ? '' : 's'}</b><span class="hint" style="flex:1">They go to the lead together, as one follow-up.</span><button class="btn sm" data-act="diffNotesClear">Discard</button><button class="btn pri sm" data-act="diffNotesSend">Send to the lead</button></div>` : '';
  body.innerHTML = walkthroughHtml(t, list) + bar + `<div class="row"><span class="hint" style="flex:1">${live} of ${list.length} file${list.length === 1 ? '' : 's'} differ from before this job. Click a line to comment on it. Undo restores the copy saved before the first edit here (it never touches git).</span>${live && !['open', 'paused'].includes(t.status) ? `<button class="btn sm" data-act="commitOpen" title="Commit this job's files with a message you review. Nothing is pushed.">${t.commit ? 'Commit again…' : 'Commit…'}</button>` : ''}${live ? '<button class="btn sm danger" data-act="revert" data-path="">Undo all</button>' : ''}</div>${commitCardHtml(t)}` +
    list.map((c) => {
      const count = notes.filter((n) => n.path === c.path).length;
      return `<div class="diffhead">${pill(c.state === 'unchanged' ? 'queued' : c.state === 'deleted' ? 'failed' : 'done', c.state === 'unchanged' ? (c.revertedAt ? 'undone' : 'same') : c.state)}<span class="p" title="${esc(c.path)}"><bdi>${esc(c.path)}</bdi></span>${count ? `<span class="pill s-ask">${count} comment${count === 1 ? '' : 's'}</span>` : ''}<span class="hint mono">+${c.added} −${c.removed}</span>${c.state !== 'unchanged' ? `<button class="btn sm" data-act="revert" data-path="${esc(c.path)}">Undo</button>` : ''}</div>
        <div class="hint">by ${esc(c.by.join(', '))}</div>${c.diff ? `<details class="dfile" data-path="${esc(c.path)}" ${list.length <= 3 || count || openFiles.has(c.path) ? 'open' : ''}><summary>diff</summary><pre class="diff review">${reviewDiffHtml(c.diff, c.path, notes)}</pre></details>` : ''}`;
    }).join('');
}
async function renderTimeline(t, body) {
  const tl = await getTimeline(t);
  if (S.job !== t.id || S.jtab !== 'timeline' || !tl) return;
  if (!tl.rows.length) { body.innerHTML = '<div class="empty">Nobody has worked on this job yet.</div>'; return; }
  const t0 = tl.start, t1 = Math.max(tl.end || Date.now(), ...tl.rows.flatMap((r) => r.spans.map((sp) => sp.end || Date.now())));
  const span = Math.max(1000, t1 - t0);
  const x = (v) => Math.max(0, Math.min(100, ((v - t0) / span) * 100));
  if (S.wantReplay && !S.replay) { S.wantReplay = false; S.replay = { job: t.id, t: t0, t0, t1, speed: 30, playing: true }; }
  const R = S.replay && S.replay.job === t.id ? S.replay : null;
  // Leads first, each specialist under whoever started it.
  const byStart = (a, b) => (b.resident - a.resident) || (a.spans[0].start - b.spans[0].start);
  const ids = new Set(tl.rows.map((r) => r.id));
  const rows = [];
  const place = (r, depth) => { rows.push({ ...r, depth }); tl.rows.filter((c) => c.parentId === r.id).sort(byStart).forEach((c) => place(c, depth + 1)); };
  tl.rows.filter((r) => !r.parentId || !ids.has(r.parentId) || r.resident).sort(byStart).forEach((r) => place(r, 0));
  for (const r of tl.rows) if (!rows.some((x) => x.id === r.id)) rows.push({ ...r, depth: 0 });
  const end = (v) => v || Date.now();
  // The ruler: five to eight ticks at a round step, labelled as time since the job started.
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400].map((v) => v * 1000).find((v) => span / v <= 8) || 86400000;
  const ticks = []; for (let v = 0; v <= span; v += step) ticks.push(v);
  const ruler = `<div class="r axis"><span class="who"></span><div class="lane">${ticks.map((v) => `<span class="tick" style="left:${(v / span) * 100}%">${v ? '+' + dur(v) : clock(t0)}</span>`).join('')}</div><span class="num" style="width:56px"></span></div>`;
  const grid = ticks.map((v) => `<i class="gl" style="left:${(v / span) * 100}%"></i>`).join('');
  const cursor = R ? `<i class="cursor" style="left:${x(R.t)}%"></i>` : '';
  const waits = tl.waits || [], checks = tl.checks || [];
  const waitMs = waits.reduce((s0, w) => s0 + (end(w.end) - w.start), 0);
  const youLane = waits.length ? `<div class="r"><span class="who">You</span><div class="lane">${grid}${waits.map((w) => { const a = x(w.start), b = x(end(w.end)); return `<i class="spn wait ${w.end ? '' : 'live'}" style="left:${a}%;width:${Math.max(0.6, b - a)}%" data-tip="${esc(`${w.kind === 'plan' ? 'A plan waited for your decision' : 'A question waited for your answer'} · ${dur(end(w.end) - w.start)}${w.decision ? ' · ' + w.decision : ''} · ${w.text}`)}"></i>`; }).join('')}${cursor}</div><span class="num hint" style="width:56px">${dur(waitMs)}</span></div>` : '';
  const checkLane = checks.length ? `<div class="r"><span class="who">Checks</span><div class="lane">${grid}${checks.map((c) => `<b class="mark ${c.ok ? 'ok' : 'bad'}" style="left:${x(c.t)}%" data-tip="${esc(`${clock(c.t)} · ${c.text}`)}">${c.ok ? '✓' : '✕'}</b>`).join('')}${cursor}</div><span class="num hint" style="width:56px">${checks.filter((c) => !c.ok).length ? `${checks.filter((c) => !c.ok).length} failed` : 'passed'}</span></div>` : '';
  const toolKind = (n) => (/^(Edit|MultiEdit|Write|NotebookEdit)$/.test(n) ? 'edit' : /^(Bash|script|run_command)$/.test(n) ? 'run' : /^(Read|Grep|Glob|WebSearch|WebFetch|search_|office_)/.test(n) ? 'read' : 'office');
  const agentLane = (r) => `<div class="r"><span class="who" style="padding-left:${r.depth * 12}px" data-act="sel2" data-id="${r.id}" data-tip="${esc(`${r.persona} · ${r.model}`)}">${r.depth ? '└ ' : ''}${esc(r.persona)}</span><div class="lane tall">${grid}${r.spans.map((sp) => { const a = x(sp.start), b = x(end(sp.end)); return `<i class="spn ${r.resident ? 'res' : ''} ${sp.ok === false ? 'bad' : ''} ${sp.running ? 'live' : ''}" style="left:${a}%;width:${Math.max(0.6, b - a)}%" data-tip="${esc(r.persona)} · ${dur(end(sp.end) - sp.start)} · ${sp.running ? 'working' : money(sp.costUsd)}"></i>`; }).join('')}${(r.tools || []).map((c) => { const a = x(c.start), b = x(c.end); return `<i class="tool k-${toolKind(c.name)} ${c.ok ? '' : 'bad'}" style="left:${a}%;width:${Math.max(0.25, b - a)}%" data-tip="${esc(`${c.name} · ${dur(c.end - c.start)}${c.ok ? '' : ' · failed'} · ${clock(c.start)}`)}"></i>`; }).join('')}${cursor}</div><span class="num" style="width:56px">${money(r.spans.reduce((s0, sp) => s0 + sp.costUsd, 0))}</span></div>`;
  // Where the time went: tools by total time, across everyone on the job.
  const agg = {};
  for (const r of rows) for (const c of r.tools || []) { const g = agg[c.name] || (agg[c.name] = { name: c.name, calls: 0, ms: 0, failed: 0 }); g.calls++; g.ms += c.end - c.start; if (!c.ok) g.failed++; }
  const top = Object.values(agg).sort((a, b) => b.ms - a.ms).slice(0, 8), topMs = Math.max(1, ...top.map((g) => g.ms));
  const workMs = rows.reduce((s0, r) => s0 + r.spans.reduce((q, sp) => q + (end(sp.end) - sp.start), 0), 0);
  const where = `<div class="tlsum"><div><div class="label">Where the time went</div><div class="ostats"><div><div class="big">${dur(span)}</div><div class="hint">start to ${tl.end ? 'finish' : 'now'}</div></div><div><div class="big">${dur(workMs)}</div><div class="hint">agents working${rows.length > 1 ? ` (${rows.length} agents, added up)` : ''}</div></div>${waits.length ? `<div><div class="big">${dur(waitMs)}</div><div class="hint">waiting for you · ${pct(Math.min(1, waitMs / span))} of the job</div></div>` : ''}</div></div>
    ${top.length ? `<div><div class="label">Tools by time</div>${top.map((g) => `<div class="hbar"><span class="n"><i class="tkey k-${toolKind(g.name)}"></i>${esc(g.name)}</span><span class="t" data-tip="${esc(`${g.name}: ${g.calls} call${g.calls === 1 ? '' : 's'}, ${dur(g.ms)} in all${g.failed ? `, ${g.failed} failed` : ''}`)}"><i class="k-${toolKind(g.name)}" style="width:${(g.ms / topMs) * 100}%"></i></span><span class="v">${g.calls}× · ${dur(g.ms)}</span></div>`).join('')}</div>` : ''}</div>`;
  body.innerHTML = `<div class="row"><span class="hint" style="flex:1">${whenAt(t0)} → ${tl.end ? whenAt(tl.end) : 'now'} · ${dur(span)}</span>
      ${R ? `<button class="btn sm" data-act="rpPlay">${R.playing ? '⏸ Pause' : '▶ Play'}</button><select id="rpSpeed">${[10, 30, 120].map((v) => `<option value="${v}" ${R.speed === v ? 'selected' : ''}>${v}×</option>`).join('')}</select><button class="btn sm" data-act="rpExit">Exit replay</button>` : '<button class="btn sm" data-act="replay">▶ Replay</button>'}</div>
    ${R ? `<input type="range" id="rpSeek" min="0" max="1000" value="${Math.round(((R.t - t0) / span) * 1000)}" style="width:100%"><div class="hint mono">${new Date(R.t).toLocaleTimeString()} · +${dur(R.t - t0)}</div>` : ''}
    <div class="tl">${ruler}${youLane}${rows.map(agentLane).join('')}${checkLane}</div>
    <div class="hint tlkey"><span><i class="sw res"></i>lead</span><span><i class="sw"></i>specialist</span><span><i class="sw bad"></i>did not finish</span><span><i class="sw wait"></i>waiting for you</span><span><i class="tkey k-read"></i>reading and searching</span><span><i class="tkey k-edit"></i>editing</span><span><i class="tkey k-run"></i>commands and scripts</span><span><i class="tkey k-office"></i>office tools</span></div>
    ${R ? `<div class="label" style="margin-top:14px">Process tree at this moment</div>${jobTreeHtml(t, tl, R.t)}<div class="label" style="margin-top:14px">What had happened by then</div>${threadHtml(t, R.t)}` : `${where}${linkedJobsHtml(t)}<div class="hint" style="margin-top:8px">Replay steps through the job: the process tree and the thread as they were at each moment.</div>`}`;
  const seek = $('#rpSeek');
  if (seek) seek.oninput = (e) => { R.t = t0 + (span * Number(e.target.value)) / 1000; R.playing = false; S.jbodyKey = null; dirty(); };
  const sp = $('#rpSpeed');
  if (sp) sp.onchange = (e) => { R.speed = Number(e.target.value); };
}
