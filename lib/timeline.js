// @ts-check
'use strict';
// A job's timeline (who worked when, at what cost) and spend by day, team and model.

const CAL_DAYS = 182;   // days on the activity calendar
const MAX_TOOLS = 800;  // tool calls drawn per agent on one job's timeline
const toolName = (n) => String(n || '').replace(/^mcp__[^_]+__/, '');

// What a job's thread says about time not spent working: waits on the user (a question until its reply, a plan until
// its decision) and each run of the checks. Pure, so it can be tested without an office.
/**
 * @param {Pick<import('./types').Job, 'thread' | 'closedAt'>} t
 * @param {number} [nowMs]
 */
function marks(t, nowMs = Date.now()) {
  const waits = [];
  const checks = [];
  const open = { question: [], plan: [] };
  for (const e of t.thread || []) {
    if (e.kind === 'question') open.question.push({ start: e.t, kind: 'question', text: e.text || '' });
    else if (e.kind === 'plan') open.plan.push({ start: e.t, kind: 'plan', text: e.text || '' });
    else if (e.kind === 'reply' && open.question.length) waits.push({ ...open.question.shift(), end: e.t });
    else if (e.kind === 'plandecision' && open.plan.length) waits.push({ ...open.plan.shift(), end: e.t, decision: e.decision || '' });
    else if (e.kind === 'verify') checks.push({ t: e.t, ok: !!e.ok, text: String(e.text || '').split('\n')[0].slice(0, 200) });
  }
  const closed = t.closedAt || null;
  for (const w of [...open.question, ...open.plan]) waits.push({ ...w, end: closed, waiting: !closed });
  for (const w of waits) { w.text = String(w.text).replace(/\s+/g, ' ').slice(0, 160); if (w.end == null && !w.waiting) w.end = nowMs; }
  return { waits: waits.sort((a, b) => a.start - b.start), checks };
}

function install(ctx) {
  const { EVENTS_DIR, agents, eventsOf, fs, now, path } = ctx;

  function timelineOf(t) {
    const rows = [];
    const end = t.closedAt || now();
    for (const a of agents.values()) {
      if (!a.resident && !(a.tickets || []).includes(t.id)) continue;
      const spans = [];
      const tools = [];
      const pending = new Map();  // tool_use id → the call still running
      let open = null;
      for (const e of eventsOf(a)) {
        if (e.t < t.createdAt - 1000 || e.t > end + 600000) continue;
        if (e.kind === 'brief' || e.kind === 'followup') {
          open = (e.ticketId ? e.ticketId === t.id : !a.resident) ? { start: e.t } : null;
          pending.clear();
        } else if (e.kind === 'result' && open) {
          spans.push({ start: open.start, end: e.t, costUsd: e.costUsd || 0, ok: !e.isError });
          open = null;
        } else if (e.kind === 'tool_use' && open && e.id) {
          pending.set(e.id, { start: e.t, name: toolName(e.name) });
        } else if (e.kind === 'tool_result' && pending.has(e.toolUseId)) {
          const c = pending.get(e.toolUseId);
          pending.delete(e.toolUseId);
          if (tools.length < MAX_TOOLS) tools.push({ start: c.start, end: e.t, name: c.name, ok: !e.isError });
        }
      }
      if (open && (a.status === 'running' || (a.current && a.current.ticketId === t.id))) spans.push({ start: open.start, end: null, costUsd: 0, running: true });
      if (spans.length) rows.push({ id: a.id, persona: a.persona, name: a.name, resident: !!a.resident, parentId: a.parentId || null, model: `${a.model}/${a.effort}`, spans, tools });
    }
    return { start: t.createdAt, end: t.closedAt || null, rows, ...marks(t) };
  }

  let spendCache = null;
  function spendStats() {
    if (spendCache && now() - spendCache.at < 30000) return spendCache.data;
    const days = {};
    const dayTeams = {};  // day → team → dollars, for the stacked chart
    const cal = {};       // day → { usd, runs } over half a year, for the calendar
    const teams = {};
    const models = {};
    const since = now() - 14 * 86400000;
    const calSince = now() - CAL_DAYS * 86400000;
    for (const a of agents.values()) {
      const team = a.resident ? a.twinOf || a.id : a.homeId || 'other';
      let lines = [];
      try { lines = fs.readFileSync(path.join(EVENTS_DIR, a.id + '.jsonl'), 'utf8').split('\n'); } catch {}
      for (const l of lines) {
        if (!l.includes('"kind":"result"')) continue;
        let e;
        try { e = JSON.parse(l); } catch { continue; }
        if (!e.costUsd) continue;
        const d = e.t >= calSince ? new Date(e.t).toLocaleDateString('sv') : null;
        if (d) { const c = cal[d] || (cal[d] = { usd: 0, runs: 0 }); c.usd += e.costUsd; c.runs++; }
        if (e.t >= since) { days[d] = (days[d] || 0) + e.costUsd; const dt = dayTeams[d] || (dayTeams[d] = {}); dt[team] = (dt[team] || 0) + e.costUsd; }
        teams[team] = (teams[team] || 0) + e.costUsd;
        const m = e.model || 'not recorded (older work)';
        models[m] = (models[m] || 0) + e.costUsd;
      }
    }
    const day = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(now() - i * 86400000).toLocaleDateString('sv'); day.push({ day: d, usd: days[d] || 0, teams: dayTeams[d] || {} }); }
    const calendar = [];
    for (let i = CAL_DAYS - 1; i >= 0; i--) { const d = new Date(now() - i * 86400000).toLocaleDateString('sv'); calendar.push({ day: d, usd: cal[d] ? cal[d].usd : 0, runs: cal[d] ? cal[d].runs : 0 }); }
    const data = { days: day, calendar,
      teams: Object.entries(teams).map(([k, usd]) => ({ key: k, label: agents.get(k) ? agents.get(k).persona : k, usd })).sort((x, y) => y.usd - x.usd),
      models: Object.entries(models).map(([k, usd]) => ({ key: k, usd })).sort((x, y) => y.usd - x.usd) };
    spendCache = { at: now(), data };
    return data;
  }

  return { spendStats, timelineOf };
}

module.exports = { install, marks };
