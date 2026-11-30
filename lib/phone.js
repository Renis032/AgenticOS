// @ts-check
'use strict';
// A read-only view of the office for your phone. Off until you turn it on in Preferences → Connectors.
//
// The office itself keeps listening only on 127.0.0.1 behind the app token. When this is on, a second, separate server
// listens on the local network and serves exactly three things: one page, a summary for it, and pairing. It cannot start,
// change or stop anything, has no route into the office's API, and never shows a conversation or a file: only what
// waits for you, who is working, what finished and how much of your limits is used.
//
// Pairing: the window shows a one-time code (3 minutes, single use). A phone that sends it gets a long random token in
// a cookie; only its hash is kept (data/phone.json). Wrong codes are counted, and a handful of them cancels the code.
// Each paired phone is listed and can be removed. Known limit: this is plain HTTP, so anyone who can read your network's
// traffic can read the summary and copy a phone's cookie. Use it on a network you trust, or over a VPN such as Tailscale.
const crypto = require('crypto');
const http = require('http');
const os = require('os');

const CODE_TTL = 3 * 60000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  // no 0/O, 1/I/L
const CODE_LEN = 8;
const MAX_WRONG = 6;       // wrong codes before the current code is cancelled
const MAX_DEVICES = 8;
const MAX_BODY = 2048;
const DAY = 86400000;

const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const makeCode = () => Array.from(crypto.randomBytes(CODE_LEN), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const firstLine = (s, n) => String(s || '').replace(/```[\s\S]*?```/g, ' ').replace(/[`*#>_]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

/**
 * What a phone may see, from the office's state. Pure, so it can be tested without an office.
 * @param {{ tickets: import('./types').Job[], agents: import('./types').Agent[], limits: any, root: string, now: number, redact?: (s: string) => string }} state
 */
function summarize({ tickets, agents, limits, root, now, redact = (s) => s }) {
  const txt = (s, n) => redact(firstLine(s, n));
  const persona = (id) => { const a = agents.find((x) => x.id === id); return a ? a.persona : ''; };
  const why = (t) => (t.status === 'interrupted' ? 'interrupted' : t.waiting ? 'a question' : t.plan && t.plan.status === 'pending' ? `a plan · $${(t.plan.estimateUsd || 0).toFixed(2)}` : (t.commands || []).some((c) => c.status === 'pending') ? 'a command to approve' : (t.access || []).some((r) => r.status === 'pending') ? 'edit access' : t.overBudget && t.status === 'open' ? 'budget reached' : null);
  const live = tickets.filter((t) => !t.archived);
  const needs = live.map((t) => ({ t, w: why(t) })).filter((x) => x.w && ['open', 'paused', 'interrupted'].includes(x.t.status)).map(({ t, w }) => ({ n: t.n, title: txt(t.title, 90), why: w }));
  const working = agents.filter((a) => a.id !== root && (['running', 'delegating'].includes(a.status) || (a.resident && a.current))).map((a) => {
    const t = tickets.find((x) => x.id === (a.resident ? a.current && a.current.ticketId : a.ticketId));
    return { who: a.persona, job: t ? t.n : null, doing: txt(a.progress || (t && t.title) || '', 90) };
  });
  const finished = live.filter((t) => t.closedAt && t.closedAt > now - DAY).sort((a, b) => b.closedAt - a.closedAt).slice(0, 12)
    .map((t) => ({ n: t.n, title: txt(t.title, 90), status: t.status, costUsd: Math.round((t.costUsd || 0) * 100) / 100, at: t.closedAt, by: persona(t.direct || (t.assignees || []).find((k) => k !== root)), first: txt(t.answer, 140) }));
  const windows = Object.entries((limits && limits.windows) || {}).filter(([k]) => ['five_hour', 'seven_day'].includes(k))
    .map(([k, w]) => ({ key: k, used: w.resetsAt && w.resetsAt < now ? 0 : w.utilization || 0, resetsAt: w.resetsAt || null }));
  return { at: now, needs, working, finished, windows, spentToday: Math.round(live.filter((t) => (t.closedAt || t.updatedAt || t.createdAt) > now - DAY).reduce((s, t) => s + (t.costUsd || 0), 0) * 100) / 100, hold: !!(limits && limits.hold) };
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Agentic OS</title>
<style>
:root{color-scheme:light dark;--bg:#0e1319;--panel:#151c24;--line:#26313e;--text:#e4eaf1;--muted:#8b97a6;--accent:#e8a33d;--ok:#55c08a;--bad:#ec6a64;--run:#4fa3e0}
@media(prefers-color-scheme:light){:root{--bg:#eef1f5;--panel:#fff;--line:#dfe4ea;--text:#18212c;--muted:#5d6978;--accent:#b86e1c;--ok:#2c9a62;--bad:#d24545;--run:#2f7dc6}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;padding:14px 14px 40px;max-width:640px;margin:0 auto}
h1{font-size:19px;margin:4px 0 2px}h2{font-size:12px;text-transform:uppercase;letter-spacing:.7px;color:var(--muted);margin:0 0 8px}
.sub{color:var(--muted);font-size:13px;margin-bottom:14px}.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.row{display:flex;gap:10px;align-items:baseline;padding:8px 0;border-top:1px solid var(--line)}.row:first-of-type{border-top:0;padding-top:0}
.n{color:var(--muted);font:12px ui-monospace,monospace;flex:none}.t{flex:1;min-width:0;overflow-wrap:anywhere}.m{color:var(--muted);font-size:12.5px}
.pill{font-size:11.5px;border-radius:999px;padding:1px 8px;border:1px solid var(--line);white-space:nowrap}.ask{color:var(--accent);border-color:var(--accent)}.done{color:var(--ok)}.failed,.interrupted,.stopped{color:var(--bad)}
.bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden;margin:4px 0 2px}.bar i{display:block;height:100%;background:var(--ok)}.bar i.hi{background:var(--bad)}
.empty{color:var(--muted)}input,button{font:inherit;padding:12px 14px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);width:100%}
input{letter-spacing:4px;text-transform:uppercase;text-align:center;font-family:ui-monospace,monospace;margin-bottom:10px}button{background:var(--accent);color:#1a1206;border:0;font-weight:600}.err{color:var(--bad);min-height:20px;margin-top:8px}
</style></head><body><div id="app"></div><script>
const $=(q)=>document.querySelector(q),esc=(s)=>String(s??'').replace(/[&<>"]/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ago=(t)=>{const s=(Date.now()-t)/1000;return s<60?'just now':s<3600?Math.floor(s/60)+'m ago':s<86400?Math.floor(s/3600)+'h ago':new Date(t).toLocaleDateString()};
const money=(x)=>'$'+(x||0).toFixed(2);
function pairView(msg){$('#app').innerHTML='<h1>Agentic OS</h1><div class="sub">Read-only view. Enter the pairing code shown in Preferences → Connectors → Phone on your computer.</div><div class="card"><input id="code" maxlength="8" autocomplete="one-time-code" autocapitalize="characters" aria-label="Pairing code" placeholder="CODE"><button id="go">Pair this phone</button><div class="err" role="alert">'+esc(msg||'')+'</div></div>';
  $('#go').onclick=async()=>{const r=await fetch('/pair',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:$('#code').value.trim().toUpperCase(),name:navigator.platform||'phone'})});if(r.ok)load();else pairView((await r.json().catch(()=>({}))).error||'That code did not work.')}}
function view(d){const sec=(title,rows,empty)=>'<div class="card"><h2>'+title+'</h2>'+(rows.length?rows.join(''):'<div class="empty">'+empty+'</div>')+'</div>';
  $('#app').innerHTML='<h1>Agentic OS</h1><div class="sub">Read-only · updated '+new Date(d.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+(d.hold?' · <b style="color:var(--bad)">new work is paused at your limit</b>':'')+'</div>'
  +sec('Needs you · '+d.needs.length,d.needs.map((x)=>'<div class="row"><span class="n">#'+x.n+'</span><span class="t">'+esc(x.title)+'</span><span class="pill ask">'+esc(x.why)+'</span></div>'),'Nothing is waiting for you.')
  +sec('Working now',d.working.map((x)=>'<div class="row"><span class="t"><b>'+esc(x.who)+'</b>'+(x.job?' <span class="n">#'+x.job+'</span>':'')+'<div class="m">'+esc(x.doing)+'</div></span></div>'),'Nobody is working.')
  +sec('Finished in the last 24 hours',d.finished.map((x)=>'<div class="row"><span class="n">#'+x.n+'</span><span class="t">'+esc(x.title)+'<div class="m">'+esc(x.by)+' · '+money(x.costUsd)+' · '+ago(x.at)+(x.first?' · '+esc(x.first):'')+'</div></span><span class="pill '+esc(x.status)+'">'+esc(x.status)+'</span></div>'),'Nothing finished yet.')
  +'<div class="card"><h2>Usage</h2>'+(d.windows.length?d.windows.map((w)=>'<div class="m">'+(w.key==='five_hour'?'5-hour window':'Weekly')+' · <b>'+Math.round(w.used*100)+'%</b></div><div class="bar"><i class="'+(w.used>=.85?'hi':'')+'" style="width:'+Math.min(100,w.used*100)+'%"></i></div>').join(''):'')+'<div class="m">Jobs in the last 24 hours: <b>'+money(d.spentToday)+'</b> at API prices</div></div>'
  +'<div class="sub">To approve, answer or start anything, use the window on your computer or the Telegram bot.</div>'}
async function load(){try{const r=await fetch('/api/summary',{cache:'no-store'});if(r.status===401)return pairView();if(r.ok)view(await r.json())}catch(e){}}
load();setInterval(()=>{if(!$('#code'))load()},20000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('#code'))load()});
</script></body></html>`;

function install(ctx) {
  const { DATA, PORT, agents, fs, limitsView, now, path, readJson, redact, tickets } = ctx;
  const FILE = path.join(DATA, 'phone.json');
  const load = () => { try { const c = JSON.parse(fs.readFileSync(FILE, 'utf8')); return { enabled: !!c.enabled, port: Number(c.port) || PORT + 3, devices: Array.isArray(c.devices) ? c.devices : [] }; } catch { return { enabled: false, port: PORT + 3, devices: [] }; } };
  let cfg = load();
  const save = () => { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 }); };
  let server = null, listenError = null, code = null, wrong = 0;
  const audit = (action, detail) => { if (ctx.audit) ctx.audit.record('user', action, { detail }); };
  const changed = () => { if (ctx.broadcast) ctx.broadcast({ type: 'connectors' }); };

  const addresses = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  const deviceOf = (req) => {
    const c = (req.headers.cookie || '').split(/;\s*/).find((x) => x.startsWith('aosphone='));
    if (!c) return null;
    const h = hashToken(c.slice(9));
    return cfg.devices.find((d) => sameText(d.hash, h)) || null;
  };
  const send = (res, status, type, body, extra) => {
    res.writeHead(status, { 'content-type': type, connection: 'close', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'", ...(extra || {}) });
    res.end(body);
  };
  const json = (res, status, obj, extra) => send(res, status, 'application/json', JSON.stringify(obj), extra);

  function handle(req, res) {
    const url = new URL(req.url, 'http://phone');
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, 'text/html; charset=utf-8', PAGE);
    if (req.method === 'GET' && url.pathname === '/api/summary') {
      const d = deviceOf(req);
      if (!d) return json(res, 401, { error: 'Pair this phone first.' });
      if (now() - (d.lastSeen || 0) > 60000) { d.lastSeen = now(); save(); }
      const roster = readJson('roster.json');
      return json(res, 200, summarize({ tickets: [...tickets.values()], agents: [...agents.values()], limits: limitsView(), root: roster.root, now: now(), redact }));
    }
    if (req.method === 'POST' && url.pathname === '/pair') {
      let raw = '';
      req.on('data', (c) => { raw += c; if (raw.length > MAX_BODY) req.destroy(); });
      req.on('end', () => {
        let b = {};
        try { b = JSON.parse(raw); } catch { /* treated as a wrong code */ }
        if (!code || code.expiresAt < now()) { code = null; return json(res, 403, { error: 'There is no pairing code right now. Make a new one on your computer.' }); }
        if (!sameText(String(b.code || ''), code.code)) {
          if (++wrong >= MAX_WRONG) { code = null; audit('phone.pairing-cancelled', `${MAX_WRONG} wrong codes`); changed(); }
          return json(res, 403, { error: code ? 'That code is not right.' : 'Too many wrong codes. Make a new one on your computer.' });
        }
        code = null; wrong = 0;
        const token = crypto.randomBytes(32).toString('hex');
        const name = String(b.name || 'phone').replace(/[^\w .()-]/g, '').slice(0, 40) || 'phone';
        cfg.devices.push({ id: crypto.randomBytes(4).toString('hex'), name, hash: hashToken(token), createdAt: now(), lastSeen: now(), from: String(req.socket.remoteAddress || '').replace(/^::ffff:/, '') });
        cfg.devices = cfg.devices.slice(-MAX_DEVICES);
        save();
        audit('phone.paired', `${name} from ${cfg.devices[cfg.devices.length - 1].from}`);
        changed();
        return json(res, 200, { ok: true }, { 'set-cookie': `aosphone=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${180 * 86400}` });
      });
      return undefined;
    }
    req.resume();  // drop whatever was sent along, so the answer arrives instead of a reset connection
    return send(res, 404, 'text/plain; charset=utf-8', 'Not found.');
  }

  function start() {
    if (server || !cfg.enabled) return;
    listenError = null;
    const s = http.createServer((req, res) => { try { handle(req, res); } catch { try { send(res, 500, 'text/plain; charset=utf-8', 'Error.'); } catch { /* closed */ } } });
    s.on('error', (/** @type {NodeJS.ErrnoException} */ e) => { listenError = e.code === 'EADDRINUSE' ? `Port ${cfg.port} is in use.` : e.message; server = null; changed(); });
    s.listen(cfg.port, '0.0.0.0');
    s.unref();
    server = s;
  }
  function stop() { if (server) { try { server.close(); server.closeAllConnections && server.closeAllConnections(); } catch { /* already closed */ } server = null; } code = null; }

  const view = () => ({ enabled: cfg.enabled, port: cfg.port, error: listenError, urls: cfg.enabled ? addresses().map((a) => `http://${a}:${cfg.port}/`) : [],
    code: code && code.expiresAt > now() ? code : null, devices: cfg.devices.map((d) => ({ id: d.id, name: d.name, createdAt: d.createdAt, lastSeen: d.lastSeen, from: d.from })) });

  function set(b) {
    if (b.port != null) { const p = Number(b.port); if (!Number.isInteger(p) || p < 1024 || p > 65535 || p === PORT) return { error: 'Pick a port between 1024 and 65535 that the office does not use.' }; if (p !== cfg.port) { cfg.port = p; stop(); } }
    if (b.enabled != null && !!b.enabled !== cfg.enabled) { cfg.enabled = !!b.enabled; audit(cfg.enabled ? 'phone.enabled' : 'phone.disabled', `port ${cfg.port}`); if (!cfg.enabled) stop(); }
    save();
    start();
    return view();
  }
  function newCode() {
    if (!cfg.enabled) return { error: 'Turn phone access on first.' };
    code = { code: makeCode(), expiresAt: now() + CODE_TTL };
    wrong = 0;
    return view();
  }
  function removeDevice(id) {
    const d = cfg.devices.find((x) => x.id === id);
    if (!d) return { error: 'No such phone.' };
    cfg.devices = cfg.devices.filter((x) => x.id !== id);
    save();
    audit('phone.removed', d.name);
    return view();
  }

  async function route(req, res, url, p, body, jsonOut) {
    if (!p.startsWith('/api/phone')) return false;
    let m;
    if (req.method === 'GET' && p === '/api/phone') jsonOut(res, 200, view());
    else if (req.method === 'POST' && p === '/api/phone') { const r = set(await body(req)); jsonOut(res, r.error ? 400 : 200, r); }
    else if (req.method === 'POST' && p === '/api/phone/code') { const r = newCode(); jsonOut(res, r.error ? 400 : 200, r); }
    else if (req.method === 'DELETE' && (m = p.match(/^\/api\/phone\/devices\/(\w+)$/))) { const r = removeDevice(m[1]); jsonOut(res, r.error ? 404 : 200, r); }
    else return false;
    return true;
  }

  start();
  return { route, stop, view };
}

module.exports = { hashToken, install, makeCode, summarize };
