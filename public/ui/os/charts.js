'use strict';
// Charts shared by the apps: columns with a value axis, a line over time, a calendar of days and a small
// graph of linked jobs. One set of rules: every chart has a value axis or direct labels, a tooltip on
// every mark, a legend when there is more than one series, and never colour as the only signal. Colours are the
// categorical slots --k1…--k8 (stepped for light and dark in os.css) or the state colours.

const K_COLORS = ['var(--k1)', 'var(--k2)', 'var(--k3)', 'var(--k4)', 'var(--k5)', 'var(--k6)', 'var(--k7)', 'var(--k8)'];
const dayLabel = (d, o) => new Date(d + 'T12:00').toLocaleDateString([], o || { weekday: 'short', month: 'short', day: 'numeric' });
const chartLegend = (keys) => (keys.length > 1 ? `<div class="clegend">${keys.map((k) => `<span><i style="background:${k.color}"></i>${esc(k.label)}</span>`).join('')}</div>` : '');
const chartFrame = (top, fmt, inner, cls = '') => `<div class="cchart ${cls}"><div class="cy">${[1, 0.5, 0].map((f) => `<span>${esc(fmt(top * f))}</span>`).join('')}</div><div class="cplot"><i class="cgrid" style="top:0"></i><i class="cgrid" style="top:50%"></i><i class="cgrid" style="top:100%"></i>${inner}</div></div>`;
const chartAxis = (labels) => `<div class="cx">${labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>`;

// Stacked columns. cols: [{ label, parts: { key: value } }], keys: [{ key, label, color }]. opts: { fmt, min, max, axis: [labels], last }
function colChart(cols, keys, opts = {}) {
  const fmt = opts.fmt || money;
  const total = (c) => keys.reduce((s, k) => s + (c.parts[k.key] || 0), 0);
  const top = opts.max || niceMax(Math.max(opts.min || 0.01, ...cols.map(total)));
  const inner = `<div class="ccols">${cols.map((c, i) => {
    const sum = total(c);
    const tip = `${c.label}: ${fmt(sum)}${keys.length > 1 && sum ? ' · ' + keys.filter((k) => c.parts[k.key]).map((k) => `${k.label} ${fmt(c.parts[k.key])}`).join(' · ') : ''}`;
    return `<div class="ccol ${i === cols.length - 1 && opts.last ? 'last' : ''}" data-tip="${esc(tip)}">${sum ? keys.map((k) => (c.parts[k.key] ? `<i style="height:${Math.max(1.5, (c.parts[k.key] / top) * 100)}%;background:${k.color}"></i>` : '')).join('') : '<i class="z"></i>'}</div>`;
  }).join('')}</div>`;
  return `${chartLegend(keys)}${chartFrame(top, fmt, inner)}${opts.axis ? chartAxis(opts.axis) : ''}`;
}

// A line through points over time; a null value leaves a gap. points: [{ label, v, tip }]. opts: { fmt, color, axis, max }
function lineChart(points, opts = {}) {
  const fmt = opts.fmt || money, color = opts.color || 'var(--k1)';
  const vals = points.map((p) => p.v).filter((v) => v != null);
  if (!vals.length) return `<div class="hint">${esc(opts.empty || 'Not enough finished jobs yet.')}</div>`;
  const top = opts.max || niceMax(Math.max(0.01, ...vals));
  const X = (i) => (points.length < 2 ? 50 : (i / (points.length - 1)) * 100), Y = (v) => (1 - Math.min(v, top) / top) * 100;
  let d = '', pen = false;
  points.forEach((p, i) => { if (p.v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(2)},${Y(p.v).toFixed(2)}`; pen = true; });
  const dots = points.map((p, i) => (p.v == null ? '' : `<b class="cdot" style="left:${X(i)}%;top:${Y(p.v)}%;background:${color}" data-tip="${esc(p.tip || `${p.label}: ${fmt(p.v)}`)}"></b>`)).join('');
  const last = points.map((p, i) => (p.v == null ? -1 : i)).filter((i) => i >= 0).pop();
  const inner = `<svg class="cline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>${dots}<span class="cend" style="top:${Y(points[last].v)}%">${esc(fmt(points[last].v))}</span>`;
  return `${chartFrame(top, fmt, inner, 'line')}${opts.axis ? chartAxis(opts.axis) : ''}`;
}

// A window's usage so far, where the current pace leads, and the line where new work pauses.
// curve: [[t, utilization]], w: { resetsAt }, est: { hitsAt }, lengthMs: the window's length.
function burnChart(curve, w, est, lengthMs, pauseAt) {
  if (!w.resetsAt || !curve || curve.length < 2) return '';
  const t1 = w.resetsAt, t0 = Math.min(curve[0][0], t1 - lengthMs);
  const X = (t) => Math.max(0, Math.min(100, ((t - t0) / (t1 - t0)) * 100)), Y = (u) => (1 - Math.min(1, u)) * 100;
  const d = curve.map(([t, u], i) => `${i ? 'L' : 'M'}${X(t).toFixed(2)},${Y(u).toFixed(2)}`).join('');
  const [lt, lu] = curve[curve.length - 1];
  // The projection runs from the last reading at the last hour's pace, to the limit or the reset, whichever is first.
  let proj = '';
  if (est && est.perHour > 0) { const end = Math.min(t1, est.hitsAt || t1); proj = `<path d="M${X(lt).toFixed(2)},${Y(lu).toFixed(2)}L${X(end).toFixed(2)},${Y(Math.min(1, lu + (est.perHour * (end - lt)) / 3600000)).toFixed(2)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`; }
  const hits = est && est.hitsAt && est.hitsAt < t1;
  const inner = `<i class="cgrid pause" style="top:${Y(pauseAt)}%" data-tip="New work pauses at ${pct(pauseAt)}"></i>
    <svg class="cline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${proj}<path d="${d}" fill="none" stroke="${meterColor(lu)}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
    <b class="cdot" style="left:${X(lt)}%;top:${Y(lu)}%;background:${meterColor(lu)}" data-tip="${pct(lu)} at ${whenAt(lt)}"></b>${hits ? `<b class="cdot hit" style="left:${X(est.hitsAt)}%;top:0" data-tip="At this pace the limit is reached around ${whenAt(est.hitsAt)}"></b>` : ''}`;
  return `${chartFrame(1, pct, inner, 'line burn')}${chartAxis([whenAt(t0), 'now → projected', `resets ${whenAt(t1)}`])}`;
}

// Half a year of days as a calendar: one column per week, darker for more. days: [{ day: 'YYYY-MM-DD', usd, runs }]
function calendarHeat(days) {
  if (!days.length) return '';
  const max = Math.max(0.01, ...days.map((d) => d.usd));
  const level = (v) => (v <= 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 3.999)));
  const first = new Date(days[0].day + 'T12:00'), pad = (first.getDay() + 6) % 7;  // weeks start on Monday
  const cells = [...Array(pad).fill(null), ...days];
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  let prevMonth = -1;
  const months = weeks.map((w) => { const d = w.find(Boolean); const m = new Date(d.day + 'T12:00').getMonth(); const show = m !== prevMonth; prevMonth = m; return `<span>${show ? esc(new Date(d.day + 'T12:00').toLocaleDateString([], { month: 'short' })) : ''}</span>`; }).join('');
  const body = weeks.map((w) => `<div class="calw">${Array.from({ length: 7 }, (_, i) => { const d = w[i]; return d ? `<i class="l${level(d.usd)}" data-tip="${esc(dayLabel(d.day))}: ${d.usd ? `${money(d.usd)} · ${d.runs} agent run${d.runs === 1 ? '' : 's'}` : 'no work'}"></i>` : '<i class="pad"></i>'; }).join('')}</div>`).join('');
  const busiest = days.reduce((a, b) => (b.usd > a.usd ? b : a));
  const active = days.filter((d) => d.usd > 0).length;
  return `<div class="cal"><div class="calm">${months}</div><div class="calrow"><div class="cald"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div><div class="calweeks">${body}</div></div>
    <div class="hint calkey">${active} active day${active === 1 ? '' : 's'}${busiest.usd ? ` · busiest ${esc(dayLabel(busiest.day))}, ${money(busiest.usd)}` : ''}<span class="sp"></span>less ${[0, 1, 2, 3, 4].map((l) => `<i class="l${l}"></i>`).join('')} more</div></div>`;
}

// Jobs that started from other jobs, left to right: a chain passes its result along, a fork starts from a moment.
// nodes: [{ id, n, title, status }], edges: [{ from, to, kind: 'then' | 'fork' }]
function jobGraph(nodes, edges, current) {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const depth = {};
  const depthOf = (id, seen = new Set()) => {
    if (depth[id] != null) return depth[id];
    if (seen.has(id)) return 0;
    seen.add(id);
    const ins = edges.filter((e) => e.to === id && byId[e.from]);
    return (depth[id] = ins.length ? 1 + Math.max(...ins.map((e) => depthOf(e.from, seen))) : 0);
  };
  nodes.forEach((n) => depthOf(n.id));
  const cols = [];
  for (const n of nodes) (cols[depth[n.id]] = cols[depth[n.id]] || []).push(n);
  const BW = 190, BH = 44, GX = 54, GY = 12;
  const rows = Math.max(...cols.map((c) => c.length));
  const W = cols.length * BW + (cols.length - 1) * GX + 2, H = rows * BH + (rows - 1) * GY + 2;
  const at = {};
  cols.forEach((c, i) => { const off = ((rows - c.length) * (BH + GY)) / 2; c.forEach((n, j) => { at[n.id] = { x: 1 + i * (BW + GX), y: 1 + off + j * (BH + GY) }; }); });
  const lines = edges.filter((e) => at[e.from] && at[e.to]).map((e) => {
    const a = at[e.from], b = at[e.to], x0 = a.x + BW, y0 = a.y + BH / 2, x1 = b.x, y1 = b.y + BH / 2, mx = (x0 + x1) / 2;
    return `<path class="jgedge ${e.kind}" d="M${x0},${y0}C${mx},${y0} ${mx},${y1} ${x1 - 5},${y1}" marker-end="url(#jgArrow)"/><text class="jgkind" x="${mx}" y="${(y0 + y1) / 2 - 5}" text-anchor="middle">${e.kind === 'fork' ? 'fork' : 'then'}</text>`;
  }).join('');
  const boxes = nodes.map((n) => { const p = at[n.id]; return `<g class="jgnode ${n.id === current ? 'on' : ''}" data-act="openJob" data-id="${esc(n.id)}" data-tip="${esc(`#${n.n} ${n.title} · ${stateLabel(n.status)}`)}" tabindex="0" role="link"><rect x="${p.x}" y="${p.y}" width="${BW}" height="${BH}" rx="8"/><text x="${p.x + 10}" y="${p.y + 18}" class="jgn">#${n.n} · ${esc(stateLabel(n.status))}</text><text x="${p.x + 10}" y="${p.y + 34}" class="jgt">${esc(short(n.title, 26))}</text></g>`; }).join('');
  return `<div class="jgwrap"><svg class="jgraph" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Jobs linked to this one"><defs><marker id="jgArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="var(--muted)"/></marker></defs>${lines}${boxes}</svg></div>`;
}

// A row of small bars for a card: every day shows, so a single busy day doesn't float alone.
function sparkBars(values, labels, opts = {}) {
  const max = Math.max(...values, 0);
  const W = 12, G = 3, H = opts.height || 40;
  const bars = values.map((v, i) => { const h = v ? Math.max(3, Math.round((v / (max || 1)) * (H - 2))) : 2; return `<rect x="${i * (W + G)}" y="${H - h}" width="${W}" height="${h}" rx="2" class="${v ? '' : 'z'} ${i === values.length - 1 ? 'today' : ''}" data-tip="${esc(labels[i])}: ${money(v)}"></rect>`; }).join('');
  return `<svg class="sparkbars" viewBox="0 0 ${values.length * (W + G) - G} ${H}" width="${values.length * (W + G) - G}" height="${H}" role="img" aria-label="${esc(opts.label || '')}">${bars}</svg>`;
}
