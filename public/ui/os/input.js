'use strict';
// Notifications, tooltips, the launcher (Ctrl+K), keyboard shortcuts and click actions.
// ================================================================ files, notifications, tooltips
let pickTarget = null, pickDone = null;
async function uploadFile(file) {
  const r = await fetch('/api/uploads?name=' + encodeURIComponent(file.name || 'pasted.png'), { method: 'POST', body: file });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
async function addFiles(list, getTarget, done) { for (const f of list) { try { getTarget().push((await uploadFile(f)).path); } catch (e) { alert(`${f.name}: ${e.message}`); } } done(); }
function wireDrop(box, getTarget, done) {
  box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drop'); });
  box.addEventListener('dragleave', () => box.classList.remove('drop'));
  box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('drop'); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files], getTarget, done); });
  box.addEventListener('paste', (e) => { const fl = [...((e.clipboardData || {}).files || [])]; if (fl.length) { e.preventDefault(); addFiles(fl, getTarget, done); } });
}
// Files dropped anywhere on the window: on an open job they join your reply; anywhere else they start a new job.
// Drops on a message box are handled by wireDrop above (it marks the event as handled).
document.body.insertAdjacentHTML('beforeend', '<div id="dropAll" aria-hidden="true"><div><b></b><span>Drop the files anywhere</span></div></div>');
let dropDepth = 0;
const draggingFiles = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
document.addEventListener('dragenter', (e) => {
  if (!draggingFiles(e)) return;
  dropDepth++;
  $('#dropAll b').textContent = S.app === 'jobs' && S.tickets[S.job] ? `Attach to #${S.tickets[S.job].n}` : 'Start a new job with these files';
  $('#dropAll').classList.add('on');
});
document.addEventListener('dragleave', (e) => { if (draggingFiles(e) && --dropDepth <= 0) { dropDepth = 0; $('#dropAll').classList.remove('on'); } });
document.addEventListener('dragover', (e) => { if (draggingFiles(e)) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  dropDepth = 0; $('#dropAll').classList.remove('on');
  if (e.defaultPrevented || !e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  const files = [...e.dataTransfer.files];
  if (S.app === 'jobs' && S.tickets[S.job]) return addFiles(files, () => S.followFiles, () => { $('#jfiles').innerHTML = S.followFiles.map((p) => fileChip(p, true)).join(''); $('#jtext').focus(); });
  addFiles(files, () => S.newFiles, () => { openApp('newjob'); });
});
$('#filePick').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; if (pickTarget) addFiles(files, pickTarget, pickDone); });
function chime(kind) {
  if (pref('sound', '0') !== '1' || pref('dnd', '0') === '1') return;
  try {
    const ac = chime.ac || (chime.ac = new (window.AudioContext || window.webkitAudioContext)());
    (kind === 'warn' || kind === 'limit' ? [660, 440] : kind === 'question' ? [523, 784] : [587, 880]).forEach((hz, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + i * 0.16;
      o.frequency.value = hz; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      o.start(t0); o.stop(t0 + 0.4);
    });
  } catch {}
}
function notify(kind, title, text, ticketId) {
  logNote(kind, title, text, ticketId);
  if (!noteWanted(kind)) return;
  chime(kind);
  if (NATIVE && pref('notify', '1') === '1') native('notify', { kind, title, body: short(text || '', 280), ticket: ticketId || null });
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="tic k-${esc(kind)}">${ic(NOTE_ICON[kind] || 'info')}</span><div><b>${esc(title)}</b><span class="hint">${esc(short(text || '', 150))}</span>${kind === 'answer' && ticketId && S.tickets[ticketId] ? `<div class="tacts"><button class="btn sm pri" data-t="open">Open</button>${rateAsked(S.tickets[ticketId]) ? `<button class="btn sm" data-t="1" title="Good answer">${thumb(true)}</button><button class="btn sm" data-t="-1" title="Not good">${thumb(false)}</button>` : ''}</div>` : ''}</div>`;
  // A finished job's toast rates it in one click (the lead gets it as feedback); Open or anywhere else opens the job.
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b || b.dataset.t === 'open') return;
    e.stopPropagation();
    api('POST', `/api/tickets/${ticketId}/rate`, { score: Number(b.dataset.t), note: '' }).then(() => notifyQuiet(Number(b.dataset.t) > 0 ? 'Thanks for rating it good.' : 'Rated not good. Open the job to say what was missing.')).catch((er) => alert(er.message));
    el.classList.add('out'); setTimeout(() => el.remove(), 200);
  }, true);
  el.onclick = () => { if (ticketId && S.tickets[ticketId]) { S.job = ticketId; openApp('jobs'); } else if (kind === 'limit') openApp('usage'); else if (kind === 'lesson') openApp('inbox'); else if (/proposes a skill/.test(title)) openApp('skills'); el.remove(); };
  toastX(el);
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 200); }, Number(pref('toastSecs', '8')) * 1000);
  if (!NATIVE && pref('notify', '0') === '1' && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try { const n = new Notification(title, { body: short(text || '', 200), tag: ticketId || kind, icon: '/icon.svg' }); n.onclick = () => { window.focus(); if (ticketId) { S.job = ticketId; openApp('jobs'); } }; } catch {}
  }
}
// Undo/Redo in the message boxes. The browser's own undo forgets anything the page sets (Send clearing the box, a
// recalled message), so each box keeps its own history per job, agent or team while the window is open:
// Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y, or the buttons from undoBtns().
const TEXT_HIST = new Map();
function undoBtns(id) {
  return `<button class="btn sm ibtn" data-act="tUndo" data-for="${id}" title="Undo · Ctrl+Z" aria-label="Undo" disabled>${ic('undo')}</button><button class="btn sm ibtn" data-act="tRedo" data-for="${id}" title="Redo · Ctrl+Shift+Z" aria-label="Redo" disabled>${ic('redo')}</button>`;
}
function wireUndo(box, key) {
  if (!box) return;
  let h = TEXT_HIST.get(key);
  if (!h) TEXT_HIST.set(key, (h = { past: [], future: [], last: box.value, at: 0 }));
  const fresh = !box._hist;
  // Set before histNote: it ends in histBtns, which reads box._hist (a re-rendered box has none yet).
  box._hist = h;
  if (h.last !== box.value) histNote(box, false, h);
  if (fresh) {
    box.addEventListener('input', () => histNote(box, true));
    box.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'y') { e.preventDefault(); histStep(box, k === 'z' && !e.shiftKey); }
    });
  }
  histBtns(box);
}
// Typing within a second of the last keystroke is one step; a change the page made is always its own step.
function histNote(box, typing, h = box._hist) {
  if (box.value === h.last) return;
  const now = Date.now();
  if (!typing || now - h.at > 1000 || !h.past.length) h.past.push(h.last);
  if (h.past.length > 200) h.past.shift();
  h.last = box.value; h.future = []; h.at = typing ? now : 0;
  histBtns(box);
}
function histStep(box, back) {
  const h = box && box._hist;
  if (!h) return;
  histNote(box, false);
  const from = back ? h.past : h.future, to = back ? h.future : h.past;
  if (!from.length) return;
  to.push(box.value); box.value = h.last = from.pop(); h.at = 0;
  box.dispatchEvent(new Event('input'));
  box.focus(); box.setSelectionRange(box.value.length, box.value.length);
  histBtns(box);
}
function histBtns(box) {
  const h = box._hist;
  for (const b of document.querySelectorAll(`[data-for="${box.id}"]`)) b.disabled = b.dataset.act === 'tUndo' ? !h.past.length && box.value === h.last : !h.future.length;
}
// Deeper (lib/deepen.js): the rewrite replaces the draft as one undo step, with the reasoning shown under the box.
// If the draft changed while the model was working (more typing, another job open), the reply is dropped.
async function deepenDraft(boxId, noteId, btn) {
  const box = $('#' + boxId), note = $('#' + noteId);
  const text = box ? box.value.trim() : '';
  if (!text) return notifyQuiet('Type the task first, then press Deeper.');
  btn.disabled = true; btn.textContent = 'Rewriting…';
  const r = await api('POST', '/api/deepen', { text }).catch((e) => ({ error: e.message }));
  btn.disabled = false; btn.textContent = 'Deeper';
  if (r.error) return notifyQuiet(r.error);
  if (!box.isConnected || box.value.trim() !== text) return notifyQuiet('The draft changed while it was being rewritten, so it was left as it is.');
  box.value = r.prompt;
  histNote(box, false);
  box.dispatchEvent(new Event('input'));
  note.innerHTML = `<details class="deeper"><summary>Why it was rewritten this way</summary><div class="md">${md(r.notes)}</div></details>`;
  box.focus();
}
let tipEl = null, tipTimer = null, tipXY = [0, 0];
document.addEventListener('mouseover', (ev) => { const t = ev.target.closest && ev.target.closest('[title]'); if (t && t.title) { t.dataset.tip = t.title; t.removeAttribute('title'); } }, true);
document.addEventListener('mousemove', (ev) => {
  tipXY = [ev.clientX, ev.clientY];
  const el = ev.target.closest && ev.target.closest('[data-tip]');
  if (el === tipEl) return;
  hideTip();
  tipEl = el;
  if (el) tipTimer = setTimeout(() => showTip(el), $('#tip').style.display === 'block' ? 0 : 550);
});
function showTip(el) {
  if (!document.body.contains(el) || !el.dataset.tip) return;
  const tip = $('#tip');
  tip.textContent = el.dataset.tip; tip.style.display = 'block';
  const [x, y] = tipXY;
  tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 8, x + 2)) + 'px';
  tip.style.top = (y + 22 + tip.offsetHeight > innerHeight ? y - tip.offsetHeight - 10 : y + 22) + 'px';
}
function hideTip() { clearTimeout(tipTimer); tipEl = null; const tip = $('#tip'); if (tip) tip.style.display = 'none'; }
document.addEventListener('scroll', hideTip, true);
document.addEventListener('keydown', hideTip, true);

// ================================================================ launcher (Ctrl+K)
// Everything the window can open or do, ranked: a match at the start of the label beats one at the start of a word, which
// beats one inside a word; recent picks come first; an empty box shows recent picks, then what waits for you. Typed text
// can also become a new job, a Brain search, or a search through the text of every job (asked of the server).
let palList = [], palSel = 0, palFound = { q: '', ids: [] }, palTimer = null, palSettings = null;
// Every row in Preferences, read once from the rendered pages, so each setting can be found by its name.
function prefRows() {
  if (palSettings) return palSettings;
  palSettings = [];
  const box = document.createElement('div');
  for (const [sec, label] of PREF_SECTIONS) {
    if (sec === 'data' || sec === 'about' || !PREF_BODY[sec]) continue;
    try { box.innerHTML = PREF_BODY[sec](); } catch { continue; }
    for (const b of box.querySelectorAll('.prow .pt b')) palSettings.push({ sec, label: b.textContent.trim(), where: label });
  }
  return palSettings;
}
const palRecent = () => { try { return JSON.parse(pref('palRecent', '[]')); } catch { return []; } };
function palRemember(it) { setPref('palRecent', JSON.stringify([it.k + '|' + it.label, ...palRecent().filter((x) => x !== it.k + '|' + it.label)].slice(0, 8))); }
function palItems(q) {
  const items = APP_LIST.map((x) => ({ k: 'app', label: x.name, hint: `key ${x.key}`, run: () => openApp(x.id) }));
  items.push({ k: 'app', label: 'Take the tour', hint: '1 minute', run: () => startTour() });
  items.push({ k: 'app', label: 'Ask the office', hint: 'Ctrl+J', run: () => openAsk() });
  const jobs = Object.values(S.tickets).sort((a, b) => needsYou(b) - needsYou(a) || b.createdAt - a.createdAt);
  for (const t of jobs) items.push({ k: 'job', id: t.id, label: `#${t.n} ${t.title}`, hint: (needsYou(t) ? 'needs you · ' : '') + stateLabel(t.status) + (t.archived ? ' · archived' : ''), needs: needsYou(t), run: () => { S.job = t.id; openApp('jobs'); } });
  for (const a of Object.values(S.agents)) {
    items.push({ k: 'process', label: `${a.no || ''} ${a.persona} — ${a.id === S.root ? 'router' : a.name}`, hint: a.retired ? 'retired' : a.onCall ? 'on call' : stateLabel(a.status), run: () => { S.sel = a.id; openApp('processes'); } });
    if (a.memoryVersion || (a.lessons || []).length) items.push({ k: 'memory', label: `${a.persona}'s memory`, hint: `${a.memoryVersion ? 'v' + a.memoryVersion : ''}${(a.lessons || []).length ? ` · ${a.lessons.length} lesson${a.lessons.length === 1 ? '' : 's'}` : ''}`, run: () => { S.memAgent = a.id; S.memKey = null; openApp('memory'); } });
  }
  for (const c of S.board || []) items.push({ k: 'project', label: c.name, hint: c.handoff ? `updated ${c.handoff.updated || '?'}` : `${c.jobs || 0} jobs`, run: () => { S.boardQ = c.name; openApp('projects'); } });
  for (const k of leads()) {
    items.push({ k: 'action', label: `Weekly review — ${who(k)}`, hint: '', run: () => api('POST', `/api/agents/${k}/review`).then((r) => { if (r.id) { S.job = r.id; openApp('jobs'); } }) });
    items.push({ k: 'action', label: `Fresh session — ${who(k)}`, hint: 'saves memory first', run: () => api('POST', `/api/agents/${k}/refresh`) });
  }
  items.push({ k: 'action', label: 'While you were away', hint: 'last 24 hours at least', run: () => checkAway(true) });
  items.push({ k: 'action', label: 'Share a report', hint: 'what the team did, as HTML or Markdown', run: () => openReport() });
  items.push({ k: 'action', label: 'Run self-test', hint: '', run: () => { openApp('health'); api('POST', '/api/selftest').catch((e) => alert(e.message)); } });
  items.push({ k: 'action', label: 'Run agent eval', hint: 'a few cents', run: () => { openApp('health'); ACT.evalRun(); } });
  items.push({ k: 'action', label: 'Back up now', hint: 'data/', run: () => { openPrefs('data'); ACT.backupNow(); } });
  items.push({ k: 'action', label: 'Keyboard shortcuts', hint: '?', run: () => openPrefs('keys') });
  for (const [sec, label] of PREF_SECTIONS) items.push({ k: 'settings', label: `Preferences: ${label}`, hint: 'Ctrl+,', run: () => openPrefs(sec) });
  for (const r of prefRows()) items.push({ k: 'setting', label: r.label, hint: r.where, run: () => openPrefs(r.sec) });
  items.push({ k: 'action', label: 'Toggle sidebar', hint: 'Ctrl+B', run: toggleSidebar });
  items.push({ k: 'action', label: 'Theme: system', hint: '', run: () => setTheme('system') }, { k: 'action', label: 'Theme: dark', hint: '', run: () => setTheme('dark') }, { k: 'action', label: 'Theme: light', hint: '', run: () => setTheme('light') });
  items.push({ k: 'action', label: 'Notifications', hint: '', run: () => ACT.ncenter() });
  if (NATIVE) items.push({ k: 'action', label: 'About Agentic OS', hint: '', run: () => native('about') }, { k: 'action', label: 'Full screen', hint: 'F11', run: () => native('fullscreen') });

  const recent = palRecent();
  const rec = (it) => { const i = recent.indexOf(it.k + '|' + it.label); return i < 0 ? 0 : 8 - i; };
  const query = q.trim();
  if (!query) {
    const top = items.filter((it) => rec(it)).sort((a, b) => rec(b) - rec(a)).map((it) => ({ ...it, hint: it.hint ? it.hint + ' · recent' : 'recent' }));
    const waiting = items.filter((it) => it.needs && !rec(it));
    return [...top, ...waiting, ...items.filter((it) => !rec(it) && !it.needs && it.k !== 'setting')].slice(0, 60);
  }
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const score = (it) => {
    const label = it.label.toLowerCase(), hay = label + ' ' + it.k + ' ' + it.hint.toLowerCase();
    let sc = 0;
    for (const w of words) {
      const i = label.indexOf(w);
      if (i === 0) sc += 30;
      else if (i > 0 && /[^\p{L}\p{N}]/u.test(label[i - 1])) sc += 20;
      else if (i > 0) sc += 8;
      else if (hay.includes(w)) sc += 3;
      else return 0;
    }
    return sc + rec(it) * 4 + (it.needs ? 5 : 0) + (it.k === 'app' ? 4 : 0);
  };
  const hits = items.map((it) => [score(it), it]).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).map(([, it]) => it).slice(0, 50);
  // Jobs whose text (not just the title) matches, from the server.
  if (palFound.q === query) for (const id of palFound.ids.filter((x) => S.tickets[x] && !hits.some((h) => h.id === x)).slice(0, 6)) { const t = S.tickets[id]; hits.push({ k: 'in job', id, label: `#${t.n} ${t.title}`, hint: 'text matches', run: () => { S.job = id; openApp('jobs'); } }); }
  hits.push({ k: 'new job', label: query, hint: 'Enter on this row starts a new job with this text', run: () => { S.quickText = query; openApp('newjob'); } });
  hits.push({ k: 'brain', label: `Find "${query}" in the Brain`, hint: '', run: () => { S.brain.q = query; openApp('brain'); } });
  hits.push({ k: 'ask', label: `Ask the office: “${query}”`, hint: 'answered from your jobs, memories and libraries', run: () => openAsk(query) });
  return hits;
}
function renderPal() {
  const q = $('#palIn').value;
  palList = palItems(q);
  palSel = Math.min(palSel, Math.max(0, palList.length - 1));
  $('#palItems').innerHTML = palList.map((it, i) => `<div class="it ${i === palSel ? 'on' : ''}" data-pi="${i}" role="option" aria-selected="${i === palSel}"><span class="k">${esc(it.k)}</span><span>${esc(short(it.label, 70))}</span><span class="hint">${esc(it.hint)}</span></div>`).join('') || '<div class="hint" style="padding:12px 16px">Nothing matches.</div>';
  const on = $('#palItems .it.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  const query = q.trim();
  clearTimeout(palTimer);
  if (query.length >= 3 && palFound.q !== query) palTimer = setTimeout(() => api('GET', '/api/search?q=' + encodeURIComponent(query)).then((r) => { palFound = { q: query, ids: r.ids || [] }; if ($('#pal').classList.contains('on') && $('#palIn').value.trim() === query) renderPal(); }).catch(() => {}), 220);
}
function palRun(it) { closePal(); if (!it) return; if (!['new job', 'brain', 'in job', 'ask'].includes(it.k)) palRemember(it); it.run(); }
function openPal() { $('#pal').classList.add('on'); $('#palIn').value = ''; palSel = 0; loadBoard().then(() => { if ($('#pal').classList.contains('on')) renderPal(); }); renderPal(); setTimeout(() => $('#palIn').focus(), 0); }
function closePal() { $('#pal').classList.remove('on'); }
function showKeys() {
  $('#pal').classList.add('on'); $('#palIn').value = '';
  $('#palItems').innerHTML = `<div style="padding:14px 18px;line-height:2">${[['Ctrl / ⌘ + K', 'launcher'], ['p · j · n · m · y · l · t · u · h · ,', 'open an app (see the dock)'], ['↑ ↓', 'move through processes or jobs'], ['← →', 'fold / unfold a process'], ['Enter', 'inspect'], ['Esc', 'close'], ['Ctrl + Enter', 'send'], ['?', 'this list']].map(([k, d]) => `<div><kbd>${k}</kbd> &nbsp; ${d}</div>`).join('')}</div>`;
  setTimeout(() => $('#palIn').focus(), 0);
}
$('#palIn').addEventListener('input', () => { palSel = 0; renderPal(); });
$('#palIn').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palList.length - 1, palSel + 1); renderPal(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); renderPal(); }
  else if (e.key === 'Enter') { e.preventDefault(); palRun(palList[palSel]); }
  else if (e.key === 'Escape') { e.preventDefault(); closePal(); }
});
$('#pal').addEventListener('click', (e) => { const it = e.target.closest('[data-pi]'); if (it) palRun(palList[Number(it.dataset.pi)]); else if (e.target.id === 'pal') closePal(); });
$('#quickIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.value.trim()) { S.quickText = e.target.value.trim(); e.target.value = ''; openApp('newjob'); } });

// ================================================================ keyboard
// Keys on an open job: g approves / runs / allows the first thing in Needs you, x refuses it, i jumps to the reply box,
// Alt+↑/↓ move between messages. (Letters that open apps stay as they are.)
function jobKeys(e) {
  const need = document.querySelector('#jneed .need');
  if ((e.key === 'g' || e.key === 'x') && need) {
    const b = e.key === 'g' ? need.querySelector('.btn.pri') : need.querySelector('.btn.danger');
    if (!b) return false;
    e.preventDefault();
    b.click();
    notifyQuiet(`${b.textContent.trim()} · from the keyboard`);
    return true;
  }
  if (e.key === 'i') { e.preventDefault(); $('#jtext').focus(); return true; }
  if (/^[1-5]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const b = document.querySelectorAll('#jneed .qopts .btn')[Number(e.key) - 1];
    if (!b) return false;
    e.preventDefault();
    b.click();
    notifyQuiet(`Answered "${short(b.dataset.v, 40)}" · from the keyboard`);
    return true;
  }
  return false;
}
// Talking a lesson over: Enter sends, Escape closes the chat box.
document.addEventListener('keydown', (e) => {
  const el = e.target.closest && e.target.closest('.lcin');
  if (!el) return;
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ACT.lessonSay(el.dataset); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); S.lessonChat = null; lessonRedraw(); }
}, true);
// Editing a lesson draft: Enter keeps it, Escape cancels the edit.
document.addEventListener('keydown', (e) => {
  const el = e.target.closest && e.target.closest('.lrin');
  if (!el) return;
  if (e.key === 'Enter') { e.preventDefault(); ACT.lessonKeep(el.dataset); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); S.lessonEdit = null; S.tdKey = null; S.memKey = null; dirty(); }
}, true);
// Reads the wizard's review form back into S.lw.draft (so re-rendering keeps what the user typed).
function lwRead() {
  const D = S.lw.draft, v = (n) => ($('#lw_d_' + n) || {}).value;
  for (const k of ['persona', 'room', 'cwd', 'access', 'model', 'effort', 'description', 'prompt']) if (v(k) != null) D[k] = v(k);
  if (v('keywords') != null) D.keywords = v('keywords').split(',').map((x) => x.trim()).filter(Boolean);
  D.roles = D.roles.map((r, i) => ({ name: ($('#lw_r_name_' + i) || {}).value ?? r.name, description: ($('#lw_r_desc_' + i) || {}).value ?? r.description, access: ($('#lw_r_access_' + i) || {}).value ?? r.access }));
  return D;
}
function stepMessages(dir) {
  const body = $('#jbody');
  if (!body) return;
  const evs = [...body.querySelectorAll('.ev, details.bg')];
  const top = body.getBoundingClientRect().top + 8;
  const cur = evs.findIndex((x) => x.getBoundingClientRect().bottom > top);
  const next = evs[Math.max(0, Math.min(evs.length - 1, (cur < 0 ? 0 : cur) + dir))];
  if (next) { next.scrollIntoView({ block: 'start', behavior: 'smooth' }); next.classList.add('flash'); setTimeout(() => next.classList.remove('flash'), 700); }
}
document.addEventListener('keydown', (e) => {
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && S.app === 'jobs' && S.job && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); stepMessages(e.key === 'ArrowUp' ? -1 : 1); return; }
  if (shellKeys(e)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#pal').classList.contains('on') ? closePal() : openPal(); return; }
  if (e.key === 'Escape') { if ($('#pal').classList.contains('on')) return closePal(); if (S.app === 'processes' && S.sel) { S.sel = null; writeHash(); return dirty(); } if (S.app === 'jobs' && S.job) { S.job = null; S.replay = null; writeHash(); return dirty(); } }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '?') { e.preventDefault(); return openPrefs('keys'); }
  if (S.app === 'jobs' && S.tickets[S.job] && jobKeys(e)) return;
  const app = APP_LIST.find((x) => x.key === e.key.toLowerCase());
  if (app) { e.preventDefault(); return openApp(app.id); }
  if (S.app === 'processes' && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)) {
    e.preventDefault();
    const rows = procRows();
    let i = rows.findIndex((r) => r.a.id === S.sel);
    if (e.key === 'ArrowDown') i = Math.min(rows.length - 1, i + 1);
    else if (e.key === 'ArrowUp') i = Math.max(0, i - 1);
    else if (e.key === 'ArrowLeft' && S.sel) S.collapsed.add(S.sel);
    else if (e.key === 'ArrowRight' && S.sel) S.collapsed.delete(S.sel);
    if (rows[i]) S.sel = rows[i].a.id;
    writeHash(); APPS.processes.update();
    const on = $('#psBody tr.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  if (S.app === 'jobs' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const ids = [...document.querySelectorAll('#jlist .jl')].map((x) => x.dataset.id);
    let i = ids.indexOf(S.job);
    i = e.key === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i - 1);
    if (ids[i]) { S.job = ids[i]; S.replay = null; writeHash(); APPS.jobs.update(); }
  }
});

// ================================================================ actions (clicks)
const ACT = {
  rateSkip: (d) => { skipRating([d.id]); notifyQuiet('Won\'t ask to rate this job.'); },
  rateSkipAll: (d, ev) => { if (ev) ev.stopPropagation(); const ids = Object.values(S.tickets).filter((t) => t.status === 'done' && t.answer && !t.rating).map((t) => t.id); skipRating(ids); notifyQuiet(`Cleared ${ids.length} rating request${ids.length === 1 ? '' : 's'}.`); },
  lessonChat: (d) => { S.lessonChat = S.lessonChat === d.lid ? null : d.lid; lessonRedraw(); setTimeout(() => { const i = $(`#lc-${d.lid}`); if (i) i.focus(); }, 0); },
  lessonSay: async (d) => {
    const inp = $(`#lc-${d.lid}`); const text = inp && inp.value.trim();
    if (!text || S.lessonBusy) return;
    S.lessonBusy = { lid: d.lid, text }; lessonRedraw();
    const r = await api('POST', `/api/agents/${d.id}/lesson-drafts/${d.lid}/chat`, { text }).catch((e) => ({ error: e.message }));
    S.lessonBusy = null;
    const a = S.agents[d.id];
    if (r.draft && a) a.lessonDrafts = (a.lessonDrafts || []).map((l) => (l.id === d.lid ? r.draft : l));
    if (r.error) notify('warn', 'Lesson chat', r.error);
    lessonRedraw(); setTimeout(() => { const i = $(`#lc-${d.lid}`); if (i) i.focus(); }, 0);
  },
  tUndo: (d) => histStep($('#' + d.for), true),
  tRedo: (d) => histStep($('#' + d.for), false),
  armsTick: (d, ev) => api('POST', '/api/arms/tick', { id: d.id, done: ev.target.checked }),
  armsDiff: async () => { S.diffOpen = !S.diffOpen; if (S.diffOpen) { S.mapDiff = (await api('GET', '/api/arms/proposal/memory-map')).diff; } S.armsKey = null; APPS.arms.update(); },
  armsApprove: async (d) => {
    const msg = { 'memory-map': 'Replace ~/.claude/CLAUDE.md with the map and write the three router files? The current file is backed up first.', statusline: 'Set the Claude Code status line in ~/.claude/settings.json? It is backed up first.' }[d.id];
    if (msg && !confirm(msg)) return;
    const r = await api('POST', `/api/arms/approve/${d.id}`, { off: !!d.off });
    if (r.message) notify('answer', 'ARMS', r.message);
    S.armsData = null; S.armsKey = null; dirty();
  },
  armsSelftest: async () => { S.armsSelftest = 'Running in a throwaway copy…'; S.armsKey = null; dirty(); const r = await api('POST', '/api/arms/selftest'); S.armsSelftest = r.text; S.armsKey = null; dirty(); },
  jevToggle: (d, ev) => api('POST', '/api/arms/settings', { jev: ev.target.checked }).then(() => { S.armsData = null; dirty(); }),
  cacheRefresh: () => api('POST', '/api/arms/cache/refresh').then(() => { S.armsData = null; S.armsKey = null; dirty(); }),
  imgScan: async () => { S.imgs = await api('GET', '/api/arms/images'); S.armsKey = null; APPS.arms.update(); },
  caption: (d) => { if (confirm(`Caption the images in
${d.dir}?
A teammate on the cheapest model writes CAPTIONS.md there.`)) api('POST', '/api/arms/captions', { dir: d.dir }).then((r) => { S.job = r.id; openApp('jobs'); }); },
  skSel: (d) => { S.skill = d.id; S.spSel = null; S.skNew = null; S.teachP = null; S.skKey = null; APPS.skills.update(); },
  spSel: (d) => { S.spSel = d.id; S.skKey = null; APPS.skills.update(); },
  spDecide: async (d) => { const r = await api('POST', `/api/skill-proposals/${d.id}/decide`, { decision: d.d, note: ($('#spNote') || {}).value || '' }); if (r.error) return alert(r.error); S.skProps = null; S.skillsData = null; S.skKey = null; APPS.skills.update(); },
  openJobN: (d) => { const t = Object.values(S.tickets).find((x) => x.n === Number(d.n)); if (t) { S.job = t.id; openApp('jobs'); } },
  skNew: (d) => { S.skNew = d.k || null; S.skKey = null; APPS.skills.update(); },
  skRescan: () => api('GET', '/api/arms/skills?fresh=1').then((r) => { S.skillsData = r; S.skKey = null; APPS.skills.update(); }),
  skCreate: async (d) => {
    const v = (id) => ($('#' + id) || {}).value || '';
    const r = d.k === 'database' ? await api('POST', '/api/arms/skills-new/database', { name: v('ndb_name'), holds: v('ndb_holds'), principles: v('ndb_principles'), examples: v('ndb_examples') })
      : await api('POST', '/api/arms/skills-new/artifact', { brand: v('nar_brand'), colors: v('nar_colors'), font: v('nar_font'), logo: v('nar_logo') });
    notify('answer', 'Skill created', r.dir); S.skNew = null; S.skillsData = null; dirty();
  },
  skRun: async () => { const r = await api('POST', `/api/arms/skills/${S.skill || S.skillsData.skills[0].name}/run`, { args: $('#skArgs').value, model: $('#skModel').value || undefined, effort: $('#skEffort').value || undefined, edit: $('#skEdit').checked }); notify('answer', 'Skill started', `${r.model}/${r.effort} — ${r.choice}`); },
  skButton: () => api('POST', `/api/arms/skills/${S.skill || S.skillsData.skills[0].name}/button`, { args: $('#skArgs').value, model: $('#skModel').value, effort: $('#skEffort').value, edit: $('#skEdit').checked }).then(() => { S.skillsData = null; dirty(); }),
  skButtonDel: () => api('POST', `/api/arms/skills/${S.skill || S.skillsData.skills[0].name}/button`, { remove: true }).then(() => { S.skillsData = null; dirty(); }),
  skPin: () => api('POST', `/api/arms/skills/${S.skill || S.skillsData.skills[0].name}/pin`, { model: $('#skPin').value || null }).then(() => { S.skillsData = null; dirty(); }),
  skTeach: async () => { const fb = $('#skFeedback').value.trim(); if (!fb) return; $('#skTeachMsg').textContent = 'Thinking… (about a minute)'; try { S.teachP = await api('POST', `/api/arms/skills/${S.skill || S.skillsData.skills[0].name}/teach`, { feedback: fb }); S.skKey = null; APPS.skills.update(); } catch (e) { $('#skTeachMsg').textContent = e.message; } },
  skApply: () => api('POST', `/api/arms/teach/${S.teachP.id}/apply`).then(() => { notify('answer', 'Skill improved', S.teachP.principle); S.teachP = null; S.skillsData = null; dirty(); }),
  skDiscard: () => { S.teachP = null; S.skKey = null; APPS.skills.update(); },
  rtNew: () => { S.rtEdit = 'new'; S.rtKey = null; APPS.routines.update(); },
  rtEdit: (d) => { S.rtEdit = d.id; S.rtKey = null; APPS.routines.update(); },
  rtCancel: () => { S.rtEdit = null; S.rtKey = null; APPS.routines.update(); },
  rtSave: async () => {
    const v = (id) => $('#' + id).value;
    const type = v('rt_type');
    const schedule = type === 'hourly' ? { type, every: Number(v('rt_every')) || 4 }
      : type === 'daily' || type === 'weekdays' ? { type, at: v('rt_at') || '09:00' }
      : type === 'trigger' ? { type, on: v('rt_on'), ...(v('rt_on') === 'files-changed' ? { folder: v('rt_folder').trim() } : { project: v('rt_tproject') || undefined }), cooldownMin: Number(v('rt_cool')) || undefined }
      : { type, day: Number(v('rt_day')), at: v('rt_at') || '09:00' };
    const r = await api('POST', '/api/arms/routines', { id: S.rtEdit === 'new' ? undefined : S.rtEdit, name: v('rt_name'), prompt: v('rt_prompt'), mode: v('rt_mode'), schedule, project: v('rt_project') || null, capUsdWeek: v('rt_cap') || null }).catch((e) => ({ error: e.message }));
    if (r && r.error) return alert(r.error);
    S.rtEdit = null; S.routinesData = null; dirty();
  },
  rtRun: (d) => api('POST', `/api/arms/routines/${d.id}/run`).then((r) => { if (r.id) { S.job = r.id; openApp('jobs'); } }),
  rtOpt: (d) => api('POST', `/api/arms/routines/${d.id}/optimise`).then((r) => { S.job = r.id; openApp('jobs'); }),
  rtToggle: (d) => { const r = S.routinesData.routines.find((x) => x.id === d.id); return api('POST', '/api/arms/routines', { id: d.id, enabled: !r.enabled }).then(() => { S.routinesData = null; dirty(); }); },
  rtDel: (d) => { if (confirm('Delete this routine?')) api('DELETE', `/api/arms/routines/${d.id}`).then(() => { S.routinesData = null; dirty(); }); },
  rcRefresh: () => api('POST', '/api/arms/recos/refresh').then((r) => { S.recosData = r; S.rcKey = null; APPS.recos.update(); }),
  cart: (d, ev) => { ev.target.checked ? S.cart.add(d.id) : S.cart.delete(d.id); S.rcKey = null; APPS.recos.update(); },
  cartCopy: () => { const cards = S.recosData.cards.filter((c) => S.cart.has(c.id)); const text = 'Set up these for me:\n' + cards.map((c) => `- ${c.kind === 'routine' ? `Routine “${c.routine.name}” (${c.routine.mode}, ${c.when}): ${c.routine.prompt}` : c.fix}`).join('\n'); navigator.clipboard.writeText(text).then(() => notify('answer', 'Cart copied', `${cards.length} item(s)`)); },
  cartSetup: () => api('POST', '/api/arms/recos/setup', { ids: [...S.cart] }).then((r) => { notify('answer', 'Set up', r.done.join(', ')); S.cart.clear(); S.recosData = null; S.routinesData = null; dirty(); }),
  app: (d) => openApp(d.app),
  palette: () => openPal(),
  bell: async () => { const on = pref('notify', '0') !== '1'; if (on && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {}); setPref('notify', on ? '1' : '0'); renderChrome(); notify('answer', on ? 'Desktop notifications on' : 'Desktop notifications off', on ? 'You get one when a job is answered, an agent asks you something, or a budget or limit is reached (while the window is in the background).' : ''); },
  sound: () => { setPref('sound', pref('sound', '0') === '1' ? '0' : '1'); renderChrome(); chime('answer'); },
  limContinue: () => api('POST', '/api/limits/continue').then((r) => { S.limits = r; dirty(); }),
  limWait: () => { S.alertDismissed = $('#alert').dataset.key; dirty(); },
  limRefresh: () => api('POST', '/api/limits/refresh').then((r) => { S.limits = r; S.usKey = null; dirty(); }),
  sel: (d, ev) => { if (ev.target.closest('[data-act="fold"],[data-act="openJob"]')) return; S.sel = d.id; S.itab = S.itab || 'mind'; writeHash(); if (S.app !== 'processes') openApp('processes'); else APPS.processes.update(); },
  sel2: (d) => { S.sel = d.id; openApp('processes'); },
  unsel: () => { S.sel = null; writeHash(); APPS.processes.update(); },
  fold: (d) => { S.collapsed.has(d.id) ? S.collapsed.delete(d.id) : S.collapsed.add(d.id); APPS.processes.update(); },
  expandAll: () => { S.collapsed.clear(); APPS.processes.update(); },
  itab: (d) => { S.itab = d.tab; S.itabKey = null; renderInspector(); },
  staffScope: (d) => api('POST', `/api/agents/${S.sel}/scope`, { team: !!d.team }),
  staffBack: () => api('POST', `/api/agents/${S.sel}/scope`, { restore: true }),
  kill: () => { const a = S.agents[S.sel]; if (confirm(`Stop ${a.persona} (PID ${a.no}) and its children?`)) api('POST', `/api/agents/${a.id}/stop`); },
  fresh: () => { const a = S.agents[S.sel]; if (confirm(`${a.persona} saves what matters to memory, then starts a fresh session. Continue?`)) api('POST', `/api/agents/${a.id}/refresh`); },
  review: () => api('POST', `/api/agents/${S.sel}/review`).then((r) => { if (r.id) { S.job = r.id; openApp('jobs'); } }),
  reset: () => { const a = S.agents[S.sel]; if (confirm(`Restart ${a.persona} with a new session, without saving to memory first?`)) api('POST', `/api/agents/${a.id}/reset`); },
  message: async () => { const text = $('#inspText').value.trim(); if (!text) return; const r = await api('POST', `/api/agents/${S.sel}/message`, { text }); $('#inspText').value = ''; if (r.ticketId) { S.job = r.ticketId; const w = () => (S.tickets[r.ticketId] ? openApp('jobs') : setTimeout(w, 150)); w(); } },
  standing: async () => { const text = $('#inspText').value.trim(); if (!text) { S.itab = 'standing'; S.itabKey = null; renderInspector(); $('#inspText').focus(); return; } try { const r = await api('POST', `/api/agents/${S.sel}/standing`, { text }); $('#inspText').value = ''; S.agents[S.sel].standing = r.standing; S.itab = 'standing'; S.itabKey = null; renderInspector(); notify('answer', 'Instruction kept', r.message); } catch (e) { notify('warn', 'Not kept', e.message); } },
  standingDel: async (d) => { const r = await api('DELETE', `/api/agents/${S.sel}/standing/${d.id}`); S.agents[S.sel].standing = r.standing; S.itabKey = null; renderInspector(); },
  feedback: async () => { const text = $('#inspText').value.trim(); if (!text) return; await api('POST', `/api/agents/${S.sel}/feedback`, { text }); $('#inspText').value = ''; notify('answer', 'Feedback saved', `${who(S.sel)} gets it at the start of their next task.`); },
  followup: async () => { const text = $('#inspText').value.trim(); if (!text) return; await api('POST', `/api/agents/${S.sel}/message`, { text }); $('#inspText').value = ''; },
  setupHide: () => { setPref('setupHidden', '1'); S.tdKey = null; dirty(); },
  jobBack: () => { S.job = null; S.jviewFor = null; writeHash(); dirty(); },
  openJob: (d) => { S.job = d.id; S.jtab = S.jtab || 'thread'; S.replay = null; openApp('jobs'); },
  toggleArch: () => { S.showArchived = !S.showArchived; APPS.jobs.update(); },
  // Comment on a line of a job's diff: a small box opens under the line; saved comments wait until you send them.
  diffNote: (d, ev) => {
    const old = document.querySelector('.dnote.edit'); if (old) old.remove();
    const line = (ev && ev.target && ev.target.closest && ev.target.closest('.dl')) || document.querySelector(`.dl[data-path="${CSS.escape(d.path)}"][data-i="${d.i}"]`);
    if (!line) return;
    const box = document.createElement('span');
    box.className = 'dnote edit';
    box.innerHTML = '<textarea rows="2" placeholder="What should change here? Enter saves, Esc cancels." aria-label="Comment on this line"></textarea>';
    line.after(box);
    const ta = box.firstChild;
    ta.focus();
    ta.onkeydown = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); box.remove(); return; }
      if (e.key !== 'Enter' || e.shiftKey) return;
      e.preventDefault();
      const text = ta.value.trim();
      if (!text) { box.remove(); return; }
      S.review = S.review || {};
      (S.review[S.job] = S.review[S.job] || []).push({ id: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, path: d.path, i: Number(d.i), line: Number(d.line) || 0, code: line.textContent.replace(/^\d*/, ''), text });
      S.jbodyKey = null; dirty();
    };
  },
  diffNoteDel: (d) => { S.review[S.job] = (S.review[S.job] || []).filter((n) => n.id !== d.id); S.jbodyKey = null; dirty(); },
  diffNotesClear: () => { if (confirm('Discard your comments on this job?')) { S.review[S.job] = []; S.jbodyKey = null; dirty(); } },
  diffNotesSend: async () => {
    const notes = (S.review || {})[S.job] || [];
    if (!notes.length) return;
    const ok = await api('POST', `/api/tickets/${S.job}/message`, { text: reviewMessage(notes) }).then(() => true).catch((e) => { alert(e.message); return false; });
    if (!ok) return;
    S.review[S.job] = []; S.jtab = 'thread'; S.jbodyKey = null; writeHash(); dirty();
    notifyQuiet(`Sent ${notes.length} comment${notes.length === 1 ? '' : 's'} to the lead.`);
  },
  commitOpen: () => { const id = S.job; S.commit = { id, pv: null }; S.jbodyKey = null; dirty(); api('GET', `/api/tickets/${id}/commit`).then((pv) => { if (S.commit && S.commit.id === id) { S.commit.pv = pv; S.jbodyKey = null; dirty(); } }).catch((e) => { S.commit = null; alert(e.message); }); },
  commitClose: () => { S.commit = null; S.jbodyKey = null; dirty(); },
  commitDo: async () => {
    const id = S.job, message = $('#commitMsg').value, paths = [...document.querySelectorAll('.commitFile:checked')].map((x) => x.value);
    if (!paths.length) return alert('Tick at least one file.');
    const r = await api('POST', `/api/tickets/${id}/commit`, { message, paths }).catch((e) => ({ error: e.message }));
    if (r.error) { if (S.commit) S.commit.message = message; return alert(r.error); }
    S.commit = null; S.jbodyKey = null; dirty();
    notifyQuiet(`Committed ${r.files} file${r.files === 1 ? '' : 's'} as ${r.sha.slice(0, 8)} on ${r.branch}. Nothing was pushed.`);
  },
  jobFilters: () => { S.jf.open = S.jf.open ? '' : '1'; setPref('jobFilters', JSON.stringify(S.jf)); APPS.jobs.update(); },
  jobFiltersClear: () => { S.jf = { ...JF_NONE, open: S.jf.open }; setPref('jobFilters', JSON.stringify(S.jf)); APPS.jobs.update(); },
  jtab: (d) => { S.jtab = d.tab; S.jbodyKey = null; writeHash(); renderJob(); },
  pause: () => api('POST', `/api/tickets/${S.job}/pause`),
  resume: () => api('POST', `/api/tickets/${S.job}/resume`),
  stop: () => { const id = S.job, t = S.tickets[id]; undoable(`Stopping #${t.n}…`, () => api('POST', `/api/tickets/${id}/stop`)); },
  archive: () => { const id = S.job, to = !S.tickets[id].archived; api('POST', `/api/tickets/${id}/archive`, { archived: to }).then(() => undoable(to ? `Archived #${S.tickets[id].n}` : `Unarchived #${S.tickets[id].n}`, () => {}, () => api('POST', `/api/tickets/${id}/archive`, { archived: !to }))); },
  delJob: () => { const id = S.job, t = S.tickets[id]; S.hiddenJobs = S.hiddenJobs || new Set(); S.hiddenJobs.add(id); if (S.job === id) S.job = null; dirty(); undoable(`Deleted #${t.n} ${short(t.title, 40)}`, () => api('DELETE', `/api/tickets/${id}`), () => { S.hiddenJobs.delete(id); S.job = id; dirty(); }); },
  budget: (d) => api('POST', `/api/tickets/${S.job}/budget`, { add: Number(d.add) }),
  startNow: () => api('POST', `/api/tickets/${S.job}/start`),
  queueJob: () => sendNewJob(true),
  thenJob: () => { S.njThen = S.job; S.njFork = null; openApp('newjob'); },
  forkAt: (d) => { S.njFork = { id: S.job, at: Number(d.at) }; S.njThen = null; openApp('newjob'); },
  njFork0: () => { S.njFork = null; openApp('newjob'); },
  wtStart: () => api('POST', `/api/tickets/${S.job}/walkthrough`).catch((e) => alert(e.message)),
  wtGo: (d) => { S.wtStep = { ...(S.wtStep || {}), [S.job]: Number(d.to) }; S.jbodyKey = null; renderJob(); },
  plan: (d) => { const id = S.job, note = ($('#planNote') || {}).value || ''; const send = () => api('POST', `/api/tickets/${id}/plan`, { decision: d.d, note }); if (d.d !== 'reject') return send(); undoable(`Rejecting the plan on #${S.tickets[id].n}…`, send); },
  qopt: (d) => api('POST', `/api/tickets/${d.id || S.job}/message`, { text: d.v }).then(() => { if (d.id) notifyQuiet(`Answered #${S.tickets[d.id].n}: ${short(d.v, 40)}`); }).catch((e) => alert(e.message)),
  lessonKeep: (d) => { const inp = $(`#lr-${d.lid}`); api('POST', `/api/agents/${d.id}/lesson-drafts/${d.lid}`, inp ? { text: inp.value } : {}).then(() => { S.lessonEdit = null; notifyQuiet('Lesson kept. The agent applies it from its next session.'); }).catch((e) => alert(e.message)); },
  lessonEdit: (d) => { S.lessonEdit = d.lid; S.tdKey = null; S.memKey = null; dirty(); setTimeout(() => { const i = $(`#lr-${d.lid}`); if (i) { i.focus(); i.select(); } }, 0); },
  lessonDrop: (d) => { S.hiddenDrafts = S.hiddenDrafts || new Set(); S.hiddenDrafts.add(d.lid); S.tdKey = null; dirty(); undoable('Lesson dropped', () => api('DELETE', `/api/agents/${d.id}/lesson-drafts/${d.lid}`), () => { S.hiddenDrafts.delete(d.lid); S.tdKey = null; dirty(); }); },
  rate: (d) => { S.rerate = false; api('POST', `/api/tickets/${S.job}/rate`, { score: Number(d.s), note: ($('#rateNote') || {}).value || '' }); },
  rerate: () => { S.rerate = true; S.jbodyKey = null; renderJob(); },
  revert: (d) => { const one = d.path; if (confirm(one ? `Undo the agents' changes to\n${one}?` : 'Undo every file change made on this job?')) api('POST', `/api/tickets/${S.job}/revert`, { path: one || undefined }).then(() => { S.jbodyKey = null; dirty(); }); },
  jobSend: () => {
    const text = $('#jtext').value.trim();
    if (!text) return;
    if (S.pendingSend) flushSend();
    const id = S.job;
    const delay = 0;
    S.pendingSend = { id, text, files: S.followFiles, at: Date.now(), secs: delay, timer: setTimeout(flushSend, delay * 1000) };
    $('#jtext').value = ''; delete S.compose[id]; setPref('compose', JSON.stringify(S.compose)); S.followFiles = []; $('#jfiles').innerHTML = '';
    if (!delay) flushSend(); else showSendBar();
  },
  undoSend: () => {
    const p = S.pendingSend;
    if (!p) return;
    clearTimeout(p.timer); S.pendingSend = null;
    if (S.job === p.id && $('#jtext')) { $('#jtext').value = p.text; S.followFiles = p.files; $('#jfiles').innerHTML = p.files.map((f) => fileChip(f, true)).join(''); $('#jtext').focus(); }
    S.compose[p.id] = p.text; setPref('compose', JSON.stringify(S.compose));
    showSendBar();
  },
  sendNow: () => flushSend(),
  sendQueuedNow: () => api('POST', `/api/tickets/${S.job}/send-now`).then((r) => notifyQuiet(r.error || r.message)).catch((e) => alert(e.message)),
  recallMsg: async () => {
    const t = S.tickets[S.job];
    if (!t) return;
    if (!queuedFid(t)) { const h = $('#jhint'); if (h) { h.dataset.old = h.textContent; h.textContent = 'Nothing to edit: your last message was already delivered.'; setTimeout(() => { if (h.dataset.old) h.textContent = h.dataset.old; }, 2500); } return; }
    const r = await api('POST', `/api/tickets/${t.id}/recall`);
    if (r.error) return notifyQuiet(r.error);
    const box = $('#jtext');
    if (!box) return;
    box.value = r.text + (box.value ? '\n' + box.value : '');
    S.followFiles = r.attachments || [];
    $('#jfiles').innerHTML = S.followFiles.map((f) => fileChip(f, true)).join('');
    box.focus(); box.setSelectionRange(box.value.length, box.value.length);
    S.compose[t.id] = box.value; setPref('compose', JSON.stringify(S.compose));
  },
  copyCode: (d, ev) => {
    const btn = ev.target.closest('.copy');
    const text = btn.parentElement.querySelector('pre').textContent;
    const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy'; }, 1200); };
    const fallback = () => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch {} ta.remove(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  },
  openFile: (d) => api('POST', '/api/open-file', { path: d.p, ticketId: S.app === 'jobs' ? S.job || undefined : undefined }).then((r) => { if (r.error) notify('warn', 'Could not open the file', r.error); }),
  planOpen: () => { S.planOpen = !S.planOpen; updateJobLive(); },
  planFull: () => { S.planFull = { ...(S.planFull || {}), [S.job]: true }; dirty(); },
  planNoteOpen: () => { S.planNoteOpen = { ...(S.planNoteOpen || {}), [S.job]: true }; dirty(); setTimeout(() => $('#planNote') && $('#planNote').focus(), 0); },
  boardRefresh: () => loadBoard(true).then(() => APPS.projects.update()),
  boardOpen: (d) => { S.boardOpen = S.boardOpen === d.name ? null : d.name; APPS.projects.update(); },
  boardContinue: async (d) => {
    const r = await api('POST', '/api/tasks', { text: `Continue ${d.name} where we left off.`, project: boardProject(d.lead) });
    S.boardAt = 0; S.job = r.id; S.jtab = 'thread';
    const wait = () => (S.tickets[r.id] ? openApp('jobs') : setTimeout(wait, 150));
    wait();
  },
  chipContinue: (d) => {
    const txt = $('#njText'); const sel = $('#njProject');
    txt.value = `Continue ${d.name} where we left off. ${txt.value.trim()}`.trim() + ' ';
    const proj = boardProject(d.lead);
    if (proj && sel) { sel.value = proj; setPref('project', proj); }
    txt.focus(); txt.setSelectionRange(txt.value.length, txt.value.length);
    routePreview();
  },
  wrapUp: () => api('POST', `/api/tickets/${S.job}/message`, { text: 'Wrap up: save the project handoff for what we did (current state, this session, next steps), then give me a short summary.' }),
  jobContinue: () => api('POST', `/api/tickets/${S.job}/continue`).catch((e) => alert(e.message)),
  jobNudge: () => api('POST', `/api/tickets/${S.job}/nudge`).catch((e) => alert(e.message)),
  jobRestartStuck: () => { const id = S.job; undoable(`Restarting the lead on #${S.tickets[id].n}…`, () => api('POST', `/api/tickets/${id}/restart-stuck`)); },
  wsApply: () => { const id = S.job; api('POST', `/api/tickets/${id}/workspace/apply`).then((r) => { S.ws = null; notifyQuiet(r.conflicts ? 'Applied with conflicts: look for conflict markers in the project.' : `Applied ${r.files} file change${r.files === 1 ? '' : 's'} to the project. Nothing was committed.`); }).catch((e) => alert(e.message)); },
  wsDiscard: () => { const id = S.job; undoable(`Discarding the workspace of #${S.tickets[id].n}`, () => api('POST', `/api/tickets/${id}/workspace/discard`).then(() => { S.ws = null; })); },
  pmAdd: () => { const v = $('#pmText').value.trim(); if (!v) return; api('POST', `/api/projects/${encodeURIComponent(S.pmProject)}/memory`, { kind: 'instruction', text: v }).then(() => { S.pm = null; renderProjectMemory(); }).catch((e) => alert(e.message)); },
  pmDel: (d) => api('DELETE', `/api/projects/${encodeURIComponent(S.pmProject)}/memory/${d.id}`).then(() => { S.pm = null; renderProjectMemory(); }).catch((e) => alert(e.message)),
  pmKind: (d) => { S.pmKind = d.k || null; renderProjectMemory(); },
  retry: () => { const t = S.tickets[S.job]; return api('POST', `/api/tickets/${t.id}/message`, { text: t.status === 'failed' ? `Please try again. The last attempt failed with: ${short(String(t.answer || '').replace(/\s+/g, ' '), 400)}` : 'Please try again: the last attempt was interrupted before you finished. Pick up where you stopped.' }); },
  stopAgent: (d) => { const a = S.agents[d.id]; if (a && confirm(`Stop ${a.persona}? Their lead is told and carries on without them.`)) return api('POST', `/api/agents/${a.id}/stop`); },
  threadMore: (d) => threadMore(d.id),
  chatMore: () => chatMore(),
  bgGroup: (d, ev) => { const el = ev.target.closest('details'); if (el) el.open = !el.open; if (S.openGroups.has(d.k)) S.openGroups.delete(d.k); else S.openGroups.add(d.k); },
  handoff: (d) => { S.handoffOpen = S.handoffOpen === d.k ? null : d.k; dirty(); },
  attachJob: () => { pickTarget = () => S.followFiles; pickDone = () => { $('#jfiles').innerHTML = S.followFiles.map((p) => fileChip(p, true)).join(''); }; $('#filePick').click(); },
  attachNew: () => { pickTarget = () => S.newFiles; pickDone = () => { $('#njFiles').innerHTML = S.newFiles.map((p) => fileChip(p, true)).join(''); }; $('#filePick').click(); },
  unfile: (d) => { S.newFiles = S.newFiles.filter((x) => x !== d.path); S.followFiles = S.followFiles.filter((x) => x !== d.path); if ($('#njFiles')) $('#njFiles').innerHTML = S.newFiles.map((p) => fileChip(p, true)).join(''); if ($('#jfiles')) $('#jfiles').innerHTML = S.followFiles.map((p) => fileChip(p, true)).join(''); },
  sendJob: () => sendNewJob(),
  deepen: (d, ev) => deepenDraft(d.box, d.note, ev.target.closest('button')),
  useTpl: (d) => useTemplate(d.k),
  firstJob: () => firstJob(),
  saveTpl: () => {
    const text = $('#njText').value.trim();
    if (!text) return notifyQuiet('Type the job first, then save it as a template.');
    const name = prompt('Name for this template:', text.split('\n')[0].slice(0, 30));
    if (!name) return;
    const list = userTemplates().filter((t) => t.name !== name);
    list.push({ name: name.slice(0, 40), text, effort: $('#njEffort').value || '', project: $('#njProject').value || '' });
    setPref('templates', JSON.stringify(list.slice(-12)));
    renderTemplates();
  },
  delTpl: (d) => { const list = userTemplates(); list.splice(+d.i, 1); setPref('templates', JSON.stringify(list)); renderTemplates(); },
  replay: () => { const tl = S.timeline[S.job] && S.timeline[S.job].data; if (!tl) return; S.replay = { job: S.job, t: tl.start, t0: tl.start, t1: tl.end || Date.now(), speed: 30, playing: true }; S.jbodyKey = null; renderJob(); },
  rpPlay: () => { const R = S.replay; if (R.t >= R.t1) R.t = R.t0; R.playing = !R.playing; S.jbodyKey = null; renderJob(); },
  rpExit: () => { S.replay = null; S.jbodyKey = null; renderJob(); },
  evalRestore: async () => {
    if (!confirm('Put the agents\' instructions back to the last run that passed? Later edits to them are lost.')) return;
    const r = await api('POST', '/api/evals/restore').catch((e) => ({ error: e.message }));
    if (r.error) return alert(r.error);
    notifyQuiet(r.message); S.evals = null; S.hKey = null; dirty();
  },
  downloadTrace: async (d) => {
    const r = await api('GET', `/api/tickets/${d.id}/trace?format=otlp`).catch((e) => ({ error: e.message }));
    if (r.error) return alert(r.error);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' }));
    a.download = `trace-job-${d.n}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  chatMode: (d) => { S.chatMode = d.v; S.chat = null; S.chatKey = null; S.chatRoomFor = null; APPS.messages.update(); },
  talkLead: (d) => { S.chatTeam = d.id; S.chatMode = 'talk'; S.chat = null; S.chatKey = null; if (S.app === 'messages') APPS.messages.update(); else openApp('messages'); },
  talkSend: async () => {
    const k = S.chatTeam, box = $('#mtText'), text = box.value.trim(), T = S.talk && S.talk[k];
    if (!text || !T || !T.list || T.thinking) return;
    box.value = '';
    const shown = T.list;
    S.talk[k] = { list: [...shown, { id: 'sending', from: 'user', t: Date.now(), text }], thinking: true };
    S.chatKey = null; dirty();
    const r = await api('POST', `/api/teams/${k}/talk`, { text }).catch((e) => ({ error: e.message }));
    S.talk[k] = { list: r.list || shown };
    S.chatKey = null; dirty();
    if (r.error) { if (S.chatTeam === k && !$('#mtText').value) $('#mtText').value = text; alert(r.error); }
  },
  talkDecide: async (d) => {
    const k = S.chatTeam, box = $(`#tk-${d.x}`);
    const r = await api('POST', `/api/teams/${k}/talk/${d.m}/${d.x}`, { decision: d.v, text: box ? box.value : undefined }).catch((e) => ({ error: e.message }));
    if (r.error) return alert(r.error);
    S.talk[k] = { list: r.list }; S.chatKey = null; dirty();
  },
  talkClear: async () => {
    const k = S.chatTeam;
    if (!confirm(`Clear your chat with ${who(k)}? Jobs it created stay.`)) return;
    const r = await api('DELETE', `/api/teams/${k}/talk`).catch((e) => ({ error: e.message }));
    if (r.error) return alert(r.error);
    S.talk[k] = { list: [] }; S.chatKey = null; dirty();
  },
  chatTeam: (d) => { S.chatTeam = d.id; S.chat = null; S.chatKey = null; APPS.messages.update(); },
  askTeam: async () => { const text = $('#mtText').value.trim(); if (!text) return; const r = await api('POST', `/api/teams/${S.chatTeam}/ask`, { text }); $('#mtText').value = ''; if (r.id) { S.job = r.id; const w = () => (S.tickets[r.id] ? openApp('jobs') : setTimeout(w, 150)); w(); } },
  memSel: (d) => { S.memAgent = d.id; S.memKey = null; APPS.memory.update(); },
  libPage: (d) => { S.libTeam = d.team; S.libPage = d.path; APPS.library.update(); },
  libCheck: async () => { const r = await api('GET', `/api/teams/${S.libTeam}/check`).catch((e) => ({ text: e.message })); S.libCheck = { team: S.libTeam, text: r.text, at: Date.now() }; APPS.library.update(); },
  libTidy: () => api('POST', `/api/teams/${S.libTeam}/tidy`).then((r) => notify('answer', 'Library', r.message || 'Tidy-up queued.')).catch((e) => alert(e.message)),
  healthRefresh: () => { S.hKey = null; refreshHealth(); },
  lessonDel: (d) => api('DELETE', `/api/agents/${d.id}/lessons/${d.lid}`).catch((e) => alert(e.message)),
  evalRun: () => api('POST', '/api/evals/run').then((r) => { S.evals = null; S.hKey = null; notifyQuiet(r.message); dirty(); }).catch((e) => alert(e.message)),
  selftest: () => { S.selftest = { status: 'running', steps: [], startedAt: Date.now() }; S.hKey = null; dirty(); api('POST', '/api/selftest').catch((e) => alert(e.message)); },
  saveRole: (d, ev) => api('POST', '/api/config/role', { key: d.key, team: d.team, model: $('#m_' + d.key).value || undefined, effort: $('#e_' + d.key).value || undefined, prompt: $('#p_' + d.key) ? $('#p_' + d.key).value : undefined }).then(() => { ev.target.textContent = 'Saved ✓'; setTimeout(() => { S.cfg = null; dirty(); }, 700); }).catch((e) => alert(e.message)),
  delRole: (d) => { if (confirm('Remove this role? Staff already hired keep working.')) api('DELETE', `/api/config/role/${d.key}`).then(() => { S.cfg = null; dirty(); }).catch((e) => alert(e.message)); },
  addRole: (d) => { const v = (n) => $(`#nr_${n}_${d.team}`).value; api('POST', '/api/config/role', { team: d.team, name: v('name'), access: v('access'), model: v('model'), effort: v('effort'), description: v('desc'), prompt: v('prompt') }).then(() => { S.cfg = null; dirty(); }).catch((e) => alert(e.message)); },
  lwDraft: (d) => {
    const v = (n) => ($('#lw_' + n) || {}).value || '';
    S.lw = { purpose: v('purpose'), persona: v('persona'), room: v('room'), cwd: v('cwd').trim(), busy: !d.skip };
    if (d.skip) { S.lw.draft = { persona: S.lw.persona, room: S.lw.room, cwd: S.lw.cwd || '~', access: 'edit', model: 'opus', effort: 'high', description: S.lw.purpose, keywords: [], prompt: '', roles: [{ name: 'Researcher', description: 'Reads code, docs and the web and reports findings with sources.', access: 'web' }] }; S.cfgKey = null; return dirty(); }
    S.cfgKey = null; dirty();
    api('POST', '/api/config/team/draft', { purpose: S.lw.purpose, persona: S.lw.persona, room: S.lw.room, cwd: S.lw.cwd })
      .then((r) => { S.lw.draft = r; }).catch((e) => alert(e.message)).finally(() => { S.lw.busy = false; S.cfgKey = null; dirty(); });
  },
  lwTemplate: (d) => {
    const cwd = (($('#lw_cwd') || {}).value || '').trim();
    api('GET', `/api/config/team/templates/${encodeURIComponent(d.id)}/draft${cwd ? `?cwd=${encodeURIComponent(cwd)}` : ''}`)
      .then((r) => { S.lw = { purpose: '', persona: r.persona, room: r.room, cwd: r.cwd, draft: r }; S.cfgKey = null; dirty(); }).catch((e) => alert(e.message));
  },
  tplSave: (d) => {
    const title = prompt('Name for this template:', '');
    if (title === null) return;
    api('POST', '/api/config/team/templates', { lead: d.lead, title: title.trim() || undefined })
      .then((r) => { S.tpls = null; S.cfgKey = null; dirty(); notifyQuiet(`Saved "${r.title}". It is under New team lead → Start from a template.`); }).catch((e) => alert(e.message));
  },
  teamExport: async (d) => {
    const r = await api('GET', `/api/config/team/export?lead=${encodeURIComponent(d.lead)}`).catch((e) => ({ error: e.message }));
    if (r.error) return alert(r.error);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }));
    a.download = `${String(d.name || 'team').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team'}.agentic-team.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    notifyQuiet('Team exported. Share the file; it holds no jobs, memory or paths.');
  },
  teamImport: () => {
    const pick = document.createElement('input');
    pick.type = 'file'; pick.accept = '.json,application/json';
    pick.onchange = async () => {
      const f = pick.files[0]; if (!f) return;
      let file; try { file = JSON.parse(await f.text()); } catch { return alert('That file is not valid JSON.'); }
      const r = await api('POST', '/api/config/team/import', file).catch((e) => ({ error: e.message }));
      if (r.error) return alert(r.error);
      S.tpls = null;
      ACT.lwTemplate({ id: r.id });
      notifyQuiet(`Imported "${r.title}". Review it, then create the lead. Read its instructions first: they came from someone else.`);
    };
    pick.click();
  },
  tplDel: (d) => { if (!confirm('Remove this template? Teams made from it stay.')) return; api('DELETE', `/api/config/team/templates/${encodeURIComponent(d.id)}`).then(() => { S.tpls = null; S.cfgKey = null; dirty(); }).catch((e) => alert(e.message)); },
  lwBack: () => { lwRead(); S.lw.draft = null; S.cfgKey = null; dirty(); },
  lwRoleAdd: () => { lwRead(); S.lw.draft.roles.push({ name: '', description: '', access: 'readonly' }); S.cfgKey = null; dirty(); },
  lwRoleDel: (d) => { lwRead(); S.lw.draft.roles.splice(Number(d.i), 1); S.cfgKey = null; dirty(); },
  lwCreate: () => {
    const D = lwRead();
    if (!D.persona.trim() || !D.room.trim()) return alert('The lead needs a name and a team.');
    S.lw.busy = true; S.cfgKey = null; dirty();
    api('POST', '/api/config/team', D).then(() => { notifyQuiet(`${D.persona} joined as lead of ${D.room}.`); S.lw = null; S.cfg = null; dirty(); })
      .catch((e) => { S.lw.busy = false; S.cfgKey = null; dirty(); alert(e.message); });
  },
  addTeam: () => { const v = (n) => $('#nt_' + n).value; api('POST', '/api/config/team', { persona: v('persona'), room: v('room'), cwd: v('cwd'), access: v('access'), description: v('desc') }).then(() => { S.cfg = null; dirty(); }).catch((e) => alert(e.message)); },
  addProj: () => { S.cfg.projects.push({ name: '', path: '', department: S.cfg.residents.find((k) => k !== S.cfg.root), description: '' }); S.cfgKey = null; dirty(); },
  delProj: (d) => { S.cfg.projects.splice(Number(d.i), 1); S.cfgKey = null; dirty(); },
  saveProj: () => { const list = S.cfg.projects.map((p, i) => ({ ...p, name: $('#pj_name_' + i).value.trim(), path: $('#pj_path_' + i).value.trim(), department: $('#pj_dep_' + i).value, description: $('#pj_desc_' + i).value.trim(), leadEffort: $('#pj_eff_' + i).value || undefined, keywords: $('#pj_kw_' + i).value.split(',').map((x) => x.trim()).filter(Boolean), verify: $('#pj_ver_' + i).value.split(';;').map((x) => x.trim()).filter(Boolean), sandbox: $('#pj_sbx_' + i) && $('#pj_sbx_' + i).checked ? true : undefined })).filter((p) => p.name && p.path); api('PUT', '/api/projects', list).then(async () => { const st = await api('GET', '/api/state'); S.projects = st.projects; S.cfg = null; dirty(); notify('answer', 'Projects saved', ''); }).catch((e) => alert(e.message)); },
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const f = ACT[el.dataset.act];
  if (!f) return;
  if (el.tagName !== 'INPUT') ev.preventDefault();
  try { const r = f(el.dataset, ev); if (r && r.catch) r.catch((e) => alert(e.message)); } catch (e) { alert(e.message); }
});
