'use strict';
// Projects: where each project stands, and what the office remembers about it.
// ================================================================ app: Projects
function boardProject(lead) { const p = S.projects.find((x) => x.department === lead && x.keywordsFromSubfolders); return p ? p.name : undefined; }
async function loadBoard(force) {
  if (!force && S.board && Date.now() - S.boardAt < 15000) return S.board;
  S.boardAt = Date.now();
  S.board = await api('GET', '/api/projects-board').catch(() => S.board || []);
  return S.board;
}
// The first list after a line that mentions "next" (a heading, bold label or plain line).
function nextSteps(state) {
  const lines = String(state || '').split('\n');
  const at = lines.findIndex((l) => /\bnext\b/i.test(l) && !/^\s*(?:[-*]|\d+[.)])\s/.test(l));
  const items = [];
  for (const l of at >= 0 ? lines.slice(at + 1) : []) {
    const m = l.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/);
    if (m) items.push(plainText(m[1]));
    else if (items.length || (l.trim() && !/^\s*$/.test(l))) break;
  }
  return items.slice(0, 4);
}
APPS.projects = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="toolbar"><h1>Projects</h1><input class="in" id="boardQ" placeholder="Filter projects…" value="${esc(S.boardQ)}" style="width:220px"><span class="hint" style="flex:1">Where each personal project stands, from its handoff. Continue starts a job that picks up there.</span><button class="btn sm" data-act="boardRefresh">Refresh</button></div>
      <div class="page"><div id="board">${skel(6, "cards")}</div><div id="pmem"></div></div></div>`;
    renderProjectMemory();
    $('#boardQ').oninput = (e) => { S.boardQ = e.target.value; APPS.projects.update(); };
    loadBoard(true).then(() => APPS.projects.update());
  },
  update() {
    const el = $('#board');
    if (!el || !S.board) return;
    if (Date.now() - S.boardAt > 15000) loadBoard().then(() => { if (S.app === 'projects') APPS.projects.update(); });
    const q = S.boardQ.toLowerCase();
    const list = S.board.filter((c) => !q || [c.name, c.about, c.handoff ? c.handoff.state : ''].join(' ').toLowerCase().includes(q));
    const active = list.filter((c) => c.handoff || c.jobs);
    const other = list.filter((c) => !c.handoff && !c.jobs);
    const card = (c) => {
      const next = c.handoff ? nextSteps(c.handoff.state) : [];
      const last = c.handoff && c.handoff.last ? c.handoff.last.split('\n') : null;
      const open = S.boardOpen === c.name;
      return `<div class="pcard"><div class="row" style="margin:0;align-items:baseline"><h3>${esc(c.name)}</h3>${c.open ? pill('running', `${c.open} open`) : ''}<span style="flex:1"></span><button class="btn pri sm" data-act="boardContinue" data-name="${esc(c.name)}" data-lead="${esc(c.lead)}">${c.handoff ? 'Continue' : 'Start'}</button></div>
        ${c.about ? `<div class="hint">${esc(c.about)}</div>` : ''}
        <div class="kv" style="margin-top:6px">${c.handoff ? `<span title="${esc(c.handoff.updated || '')}">updated <b>${esc(c.handoff.updated ? agoDay(c.handoff.updated) : '?')}</b></span><span><b>${c.handoff.sessions}</b> session${c.handoff.sessions === 1 ? '' : 's'}</span>` : '<span>no handoff yet</span>'}<span><b>${c.jobs}</b> job${c.jobs === 1 ? '' : 's'}</span><span><b>${money(c.costUsd)}</b></span>${c.lastJob ? `<span><a data-act="openJob" data-id="${c.lastJob.id}">#${c.lastJob.n}</a> ${pill(c.lastJob.status)}</span>` : ''}</div>
        ${next.length ? `<div class="label" style="margin-top:8px">Next steps</div><ol class="steps">${next.map((x) => `<li>${esc(short(x, 160))}</li>`).join('')}</ol>` : ''}
        ${last ? `<div class="label" style="margin-top:8px">Last session</div><div class="hint">${esc(last[0].replace(/^###\s*/, ''))}</div><div>${esc(short(plainText(last.slice(1).join(' ')), 220))}</div>` : ''}
        ${c.handoff ? `<div style="margin-top:8px"><a data-act="boardOpen" data-name="${esc(c.name)}">${open ? '▾ hide' : '▸ full handoff'}</a></div>${open ? `<div class="md" style="margin-top:6px;max-height:360px;overflow:auto">${mdRich(c.handoff.state)}</div>` : ''}` : ''}</div>`;
    };
    el.innerHTML = (active.length ? `<div class="pgrid">${active.map(card).join('')}</div>` : '<div class="empty">No project has a handoff or a job yet. Start one below, or name a project in a new job.</div>')
      + (other.length ? `<div class="label" style="margin-top:18px">Other projects</div><div class="plist">${other.map((c) => `<div class="row" style="margin:0;padding:6px 0;border-bottom:1px solid var(--line)"><b style="min-width:200px">${esc(c.name)}</b><span class="hint" style="flex:1">${esc(c.about || '')}</span><button class="btn sm" data-act="boardContinue" data-name="${esc(c.name)}" data-lead="${esc(c.lead)}">Start</button></div>`).join('')}</div>` : '');
  },
};

// What the office remembers per project (lib/project-memory.js): the user's standing instructions, decisions and known
// failures the agents recorded, and one line per finished job. Rendered on its own so the board's refreshes keep typing.
const PM_KIND = { instruction: ['your instruction', 'accent'], decision: ['decision', 'deleg'], failure: ['known failure', 'fail'], outcome: ['past job', 'idle'] };
function renderProjectMemory() {
  const el = $('#pmem');
  if (!el) return;
  const names = S.projects.filter((p) => !p.keywordsFromSubfolders).map((p) => p.name);
  if (!names.length) { el.innerHTML = ''; return; }
  const cur = names.includes(S.pmProject) ? S.pmProject : names[0];
  S.pmProject = cur;
  const list = S.pm && S.pm.project === cur ? S.pm.list : null;
  if (!list) api('GET', `/api/projects/${encodeURIComponent(cur)}/memory`).then((l) => { S.pm = { project: cur, list: l }; renderProjectMemory(); }).catch(() => {});
  const shown = (list || []).filter((e) => S.pmKind ? e.kind === S.pmKind : e.kind !== 'outcome' || S.pmAll);
  el.innerHTML = `<div class="card pmem"><h3>${ic('memory')} What the office remembers about <select id="pmSel" aria-label="Project">${names.map((n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></h3>
    <div class="hint">New jobs on this project get your instructions and only the entries relevant to them, not the whole history. Agents add decisions and known failures; the office adds a line for every finished job.</div>
    <div class="row pmadd"><input class="in" id="pmText" placeholder="Add an instruction, e.g. Use pnpm, never npm" style="flex:1"><button class="btn sm pri" data-act="pmAdd">Add</button></div>
    <div class="chips" style="margin:8px 0">${[['', 'All but past jobs'], ['instruction', 'Instructions'], ['decision', 'Decisions'], ['failure', 'Known failures'], ['outcome', 'Past jobs']].map(([k, l]) => `<button class="chip ${((S.pmKind || '') === k) ? 'on' : ''}" data-act="pmKind" data-k="${k}">${l}</button>`).join('')}</div>
    ${!list ? skel(3) : shown.length ? shown.slice(0, 60).map((e) => `<div class="li pmrow"><span class="pill" style="--c:var(--${PM_KIND[e.kind][1]})">${PM_KIND[e.kind][0]}</span><span style="flex:1;min-width:0">${esc(e.text)}</span><span class="hint">${e.ticketN ? `<a data-act="openJobN" data-n="${e.ticketN}">#${e.ticketN}</a> · ` : ''}${ago(e.t)}</span><button class="btn sm" data-act="pmDel" data-id="${e.id}" title="Forget this">Forget</button></div>`).join('')
      : '<div class="hint">Nothing remembered yet.</div>'}</div>`;
  $('#pmSel').onchange = (e) => { S.pmProject = e.target.value; S.pm = null; renderProjectMemory(); };
  $('#pmText').onkeydown = (e) => { if (e.key === 'Enter') ACT.pmAdd(); };
}
