'use strict';
// New job: the composer, who will take it, templates, the first job, chains and forks.
// ================================================================ app: New job
APPS.newjob = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="toolbar"><h1>New job</h1><span class="hint">Describe the task or paste the bug report. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> sends.</span></div>
      <div class="page"><div style="max-width:820px">
        <div id="njLinkBox"></div>
        <div class="chips" id="njTpl"></div>
        <div class="chips" id="njChips"></div>
        <textarea id="njText" style="min-height:200px" placeholder="What should the agents do?"></textarea>
        <div class="files" id="njFiles"></div><div id="njDeeper"></div>
        <div class="row"><select id="njProject"></select><select id="njPriority" title="Which waiting job goes first"><option value="normal">priority: normal</option><option value="urgent">urgent</option><option value="low">low</option></select><select id="njEffort" title="How hard the lead thinks on this job"><option value="">lead effort: auto</option><option value="medium">medium</option><option value="high">high</option><option value="xhigh">xhigh</option><option value="max">max</option></select>
          <button class="btn ibtn" data-act="attachNew">${ic('clip')} Attach files</button>${undoBtns('njText')}<button class="btn sm" data-act="deepen" data-box="njText" data-note="njDeeper" title="Rewrite this draft as a deeper version of the same task. You review it before anything runs.">Deeper</button><label class="chk"><input type="checkbox" id="njAfter"> start after the 5-hour limit resets</label><span style="flex:1"></span><button class="btn" data-act="queueJob" title="Runs when you press Work while I sleep on the Overnight page">Add to overnight queue</button><button class="btn pri" data-act="sendJob">Start job</button></div>
        <details class="njmore" id="njMore"><summary>Order, checks and workspace</summary>
          <label class="njf">Start after <span class="hint">this job waits until that one is done, then starts with its result</span><select id="njAfterJob"></select></label>
          <label class="njf">Done when these pass <span class="hint">the office runs them itself after the lead answers; one command per line</span><textarea id="njVerify" style="min-height:44px" placeholder="e.g. npm test"></textarea></label>
          <label class="njf">Repeat <span class="hint">also saves this job as a routine (Tools → Routines), where you can change or stop it</span><span class="row" style="margin:0"><select id="njRepeat"><option value="">don't repeat</option><option value="weekdays">every weekday</option><option value="daily">every day</option>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="weekly:${i}">every ${d}</option>`).join('')}</select><span class="hint">at</span><input type="time" id="njRepeatAt" value="09:00" class="in" style="width:110px" aria-label="Time of day"></span></label>
          <label class="chk"><input type="checkbox" id="njIsolate"> work in a separate copy of the project (git worktree); you review and apply the changes at the end</label></details>
        <div id="njRoute" class="routecard" aria-live="polite"></div><div class="hint" id="njEst" style="margin-top:4px"></div>
      </div></div></div>`;
    const sel = $('#njProject');
    sel.innerHTML = '<option value="">Let the office decide</option>' + S.projects.map((p) => `<option value="${esc(p.name)}">${esc(p.name)} → ${esc(who(p.department))}${p.leadEffort ? ` (${esc(p.leadEffort)})` : ''}</option>`).join('');
    sel.value = pref('project', '');
    njLinkSetup(sel);
    $('#njEffort').value = pref('defaultEffort', '');
    $('#njEffort').onchange = () => routePreview();
    renderTemplates();
    const txt = $('#njText');
    if (S.quickText) { txt.value = S.quickText; S.quickText = ''; }
    txt.oninput = () => routePreview();
    wireUndo(txt, 'njText');
    // Checks default to the project's (Teams & roles → Projects); editing them sets this job's own.
    const ver = $('#njVerify');
    const fillChecks = () => { if (ver.dataset.dirty) return; const p = S.projects.find((x) => x.name === sel.value); ver.value = (Array.isArray(p && p.verify) ? p.verify : String((p && p.verify) || '').split(/\n|;;/).map((c) => c.trim()).filter(Boolean)).join('\n'); if (ver.value) $('#njMore').open = true; };
    ver.oninput = () => { ver.dataset.dirty = '1'; };
    fillChecks();
    sel.onchange = () => { setPref('project', sel.value); fillChecks(); routePreview(); };
    txt.onkeydown = (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendNewJob(); }
      // Tab moves between a template's <blanks> while any are left; otherwise it leaves the box as usual.
      else if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && nextBlank(txt, e.shiftKey)) e.preventDefault();
    };
    wireDrop(txt, () => S.newFiles, () => { $('#njFiles').innerHTML = S.newFiles.map((p) => fileChip(p, true)).join(''); });
    $('#njFiles').innerHTML = S.newFiles.map((p) => fileChip(p, true)).join('');
    setTimeout(() => txt.focus(), 0);
    routePreview();
    loadBoard().then(() => {
      const el = $('#njChips');
      if (!el || !S.board) return;
      const top = S.board.filter((c) => c.handoff || c.jobs).slice(0, 5);
      el.innerHTML = top.length ? `<span class="hint">Continue:</span>${top.map((c) => `<button class="chip" data-act="chipContinue" data-name="${esc(c.name)}" data-lead="${esc(c.lead)}" title="${esc(c.handoff ? `Handoff updated ${c.handoff.updated || '?'}` : `${c.jobs} earlier job${c.jobs === 1 ? '' : 's'}`)}">↻ ${esc(c.name)}</button>`).join('')}` : '';
    });
  },
  update() {
    const done = Object.values(S.tickets).filter((t) => t.status === 'done' && t.costUsd > 0.02).map((t) => t.costUsd).sort((a, b) => a - b);
    const w = windowOf('five_hour');
    $('#njEst').textContent = (done.length ? `A typical job costs ${money(done[Math.floor(done.length / 2)])}${ticketShare(done[Math.floor(done.length / 2)]) ? ` (${ticketShare(done[Math.floor(done.length / 2)])})` : ''}. ` : '') + (w ? `5-hour limit ${pct(live(w))} used.` : '');
  },
};
let routeTimer = null;
function routePreview() {
  clearTimeout(routeTimer);
  routeTimer = setTimeout(async () => {
    const el = $('#njRoute'); if (!el) return;
    const text = $('#njText').value.trim();
    const project = $('#njProject').value;
    if (!text && !project) { el.innerHTML = ''; return; }
    const r = await api('POST', '/api/route-preview', { text, project: project || undefined, effort: $('#njEffort').value || undefined, attachments: S.newFiles }).catch(() => null);
    if (!r || !$('#njRoute')) return;
    const to = r.via === 'dispatcher' ? 'The office will pick the lead' : `Goes to <b>${esc(r.persona || '?')}</b>`;
    const why = r.via === 'dispatcher' ? `(${esc(r.reason || 'nothing matched')}; the dispatcher reads it and assigns it)` : r.via === 'rules' ? `(${esc(r.reason)})` : '';
    const busy = r.busyWith && r.via !== 'dispatcher' ? `<div class="hint">${esc(r.persona)} is busy with #${r.busyWith.n}; ${r.twins > 0 ? `a second ${esc(r.persona)} will take this one` : 'this one waits until they finish'}.</div>` : '';
    $('#njRoute').innerHTML = `<div class="rc"><span class="arrow">→</span><span>${to}${r.project ? ` · <b>${esc(r.project)}</b>` : ''} ${why}</span></div>
      <div class="rc2">${r.effort ? `<span class="tag">${esc(r.effort)} effort</span> <span class="hint">${esc(r.effortWhy)}</span>` : `<span class="hint">effort: ${esc(r.effortWhy)}</span>`}${r.estimateUsd != null ? ` <span class="tag">≈ ${money(r.estimateUsd)}</span> <span class="hint">${ticketShare(r.estimateUsd) ? `${ticketShare(r.estimateUsd).replace(/^≈ /, '')} · ` : ''}typical for ${r.basedOn} similar job${r.basedOn === 1 ? '' : 's'}</span>` : ''}</div>${busy}`;
  }, 300);
}
// Templates: a head start for the usual kinds of job. Built-in ones plus your own (saved in this window).
const BUILTIN_TEMPLATES = [
  { name: 'Bug report', effort: 'xhigh', text: 'Bug: <what happens>\n\nExpected: <what should happen>\n\nSteps to reproduce:\n1. <first step>\n\nError or log:\n<paste it here>' },
  { name: 'New feature', effort: 'high', text: 'Add <the feature> to <the project>.\n\nWhat it should do:\n- <behaviour>\n\nDone when:\n- <how we know it works>' },
  { name: 'Code review', effort: 'high', text: 'Review <the files, branch or change> for bugs, risks and missing tests. List findings by severity with file:line. Don\'t change anything.' },
  { name: 'Research', effort: 'high', text: 'Research <the topic>: compare the main options with sources, and recommend one for <my situation>.' },
  { name: 'Quick question', effort: 'medium', text: '<your question>' },
];
const userTemplates = () => prefObj('templates') || [];
function renderTemplates() {
  const el = $('#njTpl'); if (!el) return;
  const mine = userTemplates();
  el.innerHTML = `<span class="hint">Start from:</span>${BUILTIN_TEMPLATES.map((t, i) => `<button class="chip" data-act="useTpl" data-k="b${i}" title="${esc(t.text.slice(0, 120))}">${esc(t.name)}</button>`).join('')}`
    + mine.map((t, i) => `<span class="chip mine"><button class="lnk" data-act="useTpl" data-k="u${i}" title="${esc(t.text.slice(0, 120))}">${esc(t.name)}</button><button class="x" data-act="delTpl" data-i="${i}" title="Remove this template" aria-label="Remove template ${esc(t.name)}">×</button></span>`).join('')
    + '<button class="chip ghost" data-act="saveTpl" title="Save what you typed as a template">+ Save as template</button>';
}
// A template's blanks are written <like this>. Selects the next one after the caret (or the one before, going back).
const BLANK_RE = /<[^<>\n]{1,80}>/g;
function nextBlank(box, back) {
  const all = [...box.value.matchAll(BLANK_RE)];
  if (!all.length) return false;
  const m = back ? all.filter((x) => x.index < box.selectionStart).pop() || all[all.length - 1] : all.find((x) => x.index >= box.selectionEnd) || all[0];
  box.setSelectionRange(m.index, m.index + m[0].length);
  return true;
}
function useTemplate(k) {
  const t = k[0] === 'b' ? BUILTIN_TEMPLATES[+k.slice(1)] : userTemplates()[+k.slice(1)];
  if (!t) return;
  const box = $('#njText');
  if (box.value.trim() && !confirm('Replace what you typed with this template?')) return;
  box.value = t.text;
  if (t.effort) $('#njEffort').value = t.effort;
  if (t.project !== undefined && [...$('#njProject').options].some((o) => o.value === t.project)) $('#njProject').value = t.project;
  box.focus();
  box.setSelectionRange(0, 0);
  if (nextBlank(box)) notifyQuiet('Type over each <blank>; Tab jumps to the next one.');
  routePreview();
}
// The guided first job: read-only and cheap, so a new user sees routing, the thread, the answer and its cost in a minute.
function firstJob() {
  const pick = S.projects.find((p) => p.name !== 'Agent workplace' && p.department && p.department !== S.root) || S.projects[0];
  openApp('newjob');
  setTimeout(() => {
    const box = $('#njText'); if (!box) return;
    box.value = `Get to know ${pick ? pick.name : 'my main project'}: tell me in a few bullet points what it does, how to run it and test it, and the three changes that would help it most. Read only: don't change any files or run anything that changes them.`;
    if ($('#njEffort')) $('#njEffort').value = 'medium';
    if (pick && $('#njProject') && [...$('#njProject').options].some((o) => o.value === pick.name)) $('#njProject').value = pick.name;
    box.focus();
    routePreview();
    notifyQuiet('Your first job is ready: read it, change anything, then Send.');
  }, 60);
}
// A job started from another: "Then…" picks the job to wait for; a fork carries the conversation up to a moment.
function njLinkSetup(sel) {
  const after = $('#njAfterJob');
  const then = S.njThen && S.tickets[S.njThen];
  const others = Object.values(S.tickets).filter((t) => ['open', 'paused', 'scheduled'].includes(t.status) || (then && t.id === then.id)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
  after.innerHTML = '<option value="">Nothing: start right away</option>' + others.map((t) => `<option value="${t.id}">#${t.n} ${esc(short(t.title, 70))}</option>`).join('');
  if (then) { after.value = then.id; $('#njMore').open = true; }
  const fork = S.njFork && S.tickets[S.njFork.id];
  const from = fork || then;
  if (from) sel.value = from.project || '';
  $('#njLinkBox').innerHTML = fork ? `<div class="banner info"><b>Forking #${fork.n}</b> from ${clock(S.njFork.at)}. Say what to do differently; the conversation up to then goes along, and #${fork.n} stays as it is. <a data-act="njFork0">Cancel the fork</a></div>`
    : then ? `<div class="banner info"><b>Then, after #${then.n}.</b> This job starts when #${then.n} is done, with its result.</div>`
    : S.njQueue ? '<div class="banner info"><b>Adding to the overnight queue.</b> Use <b>Add to overnight queue</b> below.</div>' : '';
  S.njThen = null;
}
async function sendNewJob(queue) {
  const text = $('#njText').value.trim();
  if (!text) return;
  const blanks = text.match(BLANK_RE);
  if (blanks && /^<(what|the |your |how |first |paste |behaviour|my )/i.test(blanks[0]) && !confirm(`The template still has ${blanks.length} blank${blanks.length === 1 ? '' : 's'} to fill in (${blanks[0]}). Send it anyway?`)) return;
  const ver = $('#njVerify');
  const repeat = ($('#njRepeat') || {}).value || '';
  if (repeat && !queue) {
    const at = $('#njRepeatAt').value || '09:00';
    const schedule = repeat.startsWith('weekly:') ? { type: 'weekly', day: Number(repeat.slice(7)), at } : { type: repeat, at };
    const saved = await api('POST', '/api/arms/routines', { name: short(text.split('\n')[0], 60), prompt: text, mode: 'active', schedule, project: $('#njProject').value || null }).catch((e) => ({ error: e.message }));
    if (saved.error) return alert(`Could not save the routine: ${saved.error}`);
    S.routinesData = null;
    notifyQuiet('Saved as a routine. Change or stop it in Tools → Routines.');
  }
  const afterJob = ($('#njAfterJob') || {}).value || undefined;
  const forkOf = S.njFork && S.tickets[S.njFork.id] ? S.njFork : undefined;
  const r = await api('POST', '/api/tasks', { text, project: $('#njProject').value || undefined, effort: $('#njEffort').value || undefined, priority: $('#njPriority').value, attachments: S.newFiles, after: $('#njAfter').checked ? 'reset' : undefined,
    verify: ver && ver.dataset.dirty ? ver.value : undefined, isolate: $('#njIsolate') && $('#njIsolate').checked ? true : undefined, afterJob, forkOf, overnight: queue ? true : undefined }).catch((e) => alert(e.message));
  if (!r) return;
  S.newFiles = [];
  S.njFork = null; S.njQueue = false;
  if (queue) { openApp('overnight'); return; }
  S.job = r.id; S.jtab = 'thread';
  const wait = () => (S.tickets[r.id] ? openApp('jobs') : setTimeout(wait, 150));
  wait();
}
