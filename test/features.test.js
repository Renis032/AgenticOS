// @ts-check
'use strict';
// Unit tests for the parts that touch git, the network or files someone else wrote: committing a job's changes, team
// files, and the read-only phone page. Each runs against a temporary folder or a server on a spare port.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'agentos-test-'));
const git = (cwd, ...args) => spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });

test('commit: the message is drafted from the job', () => {
  const { draftMessage, parseStatus } = require('../lib/commit');
  const m = draftMessage({ n: 12, title: 'add a dark mode to Recipe Box that follows the system theme, with a toggle in Settings and more words.', answer: '**Dark mode is in.**\n\n- Files: `src/theme.css`\n- Checked: both themes\n```\ncode\n```' });
  const [subject, body, foot] = m.split('\n\n');
  assert.ok(subject.length <= 72 && /^Add a dark mode/.test(subject) && subject.endsWith('…'));
  assert.equal(body, 'Dark mode is in.\n- Files: src/theme.css\n- Checked: both themes');
  assert.equal(foot, 'Job #12 in Agentic OS.');
  assert.deepEqual(parseStatus(' M src/a.js\0?? new file.txt\0R  b.js\0a.js\0 D gone.js\0'), [
    { path: 'src/a.js', status: 'changed' }, { path: 'new file.txt', status: 'new' }, { path: 'b.js', status: 'renamed' }, { path: 'gone.js', status: 'deleted' }]);
});

test('commit: only the job\'s files are committed, on the user\'s say, and never pushed', (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('git is not installed');
  const repo = tmp();
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n');
  fs.writeFileSync(path.join(repo, 'other.txt'), 'mine\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'start');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'two\n');          // the job's edit
  fs.writeFileSync(path.join(repo, 'new.txt'), 'new\n');        // the job's new file
  fs.writeFileSync(path.join(repo, 'other.txt'), 'my own work\n'); // the user's own change, not the job's
  const notes = [], audits = [];
  const job = { id: 'j1', n: 5, title: 'Change a and add new', status: 'done', answer: 'Done.', changes: [{ path: path.join(repo, 'a.txt') }, { path: path.join(repo, 'new.txt') }, { path: path.join(repo, 'undone.txt'), revertedAt: 1 }] };
  const env = { ...process.env };
  Object.assign(process.env, { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' });
  t.after(() => { process.env = env; fs.rmSync(repo, { recursive: true, force: true }); });
  const C = require('../lib/commit').install({ audit: { record: (...a) => audits.push(a) }, now: () => 42, thread: (tk, e) => notes.push(e.text), tickets: new Map([['j1', job]]), touchTicket: () => {} });
  const pv = C.preview(job);
  assert.equal(pv.can, true);
  assert.deepEqual(pv.files.map((f) => `${f.status} ${f.path}`).sort(), ['changed a.txt', 'new new.txt']);
  assert.equal(pv.others, 1, 'the user\'s own change is counted, not offered');
  assert.equal(pv.branch, 'main');
  assert.match(C.commit(job, { message: '  ' }).error, /message/);
  assert.match(C.commit(job, { message: 'x', paths: ['other.txt'] }).error, /at least one file/, 'a file the job did not change cannot be committed through it');
  const r = C.commit(job, { message: 'Change a and add new\n\nJob #5', paths: ['a.txt', 'new.txt'] });
  assert.equal(r.ok, true);
  assert.equal(git(repo, 'log', '-1', '--format=%s').stdout.trim(), 'Change a and add new');
  assert.deepEqual(git(repo, 'show', '--name-only', '--format=', 'HEAD').stdout.trim().split('\n').sort(), ['a.txt', 'new.txt']);
  assert.match(git(repo, 'status', '--porcelain').stdout, /^ M other\.txt$/m, 'the user\'s own change is still uncommitted');
  assert.equal(job.commit.sha, r.sha);
  assert.match(notes[0], /Nothing was pushed/);
  assert.equal(audits[0][1], 'changes.committed');
  assert.equal(C.preview(job).can, false, 'nothing is left to commit');
  assert.equal(C.preview({ ...job, status: 'open' }).can, false, 'a running job cannot be committed');
  assert.match(C.preview({ ...job, workspace: { status: 'active' } }).why, /Apply its changes/);
});

test('team files: an imported team is checked field by field', () => {
  const { cleanTemplate } = require('../lib/team-templates');
  assert.match(cleanTemplate({ team: {} }).error, /not an Agentic OS team file/);
  assert.match(cleanTemplate({ agenticOsTeam: 99, team: {} }).error, /newer version/);
  assert.match(cleanTemplate({ agenticOsTeam: 1, team: { persona: 'X' } }).error, /lead name and instructions/);
  const t = cleanTemplate({ agenticOsTeam: 1, team: { persona: 'Mara<script>', room: 'Product', prompt: 'You lead the product team.', model: 'gpt-9', effort: 'ludicrous', access: 'root', cwd: '/etc', tools: 'everything', id: 'indie-saas',
    keywords: ['api', 7, 'x'.repeat(90)], roles: [{ name: 'QA', description: 'Tests', access: 'web' }, { name: '', access: 'edit' }, { name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }] } });
  assert.equal(t.persona, 'Marascript');
  assert.equal(t.model, 'sonnet');
  assert.equal(t.effort, 'high');
  assert.equal(t.access, 'readonly', 'an unknown access level falls back to the safest');
  assert.ok(!('cwd' in t) && !('tools' in t) && !('id' in t), 'fields the office does not know are dropped');
  assert.deepEqual(t.keywords, ['api', 'x'.repeat(40)]);
  assert.deepEqual(t.roles.map((r) => `${r.name}:${r.access}`), ['QA:web', 'A:readonly', 'B:readonly']);
});

test('team files: export leaves out paths and refuses credentials; import becomes a template to review', () => {
  const DATA = tmp();
  const roster = { root: 'god', residents: ['god', 'lead'], roles: {
    god: { name: 'Dispatcher' },
    lead: { name: 'Homelab lead', persona: 'Otto', room: 'Homelab', description: 'Looks after the home server. And more.', keywords: ['docker'], tools: 'personal', model: 'opus', effort: 'high', cwd: '/home/someone/homelab', prompt: 'You look after the home server.', children: ['self', 'ops'] },
    ops: { name: 'Ops engineer', description: 'Runs the containers.', tools: 'edit' } } };
  const T = require('../lib/team-templates').install({ DATA, agents: new Map(), findSecret: require('../lib/secrets').findSecret, fs, path, readJson: () => roster });
  const file = T.exportLead('lead');
  assert.equal(file.agenticOsTeam, 1);
  assert.equal(file.team.persona, 'Otto');
  assert.deepEqual(file.team.roles, [{ name: 'Ops engineer', description: 'Runs the containers.', access: 'edit' }]);
  assert.ok(!JSON.stringify(file).includes('/home/someone'), 'no path leaves the office');
  assert.ok(T.exportLead('god').error && T.exportLead('nobody').error);
  roster.roles.lead.prompt = 'Use the token ghp_abcdefghijklmnopqrstuvwxyz0123456789 for GitHub.';
  assert.match(T.exportLead('lead').error, /password or key/);
  const r = T.importTeam(JSON.parse(JSON.stringify(file)));
  assert.equal(r.ok, true);
  const mine = T.list().find((x) => x.id === r.id);
  assert.ok(mine.own && mine.persona === 'Otto');
  assert.equal(T.draftOf(r.id, '~/x').prompt, 'You look after the home server.');
  assert.ok(T.importTeam({ nope: true }).error);
  fs.rmSync(DATA, { recursive: true, force: true });
});

test('phone: the summary holds titles and states, never conversations', () => {
  const { makeCode, summarize } = require('../lib/phone');
  assert.match(makeCode(), /^[A-HJKMNP-Z2-9]{8}$/);
  const now = 10 * 86400000;
  const s = summarize({ now, root: 'god', limits: { hold: null, windows: { five_hour: { utilization: 0.4, resetsAt: now + 1000 }, seven_day_opus: { utilization: 0.9 } } },
    agents: [{ id: 'god', resident: true, current: { ticketId: 'a' }, persona: 'God' }, { id: 'lead', resident: true, persona: 'Renko', current: { ticketId: 'a' }, progress: 'Reading files' }],
    tickets: [
      { id: 'a', n: 1, title: 'Add **dark** mode', status: 'open', plan: { from: 'lead', status: 'pending', estimateUsd: 1.8 }, thread: [{ kind: 'user', t: now, text: 'SECRET THREAD TEXT' }], text: 'SECRET REQUEST TEXT', costUsd: 0.2, createdAt: now - 1000 },
      { id: 'b', n: 2, title: 'Release notes', status: 'done', closedAt: now - 5000, costUsd: 0.37, direct: 'lead', answer: '**Release notes**\n\nlong body', createdAt: now - 9000 },
      { id: 'c', n: 3, title: 'Old one', status: 'done', closedAt: now - 3 * 86400000, costUsd: 5, createdAt: now - 4 * 86400000 },
      { id: 'd', n: 4, title: 'Archived', status: 'open', waiting: true, archived: true, createdAt: now }],
    redact: (x) => x.replace('dark', '[redacted]') });
  assert.deepEqual(s.needs, [{ n: 1, title: 'Add [redacted] mode', why: 'a plan · $1.80' }]);
  assert.deepEqual(s.working, [{ who: 'Renko', job: 1, doing: 'Reading files' }]);
  assert.deepEqual(s.finished.map((f) => f.n), [2]);
  assert.equal(s.finished[0].by, 'Renko');
  assert.deepEqual(s.windows.map((w) => w.key), ['five_hour']);
  assert.ok(!JSON.stringify(s).includes('SECRET'), 'no request or thread text');
});

const ask = (port, method, p, body, cookie) => new Promise((resolve) => {
  const req = http.request({ host: '127.0.0.1', port, path: p, method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) } }, (res) => {
    let s = '';
    res.on('data', (c) => { s += c; });
    res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { /* a page */ } resolve({ code: res.statusCode, body: j, text: s, cookie: (res.headers['set-cookie'] || [''])[0].split(';')[0] }); });
  });
  req.on('error', (e) => resolve({ code: 0, text: e.message }));
  if (body) req.write(JSON.stringify(body));
  req.end();
});
const freePort = () => new Promise((resolve) => { const s = require('net').createServer(); s.listen(0, '127.0.0.1', () => { const p = /** @type {import('net').AddressInfo} */ (s.address()).port; s.close(() => resolve(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('phone: off by default; pairing takes a one-time code; a paired phone can only read', async (t) => {
  const DATA = tmp();
  const port = await freePort();
  const audits = [];
  const P = require('../lib/phone').install({ DATA, PORT: port - 3, agents: new Map(), audit: { record: (...a) => audits.push(a[1]) }, fs, limitsView: () => ({ windows: {} }), now: () => Date.now(), path,
    readJson: () => ({ root: 'god' }), redact: (x) => x, tickets: new Map([['a', { id: 'a', n: 1, title: 'A job', status: 'open', waiting: true, createdAt: Date.now() }]]) });
  t.after(() => { P.stop(); fs.rmSync(DATA, { recursive: true, force: true }); });
  /** The office's own (token-walled) API for the phone settings, called directly. @returns {Promise<any>} */
  const call = (method, p, body) => new Promise((resolve) => { P.route({ method }, {}, null, p, async () => body || {}, (res, code, obj) => resolve({ code, ...obj })); });
  assert.equal(P.view().enabled, false);
  assert.equal((await ask(port, 'GET', '/')).code, 0, 'nothing listens until it is turned on');
  assert.match((await call('POST', '/api/phone/code')).error, /Turn phone access on/);
  assert.equal((await call('POST', '/api/phone', { enabled: true })).enabled, true);
  await sleep(150);
  assert.equal((await ask(port, 'GET', '/')).code, 200);
  assert.equal((await ask(port, 'GET', '/api/summary')).code, 401, 'an unpaired phone sees nothing');
  assert.equal((await ask(port, 'POST', '/pair', { code: 'AAAAAAAA' })).code, 403, 'no code has been made yet');
  const code = (await call('POST', '/api/phone/code')).code.code;
  assert.equal((await ask(port, 'POST', '/pair', { code: 'WRONGONE' })).code, 403);
  const paired = await ask(port, 'POST', '/pair', { code, name: 'Pixel <b>' });
  assert.equal(paired.code, 200);
  assert.match(paired.cookie, /^aosphone=[0-9a-f]{64}$/);
  assert.equal((await ask(port, 'POST', '/pair', { code })).code, 403, 'a code works once');
  const sum = await ask(port, 'GET', '/api/summary', null, paired.cookie);
  assert.equal(sum.code, 200);
  assert.deepEqual(sum.body.needs, [{ n: 1, title: 'A job', why: 'a question' }]);
  assert.equal((await ask(port, 'GET', '/api/summary', null, 'aosphone=' + 'a'.repeat(64))).code, 401, 'a made-up cookie is refused');
  for (const [m, p] of [['POST', '/api/tasks'], ['GET', '/api/state'], ['POST', '/api/summary'], ['DELETE', '/api/phone']]) assert.equal((await ask(port, m, p, {}, paired.cookie)).code, 404, `${m} ${p} does not exist on the phone server`);
  const saved = JSON.parse(fs.readFileSync(path.join(DATA, 'phone.json'), 'utf8'));
  assert.equal(saved.devices[0].name, 'Pixel b');
  assert.ok(!JSON.stringify(saved).includes(paired.cookie.slice(9)), 'only the hash of a phone\'s token is kept');
  // Six wrong codes cancel the code in play.
  const second = (await call('POST', '/api/phone/code')).code.code;
  for (let i = 0; i < 6; i++) await ask(port, 'POST', '/pair', { code: 'NOPENOPE' });
  assert.equal((await ask(port, 'POST', '/pair', { code: second })).code, 403, 'the code was cancelled after too many wrong tries');
  assert.equal((await call('DELETE', `/api/phone/devices/${saved.devices[0].id}`)).devices.length, 0);
  assert.equal((await ask(port, 'GET', '/api/summary', null, paired.cookie)).code, 401, 'a removed phone is locked out');
  await call('POST', '/api/phone', { enabled: false });
  await sleep(150);
  assert.equal((await ask(port, 'GET', '/')).code, 0, 'turning it off stops the listener');
  assert.deepEqual(audits.filter((a) => /enabled|paired|removed|disabled|cancelled/.test(a)), ['phone.enabled', 'phone.paired', 'phone.pairing-cancelled', 'phone.removed', 'phone.disabled']);
});
