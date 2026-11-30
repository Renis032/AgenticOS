// @ts-check
'use strict';
// Committing a job's changes, on the user's click. Agents never commit and the office never does it by itself: this
// only prepares the commit (which of the job's files differ from git, and a drafted message) and makes it when the
// user confirms, with the message and the files they chose. Only those files are committed (`git commit --only`), so
// other work in the project stays out of it. Nothing is ever pushed.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const SUBJECT_MAX = 72;
const plain = (s) => String(s || '').replace(/```[\s\S]*?```/g, ' ').replace(/[`*#>_]/g, '').replace(/\s+/g, ' ').trim();

// A commit message drafted from the job itself, without a model: the title as the subject, the first lines of the
// answer as the body, and the job number. The user edits it before anything is committed.
/** @param {Pick<import('./types').Job, 'n' | 'title' | 'text' | 'answer'>} t */
function draftMessage(t) {
  let subject = plain(t.title || t.text || `Job #${t.n}`).replace(/[.!\s]+$/, '');
  if (subject.length > SUBJECT_MAX) subject = subject.slice(0, SUBJECT_MAX - 1).replace(/\s+\S*$/, '') + '…';
  subject = subject.charAt(0).toUpperCase() + subject.slice(1);
  const lines = String(t.answer || '').replace(/```[\s\S]*?(```|$)/g, '').split('\n').map((l) => l.trim()).filter((l) => l && !/^```/.test(l)).slice(0, 6)
    .map((l) => { const bullet = /^[-*]\s+/.test(l); const text = plain(l.replace(/^[-*]\s+/, '')); return text ? (bullet ? `- ${text}` : text) : ''; }).filter(Boolean);
  const body = lines.join('\n').slice(0, 600);
  return [subject, body, `Job #${t.n} in Agentic OS.`].filter(Boolean).join('\n\n');
}

// `git status --porcelain=v1 -z` → [{ path, status }] with a word for each state.
/**
 * @param {string} out
 * @returns {{ path: string, status: string }[]}
 */
function parseStatus(out) {
  const rows = [];
  const parts = String(out || '').split('\0');
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i];
    if (e.length < 4) continue;
    const xy = e.slice(0, 2), p = e.slice(3);
    if (xy[0] === 'R' || xy[0] === 'C') i++;  // the old name of a rename follows as its own entry
    rows.push({ path: p, status: xy === '??' ? 'new' : xy.includes('D') ? 'deleted' : xy.includes('U') ? 'conflict' : xy[0] === 'R' ? 'renamed' : xy.includes('A') ? 'new' : 'changed' });
  }
  return rows;
}

function install(ctx) {
  const { now, thread, tickets, touchTicket } = ctx;
  const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  const top = (dir) => { const r = git(dir, ['rev-parse', '--show-toplevel']); return r.status === 0 ? r.stdout.trim() : null; };
  const existingDir = (file) => { let d = path.dirname(file); while (d !== path.dirname(d) && !fs.existsSync(d)) d = path.dirname(d); return d; };

  // Where the job's changes live now, and which of them git sees as different.
  function preview(t) {
    const W = t.workspace;
    if (W && W.status === 'active') return { can: false, why: 'This job worked in a separate copy of the project. Apply its changes to the project first, then commit.' };
    if (W && W.status === 'conflicts') return { can: false, why: 'The applied changes have conflicts. Resolve them in the project first.' };
    if (W && W.status === 'discarded') return { can: false, why: 'The job\'s changes were discarded.' };
    if (['open', 'paused'].includes(t.status)) return { can: false, why: 'The job is still running. Commit when it has finished.' };
    let repo = null, wanted = [];
    if (W && W.status === 'applied') {
      repo = top(W.repo);
      wanted = (W.files || []).map((l) => String(l).split('\t').pop());
    } else {
      const files = (t.changes || []).filter((c) => !c.revertedAt).map((c) => c.path);
      if (!files.length) return { can: false, why: 'No files changed on this job.' };
      const tops = new Map();
      for (const f of files) { const r = top(existingDir(f)); if (r) tops.set(r, [...(tops.get(r) || []), f]); }
      if (!tops.size) return { can: false, why: 'The changed files are not in a git repository.' };
      // A job that touched more than one repository: the one with most of its files (the others are named in the note).
      [repo, wanted] = [...tops.entries()].sort((a, b) => b[1].length - a[1].length)[0];
      wanted = wanted.map((f) => path.relative(fs.realpathSync(repo), fs.existsSync(f) ? fs.realpathSync(f) : path.join(fs.realpathSync(existingDir(f)), path.relative(existingDir(f), f))));
    }
    if (!repo) return { can: false, why: 'The project is not a git repository.' };
    const st = git(repo, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
    if (st.status !== 0) return { can: false, why: `git status failed: ${(st.stderr || '').trim().slice(0, 200)}` };
    const dirty = parseStatus(st.stdout);
    const mine = new Set(wanted);
    const files = dirty.filter((d) => mine.has(d.path));
    const others = dirty.length - files.length;
    const branch = (git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']).stdout || '').trim() || '(no branch)';
    if (files.some((f) => f.status === 'conflict')) return { can: false, why: 'Some of these files have merge conflicts. Resolve them first.', repo, branch };
    if (!files.length) return { can: false, why: t.commit ? `Already committed as ${t.commit.sha.slice(0, 8)}.` : 'Git sees no difference in the files this job changed (already committed, or undone).', repo, branch, committed: t.commit || null };
    return { can: true, repo, branch, files, others, message: draftMessage(t), committed: t.commit || null };
  }

  function commit(t, b) {
    const pv = preview(t);
    if (!pv.can) return { error: pv.why };
    const message = String(b.message || '').trim();
    if (!message) return { error: 'Write a commit message.' };
    const allowed = new Set(pv.files.map((f) => f.path));
    const paths = (Array.isArray(b.paths) && b.paths.length ? b.paths : [...allowed]).filter((p) => allowed.has(p));
    if (!paths.length) return { error: 'Pick at least one file to commit.' };
    // New files have to be added before git will commit them by path; the rest is committed as it is on disk.
    const add = git(pv.repo, ['add', '--', ...paths]);
    if (add.status !== 0) return { error: `git add failed: ${(add.stderr || '').trim().slice(0, 300)}` };
    const c = git(pv.repo, ['commit', '--only', '-m', message, '--', ...paths]);
    if (c.status !== 0) return { error: `git commit failed: ${((c.stderr || '') + (c.stdout || '')).trim().slice(0, 400)}` };
    const sha = (git(pv.repo, ['rev-parse', 'HEAD']).stdout || '').trim();
    t.commit = { sha, at: now(), branch: pv.branch, files: paths.length, subject: message.split('\n')[0].slice(0, 120) };
    thread(t, { from: 'system', kind: 'system', text: `You committed ${paths.length} file${paths.length === 1 ? '' : 's'} on ${pv.branch} as ${sha.slice(0, 8)}: "${t.commit.subject}". Nothing was pushed.` });
    if (ctx.audit) ctx.audit.record('user', 'changes.committed', { job: t.n, detail: `${sha.slice(0, 8)} on ${pv.branch}: ${paths.length} file${paths.length === 1 ? '' : 's'}` });
    touchTicket(t);
    return { ok: true, sha, branch: pv.branch, files: paths.length };
  }

  async function route(req, res, url, p, body, json) {
    const m = p.match(/^\/api\/tickets\/(\w+)\/commit$/);
    if (!m || !['GET', 'POST'].includes(req.method)) return false;
    const t = tickets.get(m[1]);
    if (!t) { json(res, 404, { error: 'not found' }); return true; }
    if (req.method === 'GET') { json(res, 200, preview(t)); return true; }
    const r = commit(t, await body(req));
    json(res, r.error ? 400 : 200, r);
    return true;
  }
  return { commit, preview, route };
}

module.exports = { draftMessage, install, parseStatus };
