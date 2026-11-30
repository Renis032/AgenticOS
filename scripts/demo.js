#!/usr/bin/env node
'use strict';
// Development command (not an agent script): `./agentos demo` opens a throwaway office to look around in: Fernhill
// Outdoor, a made-up online shop for hiking gear, as if it had been running its work through the office for twelve weeks
// (scripts/demo-data.js). Three teams (engineering, marketing, market research) with their specialists, four projects
// with real files, a history of jobs with costs, plans, failed checks and ratings, and things happening now: a finished
// job with a diff to review and commit, a plan waiting for your OK, a question with one-click answers, a second desk
// taking a job because the lead is busy, a research job with two specialists at work, and an overnight queue.
// It uses a stand-in for `claude` that writes canned answers, so it needs no Claude account and spends nothing.
// Closing the window (or Ctrl-C) stops the demo and deletes its folder; your own office and data are never touched.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The stand-in for `claude`: speaks the same stream-json as the real CLI, and answers by what the job says
// (ANSWERS in scripts/demo-data.js, written to answers.json). It can really edit a project file, through the office's
// own "save before edit" call, so the job has a diff; wait until the demo releases it (a plan or a question you have
// to settle first); or keep working with progress reports, so the process tree has something live in it.
const FAKE_CLAUDE = `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), http = require('http');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const sid = 'demo-' + process.pid;
const DIR = process.env.AGENTOS_DEMO_DIR || '', ME = process.env.WORKPLACE_AGENT_ID || '';
const usage = { input_tokens: 1200, cache_read_input_tokens: 18000, cache_creation_input_tokens: 900, output_tokens: 420 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (p, body) => new Promise((resolve) => {
  let token = ''; try { token = fs.readFileSync(path.join(DIR, 'office', 'data', 'app-token'), 'utf8').trim(); } catch {}
  const port = process.env.WORKPLACE_PORT, data = JSON.stringify(body);
  const req = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { 'x-agentos-token': token, 'content-type': 'application/json', host: '127.0.0.1:' + port } }, (res) => { res.resume(); res.on('end', resolve); });
  req.on('error', resolve); req.setTimeout(5000, () => { req.destroy(); resolve(); }); req.write(data); req.end();
});
// One-off calls (-p): "Ask the office" gets a canned answer that cites the demo's jobs; anything else gets "ok".
if (!(process.argv.includes('stream-json') && process.argv.includes('--input-format'))) {
  let p = '';
  process.stdin.on('data', (d) => { p += d; });
  process.stdin.on('end', () => {
    const asked = /Agentic OS office/.test(p);
    // A specialist's task that takes a while: it keeps reporting progress until the demo ends.
    let slow = false; try { slow = JSON.parse(fs.readFileSync(path.join(DIR, 'answers.json'), 'utf8')).some((a) => a.slow && p.includes(a.match)); } catch {}
    if (slow && ME) {
      const steps = ['Reading the first source', 'Collecting the figures', 'Checking them against a second source', 'Writing up the table'];
      let i = 0;
      const tick = () => post('/api/progress', { agentId: ME, status: steps[i % steps.length], percent: Math.min(90, 10 + i++ * 7) });
      tick(); setInterval(tick, 6000);
      return;
    }
    const result = asked ? 'In this demo office, **Renko** fixed the checkout total and is waiting for your OK on the back-in-stock plan, a second Renko desk wrote the release notes, **Iris** has a question about the December newsletter, and **Theo** has two specialists comparing merino suppliers. *(Demo: no model was called.)*' : 'ok';
    out({ type: 'result', subtype: 'success', is_error: false, result, session_id: sid, total_cost_usd: 0, num_turns: 1, usage: {} });
    process.exit(0);
  });
  const giveUp = setTimeout(() => process.stdin.emit('end'), 2000);
  process.stdin.once('end', () => clearTimeout(giveUp));
} else {
out({ type: 'system', subtype: 'init', session_id: sid, model: 'claude-opus-5-5', cwd: process.cwd() });
const say = (content) => out({ type: 'assistant', message: { id: 'msg_' + Date.now() + Math.random(), model: 'claude-opus-5-5', content, usage } });
let ANSWERS = []; try { ANSWERS = JSON.parse(fs.readFileSync(path.join(DIR, 'answers.json'), 'utf8')); } catch {}
const INPUT = { Read: { file_path: 'README.md' }, Grep: { pattern: 'shipping' }, Edit: { file_path: 'src/cart.js' }, Write: { file_path: 'drafts/draft.md' }, Bash: { command: 'node test/run.js', description: 'Run the tests' }, WebSearch: { query: 'merino wool fabric suppliers Europe' }, WebFetch: { url: 'https://example.com/suppliers' } };
let queue = Promise.resolve(), buf = '';
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    let m; try { m = JSON.parse(line); } catch { continue; }
    const text = typeof m.message?.content === 'string' ? m.message.content : JSON.stringify(m.message?.content || '');
    queue = queue.then(() => turn(text));
  }
});
async function tool(name) {
  const id = 'toolu_demo_' + Date.now() + Math.floor(Math.random() * 1000);
  say([{ type: 'tool_use', id, name, input: INPUT[name] || {} }]);
  await sleep(500 + Math.random() * 500);
  out({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
}
let last = {};
async function turn(text) {
  // Only the job itself decides the answer, not the handoff or the notes the office puts in front of it.
  const focus = text.includes('[Ticket #') ? text.slice(text.lastIndexOf('[Ticket #')) : text;
  // A message that is not a new job (the office sending the lead back to finish something) gets the same answer again.
  const hit = ANSWERS.find((a) => focus.includes(a.match)) || (text.includes('[Ticket #') ? {} : last);
  last = hit;
  await sleep(700);
  say([{ type: 'thinking', thinking: 'Reading the request and what the team already knows before I start.' }]);
  await sleep(700);
  for (const name of hit.tools || ['Read']) await tool(name);
  for (const e of hit.edits || []) {
    const file = path.join(DIR, 'business', e.file);
    await post('/api/files/before', { agentId: ME, file });
    try { const src = fs.readFileSync(file, 'utf8'); if (src.includes(e.find)) fs.writeFileSync(file, src.replace(e.find, e.replace)); } catch {}
  }
  if (hit.hold) while (!fs.existsSync(path.join(DIR, 'release-' + hit.hold))) await sleep(500);
  if (hit.evidence) { await tool('Bash'); await post('/api/report-evidence', { agentId: ME, items: hit.evidence.map((evidence, i) => ({ criterion: i + 1, met: true, evidence })) }); }
  if (hit.slow) {
    const steps = ['Reading the first source', 'Collecting prices', 'Checking lead times', 'Comparing minimum orders', 'Writing up the table'];
    for (let i = 0; ; i++) { await post('/api/progress', { agentId: ME, status: steps[i % steps.length], percent: Math.min(90, 10 + i * 6) }); await tool(i % 2 ? 'WebFetch' : 'WebSearch'); await sleep(5000 + Math.random() * 3000); }
  }
  await sleep(900);
  const answer = hit.answer || 'Done. *(Demo office: no model was called and nothing was spent.)*';
  say([{ type: 'text', text: answer }]);
  out({ type: 'result', subtype: 'success', is_error: false, result: answer, session_id: sid, total_cost_usd: Number(process.env.AGENTOS_DEMO_COST) || 0, num_turns: 3, duration_ms: 3200, usage });
}
setInterval(() => {}, 1 << 30);
}
`;

function call(port, token, method, p, body, timeout = 8000) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port, path: p, method, headers: { 'x-agentos-token': token, 'content-type': 'application/json', host: `127.0.0.1:${port}` } }, (res) => {
      let s = '';
      res.on('data', (c) => (s += c));
      res.on('end', () => { try { resolve(JSON.parse(s)); } catch { resolve(s); } });
    });
    req.on('error', () => resolve(null));
    req.setTimeout(timeout, () => { req.destroy(); resolve(null); });
    if (data) req.write(data);
    req.end();
  });
}

const freePort = () => new Promise((resolve) => { const s = require('net').createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });

const D = require('./demo-data');
const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const git = (cwd, ...args) => spawnSync('git', ['-c', 'user.name=Fernhill', '-c', 'user.email=dev@fernhill.invalid', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args], { cwd, stdio: 'ignore' });

// The business on disk: a folder per project with its files (a git repository, so a job's changes can be committed),
// the roster with the engineering team, the projects, and a handoff per engineering project.
function buildBusiness(work, office) {
  const biz = path.join(work, 'business');
  for (const P of D.PROJECTS) {
    const dir = path.join(biz, P.folder);
    for (const [f, text] of Object.entries(P.files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
    git(dir, 'init', '-q'); git(dir, 'add', '.'); git(dir, 'commit', '-q', '-m', 'Import');
  }
  const roster = JSON.parse(fs.readFileSync(path.join(office, 'roster.example.json'), 'utf8'));
  const eng = roster.roles[D.LEAD_IDS.eng], base = roster.roles.researcher;
  Object.assign(eng, { name: D.ENGINEERING.name, persona: D.ENGINEERING.persona, room: D.ENGINEERING.room, description: D.ENGINEERING.description, cwd: biz,
    prompt: `At ${D.BUSINESS} you lead engineering: the storefront web shop and the warehouse API.\n\n${eng.prompt}` });
  eng.handoffs.projectsRoot = biz;   // the lead looks only at the demo's projects, never at the user's real folders
  if (eng.team) delete eng.team.router;
  for (const [key, r] of Object.entries(D.ENGINEERING.roles)) {
    roster.roles[key] = { ...base, ...r, cwd: biz, children: [], prompt: `You are a ${r.name} at ${D.BUSINESS}. ${r.description} Report what you changed and what you checked.` };
    eng.children.push(key);
  }
  fs.writeFileSync(path.join(office, 'roster.json'), JSON.stringify(roster, null, 2));
  fs.writeFileSync(path.join(office, 'projects.json'), JSON.stringify(D.PROJECTS.map((P) => ({ name: P.name, path: path.join(biz, P.folder), department: D.LEAD_IDS[P.lead], description: P.description, keywords: P.keywords, ...(P.verify ? { verify: P.verify } : {}) })), null, 2));
  const hdir = path.join(office, 'teams', 'personal', 'projects');
  fs.mkdirSync(hdir, { recursive: true });
  const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
  D.PROJECTS.filter((P) => P.handoff).forEach((P, i) => {
    const h = P.handoff, updated = day(i ? 9 : 1);
    fs.writeFileSync(path.join(hdir, `${P.folder}.md`), `# ${P.folder} — handoff\n\nProject folder: ${path.join(biz, P.folder)}\nUpdated ${updated} by Renko.\n\n## Current state\n\n${h.state}\n\n## Open / next\n${h.next.map((x, k) => `${k + 1}. ${x}`).join('\n')}\n\n## Session log\n\n${h.sessions.map(([title, text], k) => `### ${day((i ? 9 : 1) + k * 6)} · ${title}\n${text}`).join('\n\n')}\n`);
  });
  return biz;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`usage: ./agentos demo [--no-window] [--keep]\n  A throwaway office for ${D.BUSINESS}, a made-up online shop: three teams, twelve weeks of jobs, and work going on now.\n  Stand-in agents: no Claude account, nothing spent.\n` +
      '  --no-window  print a browser link instead of opening the window\n  --keep       keep the demo folder afterwards');
    return;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'agentos-demo-'));
  const office = path.join(work, 'office');
  spawnSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', '--exclude', 'data', '--exclude', 'teams', '--exclude', 'backups',
    '--exclude', 'roster.json', '--exclude', 'projects.json', '--exclude', 'inbox/*', '--exclude', 'artifacts/*', `${ROOT}/`, `${office}/`]);
  const biz = buildBusiness(work, office);
  const claude = path.join(work, 'claude');
  fs.writeFileSync(claude, FAKE_CLAUDE, { mode: 0o755 });
  fs.writeFileSync(path.join(work, 'answers.json'), JSON.stringify(D.ANSWERS));

  const port = await freePort();
  const env = { ...process.env, AGENTOS_TEST_PARENT: String(process.pid), WORKPLACE_PORT: String(port), CLAUDE_BIN: claude, AGENTOS_DEMO_DIR: work };
  const DATA = path.join(office, 'data');
  const token = () => { try { return fs.readFileSync(path.join(DATA, 'app-token'), 'utf8').trim(); } catch { return ''; } };
  let server = null, window = null;
  const startServer = async () => {
    server = spawn(process.execPath, ['server.js'], { cwd: office, env, stdio: 'ignore', detached: true });
    for (let i = 0; i < 60; i++) { await sleep(250); if (token() && await call(port, token(), 'GET', '/api/limits')) return true; }
    return false;
  };
  // The server saves its state as it stops, so nothing is read or removed until it has exited.
  const stopServer = async () => {
    const s = server;
    if (!s) return;
    const exited = new Promise((r) => { if (s.exitCode !== null || s.signalCode) r(); else { s.once('exit', r); setTimeout(r, 4000); } });
    try { process.kill(-s.pid, 'SIGTERM'); } catch {}
    spawnSync('pkill', ['-f', claude]);
    await exited;
    try { process.kill(-s.pid, 'SIGKILL'); } catch {}
    await sleep(300);
  };
  const stop = async () => {
    try { if (window) window.kill('SIGTERM'); } catch {}
    await stopServer();
    if (!args.includes('--keep')) fs.rmSync(work, { recursive: true, force: true });
    else console.log(`Demo folder kept: ${work}`);
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, () => stop().then(() => process.exit(130)));
  const fail = async (why) => { console.error(why); await stop(); process.exit(1); };

  // ---- First start: the teams are made the way a user makes them, and every specialist is hired by doing one task.
  if (!await startServer()) await fail('The demo office did not start.');
  let T = token();
  const A = (method, p, body, timeout) => call(port, T, method, p, body, timeout);
  console.log(`Setting up ${D.BUSINESS}: three teams, four projects, twelve weeks of work…`);
  for (const team of D.TEMPLATE_TEAMS) {
    const draft = await A('GET', `/api/config/team/templates/${team.template}/draft`);
    if (!draft || draft.error) await fail(`Could not open the ${team.template} template.`);
    const made = await A('POST', '/api/config/team', { ...draft, persona: team.persona, room: team.room, cwd: path.join(biz, team.folder) });
    if (!made || !made.ok) await fail(`Could not create the ${team.room} team: ${made && made.error}`);
  }
  await sleep(1500);
  const roster = JSON.parse(fs.readFileSync(path.join(office, 'roster.json'), 'utf8'));
  for (const lead of Object.values(D.LEAD_IDS)) {
    await A('POST', '/api/tasks', { text: 'Say hello to your team.', lead });
    await sleep(900);
    // One at a time: two teammates at once would need a plan first, like any big delegation.
    for (const role of roster.roles[lead].children.filter((c) => c !== 'self' && c !== 'researcher')) {
      const r = await A('POST', '/api/delegate', { parentId: lead, assignments: [{ role, title: 'Hello', task: 'Say hello.', pin_model: true, model: roster.roles[role].model || 'sonnet', effort: 'low', pin_reason: 'demo' }] }, 20000);
      if (process.env.AGENTOS_DEMO_DEBUG) console.log(lead, role, JSON.stringify(r).slice(0, 300));
    }
  }
  await sleep(5000);
  await stopServer();

  // ---- Twelve weeks of history, written the way the office stores it: jobs, each agent's events, usage, the eval.
  const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
  const agents = read('agents.json'), now = Date.now();
  const who = { root: roster.root, leads: D.LEAD_IDS, staff: {}, staffModel: {} };
  for (const [team, lead] of Object.entries(D.LEAD_IDS)) {
    who.staff[team] = {};
    for (const a of agents.filter((x) => x.staff && x.homeId === lead)) {
      const short = slug(roster.roles[a.role] ? roster.roles[a.role].name : a.role);
      who.staff[team][short] = a.id;
      if (short === 'web-researcher') who.staff[team].researcher = a.id;
      who.staffModel[a.id] = a.model || 'sonnet';
    }
  }
  const H = D.history(now, who);
  for (const a of agents) {
    const mine = H.events[a.id] || [];
    const spent = Math.round(mine.reduce((sum, e) => sum + (e.costUsd || 0), 0) * 100) / 100;
    if (a.staff) {
      const rows = H.staff[a.id] || [];
      Object.assign(a, { tickets: rows.map((r) => r.ticketId), history: rows.slice(-30), tasksDone: rows.length, tasksFailed: 0, costUsd: spent, createdAt: now - 84 * 86400000, hiredAt: now - 84 * 86400000, title: rows.length ? rows[rows.length - 1].title : a.title, ticketId: null, status: 'idle', progress: '' });
    } else {
      const team = Object.keys(D.LEAD_IDS).find((k) => D.LEAD_IDS[k] === a.id);
      Object.assign(a, { ticketsHandled: H.handled[a.id] || mine.filter((e) => e.kind === 'result').length, current: null, inbox: [], lastTicketId: null, costUsd: spent, status: 'idle', progress: '', createdAt: now - 84 * 86400000,
        lessons: D.LESSONS.filter((l) => l.lead === team).map((l, i) => ({ id: `demo${team}${i}`, t: now - l.daysAgo * 86400000, ticketN: l.n, text: l.text, reason: l.reason })) });
    }
    fs.writeFileSync(path.join(DATA, 'events', `${a.id}.jsonl`), mine.map((e) => JSON.stringify(e)).join('\n') + (mine.length ? '\n' : ''));
  }
  fs.writeFileSync(path.join(DATA, 'agents.json'), JSON.stringify(agents, null, 1));
  fs.writeFileSync(path.join(DATA, 'tickets.json'), JSON.stringify({ seq: H.tickets.length, tickets: H.tickets }, null, 1));
  fs.writeFileSync(path.join(DATA, 'limits.json'), JSON.stringify(D.limits(now)));
  fs.writeFileSync(path.join(DATA, 'evals.jsonl'), D.evals(now).map((r) => JSON.stringify(r)).join('\n') + '\n');
  for (const f of ['agents.json.bak', 'tickets.json.bak', 'sessions.jsonl']) fs.rmSync(path.join(DATA, f), { force: true });
  fs.rmSync(path.join(DATA, 'traces'), { recursive: true, force: true });

  // ---- Second start: what the teams know, and the work going on now.
  if (!await startServer()) await fail('The demo office did not start again.');
  T = token();
  const L = D.LEAD_IDS;
  for (const [team, content] of Object.entries(D.MEMORIES)) await A('POST', '/api/memory', { agentId: L[team], content });
  for (const page of D.LIBRARY) await A('POST', '/api/docs/add', { agentId: L[page.lead], page: page.page, text: page.text });
  for (const m of D.PROJECT_MEMORY) await A('POST', `/api/projects/${encodeURIComponent(m.project)}/memory`, { kind: m.kind, text: m.text });
  await A('POST', '/api/lessons', { agentId: L[D.LESSON_DRAFT.lead], text: D.LESSON_DRAFT.text, reasoning: D.LESSON_DRAFT.reasoning });
  await A('POST', '/api/arms/routines', { name: 'Weekly sales summary for the owner', prompt: 'Summarise last week\'s storefront sales for the owner: orders, revenue, best sellers, anything that sold out, in ten lines.', mode: 'active', schedule: { type: 'weekly', day: 1, at: '08:00' }, project: 'Storefront', capUsdWeek: 3 });
  for (const text of D.LIVE.queued) await A('POST', '/api/tasks', { text, project: /SKU/.test(text) ? 'Warehouse API' : 'Storefront', overnight: true });
  // A finished job with a real change to review, comment on and commit; its checks are the project's own tests.
  await A('POST', '/api/tasks', D.LIVE.fixed);
  // A research job with two specialists at work, and a question for you from marketing.
  await A('POST', '/api/tasks', D.LIVE.research);
  const asked = await A('POST', '/api/tasks', D.LIVE.question);
  await sleep(1500);
  const helpers = roster.roles[L.research].children.filter((c) => c !== 'self' && c !== 'researcher').slice(0, 2);
  helpers.forEach((role, i) => A('POST', '/api/delegate', { parentId: L.research, assignments: [{ role, title: i ? 'Lead times and minimum orders' : 'Prices per metre', task: `Gather the ${i ? 'lead times and minimum orders' : 'prices per metre'} for the three merino suppliers, with sources.`, pin_model: true, model: 'sonnet', effort: 'medium', pin_reason: 'demo' }] }, 24 * 3600000));
  A('POST', '/api/ask-user', { agentId: L.marketing, question: D.QUESTION.text, options: D.QUESTION.options }, 24 * 3600000).then(() => fs.writeFileSync(path.join(work, 'release-question'), ''));
  await sleep(7000);
  // A plan that waits for you, a job that starts when it is done, and one a second desk takes because the lead is busy.
  const planned = await A('POST', '/api/tasks', D.LIVE.plan);
  await sleep(2500);
  A('POST', '/api/propose-plan', { agentId: L.eng, plan: D.PLAN.steps, estimateUsd: D.PLAN.estimateUsd, criteria: D.PLAN.criteria }, 24 * 3600000).then(() => fs.writeFileSync(path.join(work, 'release-plan'), ''));
  await sleep(500);
  if (planned && planned.id) await A('POST', '/api/tasks', { text: 'Add the back-in-stock form to the three best-selling sold-out products and tell marketing it is live.', project: 'Storefront', afterJob: planned.id });
  await A('POST', '/api/tasks', D.LIVE.notes);
  void asked;
  await sleep(3000);

  if (args.includes('--no-window') || spawnSync('python3', ['-c', "import gi; assert {'4.0', '4.1'} & set(gi.Repository.get_default().enumerate_versions('WebKit2'))"]).status !== 0) {
    console.log(`Open the demo in a browser: http://127.0.0.1:${port}/__app?t=${T}\nCtrl-C stops it.`);
    await new Promise(() => {});
  }
  window = spawn('python3', [path.join(office, 'app', 'agentos-window.py')], { cwd: office, env: { ...env, AGENTOS_TEST_PARENT: '' }, stdio: 'ignore' });
  console.log(`The demo window is open: ${D.BUSINESS}, a made-up shop. Things to try: approve the plan on the back-in-stock job, answer Iris's question, open the checkout fix and look at Changes (comment on a line, then Commit), and see Usage and Processes. Close the window (or Ctrl-C) to end the demo.`);
  await new Promise((r) => window.on('exit', r));
  await stop();
}

main().catch((e) => { console.error(e.stack || String(e)); process.exit(1); });
