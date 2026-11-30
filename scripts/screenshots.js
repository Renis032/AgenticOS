#!/usr/bin/env node
'use strict';
// Development command: regenerates the README screenshots in docs/screenshots/ from the demo office (made-up projects,
// stand-in agents, nothing spent), in the same WebKitGTK engine as the window, on a virtual screen.
// usage: node scripts/screenshots.js [--only name,name] [--out dir] [--gif]  (--gif makes docs/screenshots/demo.gif instead; needs python3-pil)      needs python3-gi with WebKit2 4.0 or 4.1; uses Xvfb when installed, else an offscreen window
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const W = 1440, H = 900;
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const OUT = path.resolve(opt('--out') || path.join(ROOT, 'docs', 'screenshots'));
const only = opt('--only') ? new Set(opt('--only').split(',')) : null;

// Each shot: a name (the file) and the page code that sets it up. They run in order in one window.
const find = (re) => `Object.values(S.tickets).find((x) => ${re}.test(x.title))`;
const SHOTS = [
  { name: 'today', wait: 14000, js: "document.getElementById('toasts').style.display = 'none'; setPref('setupHidden', '1'); setPref('theme', 'dark'); setLook('champagne'); openApp('today')" },
  { name: 'job-plan', js: `const t = ${find('/back in stock/i')}; S.job = t.id; S.jtab = 'thread'; openApp('jobs')`, wait: 1500 },
  { name: 'job-checks', js: `const t = ${find('/checkout total/i')}; S.job = t.id; S.jtab = 'thread'; S.jbodyKey = null; openApp('jobs'); setTimeout(() => { const b = document.querySelector('#jbody'); b.scrollTop = b.scrollHeight; }, 400)`, wait: 1500 },
  { name: 'processes', js: "openApp('processes')", wait: 1200 },
  { name: 'brain', js: "openApp('brain'); ACT.brainTab({ tab: 'knowledge' })", wait: 4500 },
  { name: 'projects', js: "openApp('projects'); setTimeout(() => { const e = document.querySelector('.page'); if (e) e.scrollTop = 0; }, 900)", wait: 2200 },
  { name: 'usage', js: "openApp('usage')", wait: 2800 },
  { name: 'talk-lead', wait: 1500, js: `const k = leads()[0], at = Date.now(), p = who(k); S.chatTeam = k; S.talk = { [k]: { list: [
    { id: 'a', from: 'user', t: at - 240000, text: 'Is anything of yours stuck, and can you add a job to tidy the release notes?' },
    { id: 'b', from: 'agent', t: at - 200000, text: 'Nothing is stuck: one plan is waiting for your approval and everything else has finished. Here is a draft for the release notes job to confirm.', actions: [{ id: 'x', type: 'create', status: 'pending', text: 'Tidy the release notes for the next version: group the changes by feature, remove duplicates and link each entry to its job.' }] }] } }; S.chatMode = 'talk'; S.chatKey = null; openApp('messages')` },
  { name: 'new-job', wait: 1500, js: "openApp('newjob'); setTimeout(() => { $('#njText').value = 'Customers on Safari cannot apply a discount code at checkout. Find out why and fix it.'; $('#njPriority').value = 'urgent'; }, 400)" },
  { name: 'job-timeline', wait: 2500, js: `const t = ${find('/product reviews/i')}; S.job = t.id; S.jtab = 'timeline'; S.jbodyKey = null; openApp('jobs')` },
  { name: 'job-changes', wait: 2500, js: `const t = ${find('/checkout total/i')}; S.job = t.id; S.jtab = 'changes'; S.jbodyKey = null; openApp('jobs'); setTimeout(() => ACT.commitOpen(), 900)` },
  { name: 'overnight', wait: 2500, js: "openApp('overnight')" },
  { name: 'reliability', wait: 2000, js: `const at = Date.now(); S.ops = { breaker: { state: 'closed', recentFailures: 0, why: null }, maxLeadJobs: 4, retrieval: { engine: 'hybrid', embedded: 412 }, audit: { ok: true, entries: 38, recent: [
    { actor: 'user', action: 'lead-chat.job-created', job: 74, detail: 'Tidy the release notes for the next version', t: at - 120000 },
    { actor: 'user', action: 'command.approved', job: 68, detail: 'node test/run.js', t: at - 900000 },
    { actor: 'office', action: 'plan.approved', job: 63, detail: 'auto-approved under the plan limit', t: at - 3600000 },
    { actor: 'user', action: 'edit-access.allowed', job: 73, detail: '~/fernhill/storefront/docs', t: at - 7200000 }] } }; S.opsAt = at + 600000; S.hKey = null; openApp('health'); setTimeout(() => { const c = document.querySelector('#hBody .cards'); if (c) c.style.display = 'none'; }, 700)` },
  { name: 'lead-wizard', js: "setLook('graphite'); openApp('settings'); setTimeout(() => { $('#lw_purpose').value = 'Look after my home server: the Docker containers, nightly backups and the Raspberry Pi. Keep things running, explain what changed, and never expose a service to the internet.'; $('#lw_persona').value = 'Hale'; $('#lw_room').value = 'Homelab'; ACT.lwDraft({}); setTimeout(() => { const e = document.querySelector('.lwiz'); if (e) e.scrollIntoView(); }, 2500); }, 1500)", wait: 5500 },
  { name: 'jobs-light', js: `S.lw = null; S.cfg = null; setLook('champagne'); setTheme('light'); const t = ${find('/release notes/i')}; S.job = t.id; S.jtab = 'thread'; openApp('jobs')`, wait: 1500 },
];

// The README's short film (--gif): approve the waiting plan and watch the job finish with its checks passed. Each
// frame is one step; `hold` is how long the frame stays on screen, in ms.
const dark = find('/back in stock/i');
const GIF_FRAMES = [
  { name: 'f01', hold: 1800, wait: 9000, js: "document.getElementById('toasts').style.display = 'none'; setPref('setupHidden', '1'); setPref('theme', 'dark'); setLook('champagne'); openApp('today')" },
  { name: 'f02', hold: 2600, wait: 1500, js: `const t = ${dark}; S.job = t.id; S.jtab = 'thread'; openApp('jobs')` },
  { name: 'f03', hold: 900, wait: 900, js: "ACT.plan({ d: 'approve' })" },
  ...[4, 5, 6, 7].map((n) => ({ name: `f0${n}`, hold: 900, wait: 1100, js: "const b = document.querySelector('#jbody'); if (b) b.scrollTop = b.scrollHeight" })),
  { name: 'f08', hold: 3000, wait: 3500, js: "S.jbodyKey = null; dirty(); tick(); setTimeout(() => { const b = document.querySelector('#jbody'); if (b) b.scrollTop = b.scrollHeight; }, 300)" },
  { name: 'f09', hold: 3200, wait: 2200, js: `S.jtab = 'timeline'; S.jbodyKey = null; openApp('jobs')` },
  { name: 'f10', hold: 2600, wait: 2500, js: "openApp('usage')" },
];
// Puts the frames together with Pillow (python3-pil): smaller, 256 colours a frame, each frame held for its own time.
const GIF_PY = `
import json, sys
from PIL import Image
frames = json.load(open(sys.argv[1])); out = sys.argv[2]
ims = [Image.open(f['shot']).convert('RGB') for f in frames]
w = 1000; ims = [im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).quantize(colors=256, method=Image.MEDIANCUT, dither=Image.NONE) for im in ims]
ims[0].save(out, save_all=True, append_images=ims[1:], duration=[f['hold'] for f in frames], loop=0, optimize=True)
`;

function main() {
  // With Xvfb the shots are taken on a virtual screen; without it, on a desktop, in an offscreen window.
  const xvfb = spawnSync('which', ['Xvfb']).status === 0;
  if (spawnSync('which', ['python3']).status !== 0) { console.error('python3 is needed.'); process.exit(1); }
  if (!xvfb && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) { console.error('Xvfb is needed (or a desktop session to draw offscreen in).'); process.exit(1); }
  const gif = args.includes('--gif');
  const shots = gif ? GIF_FRAMES : SHOTS.filter((s) => !only || only.has(s.name));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agentos-shots-'));
  const demo = spawn(process.execPath, [path.join(__dirname, 'demo.js'), '--no-window'], { env: { ...process.env, AGENTOS_DEMO_COST: '0.37' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let buf = '', started = false;
  const done = (code) => { try { demo.kill('SIGTERM'); } catch {} setTimeout(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); }, 1500); };
  demo.stdout.on('data', (d) => {
    buf += d;
    const m = buf.match(/(http:\/\/127\.0\.0\.1:\d+\/__app\?t=\w+)/);
    if (!m || started) return;
    started = true;
    let display = 90;
    while (fs.existsSync(`/tmp/.X11-unix/X${display}`)) display++;
    const x = xvfb ? spawn('Xvfb', [`:${display}`, '-screen', '0', `${W + 40}x${H + 40}x24`], { stdio: 'ignore' }) : { kill() {} };
    setTimeout(() => {
      const steps = path.join(tmp, 'steps.json');
      fs.writeFileSync(steps, JSON.stringify(shots));
      const r = spawnSync('python3', [path.join(__dirname, 'ui-check-driver.py'), m[1], steps, tmp, String(W), String(H)],
        { env: { ...process.env, ...(xvfb ? { DISPLAY: `:${display}` } : { AGENTOS_OFFSCREEN: '1' }) }, encoding: 'utf8', timeout: 300000 });
      x.kill();
      let bad = 0;
      fs.mkdirSync(OUT, { recursive: true });
      if (gif) {
        const frames = (r.stdout || '').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)).map((j) => ({ shot: j.shot, hold: (shots.find((x) => x.name === j.step) || {}).hold || 1000, problems: j.problems }));
        const broken = frames.filter((f) => f.problems.length);
        for (const f of broken) console.log(`✕ ${f.problems.join('; ')}`);
        const list = path.join(tmp, 'frames.json');
        fs.writeFileSync(list, JSON.stringify(frames));
        const g = frames.length === shots.length && !broken.length ? spawnSync('python3', ['-c', GIF_PY, list, path.join(OUT, 'demo.gif')], { encoding: 'utf8' }) : { status: 1, stderr: 'Not every frame was taken.' };
        if (g.status === 0) console.log(`✓ ${path.relative(ROOT, path.join(OUT, 'demo.gif'))} (${Math.round(fs.statSync(path.join(OUT, 'demo.gif')).size / 1024)} kB)`);
        else console.error((g.stderr || '').trim().slice(-600) || 'Could not make the GIF (python3-pil is needed).');
        return done(g.status === 0 ? 0 : 1);
      }
      for (const l of (r.stdout || '').split('\n').filter((s) => s.startsWith('{'))) {
        const j = JSON.parse(l);
        if (j.problems.length) { bad++; console.log(`✕ ${j.step}: ${j.problems.join('; ')}`); continue; }
        fs.copyFileSync(j.shot, path.join(OUT, `${j.step}.png`));
        console.log(`✓ ${path.relative(ROOT, path.join(OUT, j.step + '.png'))}`);
      }
      if (!r.stdout) console.error((r.stderr || '').slice(-1500));
      done(bad || !r.stdout ? 1 : 0);
    }, 800);
  });
  demo.on('exit', () => { if (!started) { console.error('The demo office did not start.'); process.exit(1); } });
}

main();
