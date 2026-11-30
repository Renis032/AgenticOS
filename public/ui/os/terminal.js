'use strict';
// Terminal: ps, jobs, open, kill, new, and every office script.
// ================================================================ app: Terminal
APPS.terminal = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="toolbar"><h1>Terminal</h1><span class="hint">Office scripts and system commands. Type <code>help</code>.</span></div>
      <div class="term" id="termOut"></div><div class="termin"><span>agentos $</span><input id="termIn" autocomplete="off" spellcheck="false"></div></div>`;
    const inp = $('#termIn');
    inp.onkeydown = (e) => {
      const T = S.term;
      if (e.key === 'Enter') { const v = inp.value; inp.value = ''; T.hi = -1; if (v.trim()) { T.hist.push(v); termRun(v.trim()); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (T.hist.length) { T.hi = T.hi < 0 ? T.hist.length - 1 : Math.max(0, T.hi - 1); inp.value = T.hist[T.hi]; } }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (T.hi >= 0) { T.hi = Math.min(T.hist.length, T.hi + 1); inp.value = T.hist[T.hi] || ''; if (T.hi >= T.hist.length) T.hi = -1; } }
    };
    if (!S.term.out.length) termPrint('m', 'Agentic OS terminal. Commands: help · ps · jobs · open <pid|#job> · kill <pid> · new <job text> · clear · and every office script (e.g. count README.md).');
    termRender();
    setTimeout(() => inp.focus(), 0);
    $('#termOut').onclick = () => inp.focus();
  },
  update() {},
};
function termPrint(cls, text) { S.term.out.push({ cls, text }); if (S.term.out.length > 400) S.term.out.splice(0, 100); termRender(); }
function termRender() { const o = $('#termOut'); if (!o) return; o.innerHTML = S.term.out.map((l) => `<div class="${l.cls}">${esc(l.text)}</div>`).join(''); o.scrollTop = o.scrollHeight; }
function argv(s) { return (s.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((w) => w.replace(/^(["'])(.*)\1$/, '$2')); }
async function termRun(line) {
  termPrint('c', '$ ' + line);
  const [cmd, ...args] = argv(line);
  const byPid = (x) => Object.values(S.agents).find((a) => String(a.no) === String(x) || a.persona.toLowerCase() === String(x).toLowerCase());
  if (cmd === 'clear') { S.term.out = []; return termRender(); }
  if (cmd === 'help') return termPrint('', ['ps                 process tree', 'jobs               open and recent jobs', 'open <pid|#n>      inspect a process or job', 'kill <pid>         stop a running process', 'new <text>         start a job', 'clear', '', 'Office scripts:', ...S.scripts.map((x) => `  ${x.usage.padEnd(58)} ${x.does}`)].join('\n'));
  if (cmd === 'ps') return termPrint('', procRows().map(({ a, glyph }) => `${String(a.no || '').padStart(4)}  ${(glyph + a.persona).padEnd(26)} ${`${a.model || '-'}/${a.effort || '-'}`.padEnd(14)} ${stateLabel(a.resident && a.current ? 'running' : a.status).padEnd(9)} ${(agentJob(a) ? '#' + agentJob(a).n : '-').padEnd(5)} ${money(a.costUsd)}`).join('\n'));
  if (cmd === 'jobs') return termPrint('', Object.values(S.tickets).filter((t) => !t.archived).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20).map((t) => `#${String(t.n).padEnd(4)} ${stateLabel(t.status).padEnd(10)} ${money(t.costUsd).padStart(7)}  ${short(t.title, 70)}`).join('\n') || 'no jobs');
  if (cmd === 'open') { const x = args[0] || ''; if (x.startsWith('#')) { const t = Object.values(S.tickets).find((j) => '#' + j.n === x); if (t) { S.job = t.id; return openApp('jobs'); } } const a = byPid(x); if (a) { S.sel = a.id; return openApp('processes'); } return termPrint('e', 'not found: ' + x); }
  if (cmd === 'kill') { const a = byPid(args[0]); if (!a) return termPrint('e', 'no such process'); await api('POST', `/api/agents/${a.id}/stop`).catch((e) => termPrint('e', e.message)); return termPrint('m', `sent stop to ${a.persona} (${a.no})`); }
  if (cmd === 'new') { const text = args.join(' '); if (!text) return termPrint('e', 'usage: new <job text>'); const r = await api('POST', '/api/tasks', { text }).catch((e) => termPrint('e', e.message)); if (r) termPrint('m', `job started (${r.id}); open it in Jobs.`); return; }
  if (S.scripts.some((x) => x.name === cmd)) {
    const r = await api('POST', '/api/script', { name: cmd, args }).catch((e) => ({ error: e.message }));
    return termPrint(r.error ? 'e' : '', r.error || r.message);
  }
  termPrint('e', `unknown command: ${cmd} (try help)`);
}
