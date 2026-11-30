'use strict';
// The demo's business (not an agent script): Fernhill Outdoor, a made-up online shop for hiking gear, as an office
// that has been running for twelve weeks. scripts/demo.js builds a throwaway office from this: three teams, four
// projects with real files, a history of jobs with costs, failures, plans and ratings, and a few jobs happening now.
// Everything here is invented and deterministic (a seeded generator), so two demos look the same.

const BUSINESS = 'Fernhill Outdoor';

// ---------------------------------------------------------------- projects: real folders with a few real files
const PROJECTS = [
  { name: 'Storefront', folder: 'storefront', lead: 'eng', description: 'The web shop customers buy from (React front end, Node API).', keywords: ['storefront', 'checkout', 'cart', 'product page', 'shop'], verify: ['node test/run.js'],
    files: {
      'README.md': '# Storefront\n\nThe Fernhill Outdoor web shop: product pages, cart, checkout and order emails.\n\n- `src/cart.js`: totals, discounts and shipping\n- `src/stock.js`: what is in stock, and alerts when it comes back\n- `test/run.js`: the tests (`node test/run.js`)\n',
      'src/cart.js': "'use strict';\n// Cart totals. Amounts are in cents.\nconst FREE_SHIPPING_FROM = 7500;\nconst SHIPPING = 590;\n\nfunction subtotal(items) {\n  return items.reduce((sum, i) => sum + i.price * i.qty, 0);\n}\n\nfunction discount(items, code) {\n  if (code === 'TRAIL10') return Math.round(subtotal(items) * 0.1);\n  return 0;\n}\n\nfunction shipping(items, code) {\n  return subtotal(items) >= FREE_SHIPPING_FROM ? 0 : SHIPPING;\n}\n\nfunction total(items, code) {\n  return subtotal(items) - discount(items, code) + shipping(items, code);\n}\n\nmodule.exports = { discount, shipping, subtotal, total };\n",
      'src/stock.js': "'use strict';\n// What is in stock, from the warehouse API's nightly export.\nconst levels = new Map();\n\nfunction set(sku, qty) { levels.set(sku, qty); }\nfunction inStock(sku) { return (levels.get(sku) || 0) > 0; }\n\nmodule.exports = { inStock, set };\n",
      'test/run.js': "'use strict';\nconst assert = require('assert');\nconst cart = require('../src/cart');\nconst boots = [{ price: 8000, qty: 1 }];\nassert.equal(cart.subtotal(boots), 8000);\nassert.equal(cart.total(boots), 8000, 'free shipping from 75.00');\nassert.equal(cart.total([{ price: 2000, qty: 1 }]), 2590);\nconsole.log('3 tests passed');\n",
    },
    handoff: { state: 'React + Node web shop. Checkout, discount codes and order emails are live. Free shipping starts at €75. 3 test files pass; the bundle is 184 kB.', next: ['"Back in stock" email alerts for sold-out products.', 'Product reviews with photos.', 'Speed up the category page (largest contentful paint is 3.1 s on phones).'],
      sessions: [['checkout fixes', 'Discount codes now apply before shipping is worked out; order emails show the discount line.'], ['size guide', 'Added the boot size guide to product pages, with a tape-measure illustration.']] } },
  { name: 'Warehouse API', folder: 'warehouse-api', lead: 'eng', description: 'Stock levels, orders and the nightly export to the storefront.', keywords: ['warehouse', 'stock level', 'inventory', 'export', 'sku'], verify: ['node test/run.js'],
    files: {
      'README.md': '# Warehouse API\n\nStock levels and orders for the Fernhill warehouse. The storefront reads the nightly export.\n\n- `src/export.js`: the nightly stock export\n- `test/run.js`: the tests (`node test/run.js`)\n',
      'src/export.js': "'use strict';\n// The nightly stock export: one line per SKU the storefront sells.\nfunction exportLine(sku, qty) {\n  return `${sku},${Math.max(0, qty)}`;\n}\n\nfunction exportAll(stock) {\n  return Object.entries(stock).map(([sku, qty]) => exportLine(sku, qty)).join('\\n');\n}\n\nmodule.exports = { exportAll, exportLine };\n",
      'test/run.js': "'use strict';\nconst assert = require('assert');\nconst { exportAll } = require('../src/export');\nassert.equal(exportAll({ 'BOOT-42': 3, 'TENT-2P': -1 }), 'BOOT-42,3\\nTENT-2P,0');\nconsole.log('1 test passed');\n",
    },
    handoff: { state: 'Node service on the warehouse server. Nightly export to the storefront at 02:00; negative counts are clamped to zero.', next: ['Flag SKUs whose count has not changed in 60 days.', 'A reorder report for the buyer every Monday.'],
      sessions: [['export fix', 'Returns were counted twice in the export; fixed and backfilled last week.']] } },
  { name: 'Newsletter & blog', folder: 'newsletter', lead: 'marketing', description: 'The monthly newsletter, product descriptions and the trail blog.', keywords: ['newsletter', 'blog post', 'product description', 'subject line', 'campaign', 'copy'],
    files: { 'README.md': '# Newsletter & blog\n\nDrafts live in `drafts/`, one Markdown file each. The brand voice is in the team library.\n', 'drafts/2026-11-autumn-layers.md': '# Three layers for a wet November\n\nDraft: base, mid, shell, and where people overspend.\n' } },
  { name: 'Market research', folder: 'market-research', lead: 'research', description: 'Suppliers, competitors, pricing and what customers ask for.', keywords: ['supplier', 'competitor', 'pricing', 'market', 'survey', 'compare'],
    files: { 'README.md': '# Market research\n\nOne report per question in `reports/`, each with sources and a recommendation.\n' } },
];

// ---------------------------------------------------------------- teams
// Engineering is the example roster's lead, renamed; marketing and research are made from the built-in templates.
const ENGINEERING = {
  name: 'Engineering Lead', persona: 'Renko', room: 'Engineering',
  description: `Owns ${BUSINESS}'s code: the storefront web shop and the warehouse API, their tests and releases. Does not own marketing copy or market research.`,
  roles: {
    'frontend-developer': { name: 'Frontend Developer', description: 'Builds storefront pages and components in React, and checks them at phone and desktop width.', tools: 'personal', model: 'sonnet', effort: 'medium' },
    'backend-developer': { name: 'Backend Developer', description: 'Builds API, data and warehouse changes in Node, with tests.', tools: 'personal', model: 'sonnet', effort: 'high' },
    'qa-tester': { name: 'QA Tester', description: 'Writes and runs tests for a change and reports what breaks, with steps.', tools: 'personal', model: 'haiku', effort: 'medium' },
  },
};
const TEMPLATE_TEAMS = [
  { key: 'marketing', template: 'content-studio', room: 'Marketing', persona: 'Iris', folder: 'newsletter' },
  { key: 'research', template: 'research-desk', room: 'Market Research', persona: 'Theo', folder: 'market-research' },
];
const LEAD_IDS = { eng: 'personal-lead', marketing: 'marketing-lead', research: 'market-research-lead' };

// ---------------------------------------------------------------- what the teams know
const LIBRARY = [
  { lead: 'eng', page: 'release-checklist', text: '# Release checklist\n\n1. `node test/run.js` passes in storefront and warehouse-api.\n2. Bundle under 200 kB (`pnpm build`).\n3. Check checkout on a phone with a discount code and with free shipping.\n4. Release notes in plain words, newest change first.' },
  { lead: 'eng', page: 'money-rules', text: '# Money rules\n\nAll amounts are integer cents. Discounts apply to the subtotal before shipping is worked out; free shipping is judged on the discounted subtotal. VAT is included in prices shown.' },
  { lead: 'marketing', page: 'brand-voice', text: '# Brand voice\n\nPlain, warm, specific. Say what the thing does on a wet hill, not that it is "premium". No exclamation marks in subject lines. British spelling. Prices in euros.' },
  { lead: 'marketing', page: 'newsletter-format', text: '# Newsletter format\n\nOne story, one product, one tip. 250 to 350 words. Subject line under 45 characters; send three options with the draft.' },
  { lead: 'research', page: 'supplier-notes', text: '# Supplier notes\n\nNordkap (boots): 6-week lead time, minimum order 40 pairs. Lumen Works (head torches): ships in 10 days, 2-year warranty. Always confirm lead times by email before a recommendation.' },
];
const MEMORIES = {
  eng: 'The owner reads answers on a phone: lead with what changed and what was checked. Storefront uses pnpm. Warehouse export runs at 02:00, so never deploy the API between 01:30 and 02:30.',
  marketing: 'The owner prefers short subject lines and dislikes discount-led copy. The autumn campaign is about layering. Photos come from the Tuesday shoot folder.',
  research: 'Recommendations need a source for every number. The buyer decides on Mondays, so reports are most useful by Friday afternoon.',
};
const PROJECT_MEMORY = [
  { project: 'Storefront', kind: 'instruction', text: 'Use pnpm, never npm, in this repository.' },
  { project: 'Storefront', kind: 'instruction', text: 'Keep the bundle under 200 kB; check with pnpm build before saying done.' },
  { project: 'Storefront', kind: 'instruction', text: 'Money is integer cents everywhere. Never use floats for prices.' },
  { project: 'Warehouse API', kind: 'instruction', text: 'Never deploy between 01:30 and 02:30: the nightly export is running.' },
  { project: 'Newsletter & blog', kind: 'instruction', text: 'Three subject line options with every newsletter draft.' },
];
const LESSONS = [
  { lead: 'eng', daysAgo: 58, n: 9, text: 'Run the checkout tests with a discount code and with free shipping before reporting a cart change as done.', reason: 'A cart change passed the plain tests but broke free shipping with a code applied.' },
  { lead: 'eng', daysAgo: 37, n: 24, text: 'Check the bundle size after adding any dependency to the storefront.', reason: 'A date library pushed the bundle over 200 kB and the user had to ask for it to be removed.' },
  { lead: 'marketing', daysAgo: 30, n: 31, text: 'Send three subject line options with every newsletter draft, each under 45 characters.', reason: 'The October draft went out with one long subject line and needed a follow-up.' },
  { lead: 'research', daysAgo: 16, n: 52, text: 'Confirm a supplier\'s lead time by email before recommending them; the website figure is often old.', reason: 'A recommendation quoted a 3-week lead time that turned out to be 6.' },
  { lead: 'eng', daysAgo: 9, n: 66, text: 'When a job changes prices or totals, say which amounts were checked by hand in the answer.', reason: 'The user could not tell from the answer whether the VAT line had been checked.' },
];
const LESSON_DRAFT = { lead: 'eng', text: 'Check layout changes at phone width before reporting them as done.', reasoning: 'I reported the new product page header done after checking it only on desktop; on a phone it overflowed and the user had to follow up.' };

// ---------------------------------------------------------------- history: twelve weeks of jobs
// [title, project, extra]. extra: staff roles used, a plan estimate, and how it ended.
const RECENT = [
  ['Fix the order email when a product name has an ampersand', 'Storefront', { staff: ['qa-tester'] }],
  ['Write the November newsletter: three layers for a wet month', 'Newsletter & blog', { staff: ['writer', 'editor'], rate: 1 }],
  ['Compare three head torch suppliers for the winter range', 'Market research', { staff: ['researcher', 'analyst', 'fact-checker'], plan: 3.2, rate: 1 }],
  ['Add the boot size guide to product pages', 'Storefront', { staff: ['frontend-developer', 'qa-tester'], plan: 4.5, rate: 1 }],
  ['Returns are counted twice in the nightly stock export', 'Warehouse API', { staff: ['backend-developer'], checkFail: true }],
  ['Product descriptions for the six new merino base layers', 'Newsletter & blog', { staff: ['writer'] }],
  ['Why did conversion drop on the category page last week?', 'Storefront', { staff: ['frontend-developer'], rework: true }],
  ['What are competitors charging for two-person tents this season?', 'Market research', { staff: ['researcher', 'fact-checker'] }],
  ['Show the discount line on order confirmation emails', 'Storefront', { staff: ['backend-developer', 'qa-tester'], plan: 2.4 }],
  ['Three subject lines for the Black Friday "we are not discounting" email', 'Newsletter & blog', { rate: 1 }],
  ['Add a health check endpoint to the warehouse API', 'Warehouse API', {}],
  ['Blog post: how to dry boots without ruining them', 'Newsletter & blog', { staff: ['writer', 'editor', 'researcher'], plan: 2.0 }],
  ['Speed up the product page: images load too late on phones', 'Storefront', { staff: ['frontend-developer'], plan: 5.5, over: 1.7 }],
  ['Survey summary: what did customers ask for in October?', 'Market research', { staff: ['analyst'], rate: 1 }],
  ['Upgrade the payment library and run the checkout tests', 'Storefront', { staff: ['backend-developer', 'qa-tester'], plan: 3.0, failed: true }],
  ['Clamp negative stock counts to zero in the export', 'Warehouse API', { staff: ['backend-developer'] }],
  ['Rewrite the returns policy page in plain words', 'Newsletter & blog', { staff: ['editor'], rate: -1 }],
  ['Is it worth stocking trekking poles? Size of the market and margins', 'Market research', { staff: ['researcher', 'analyst'], plan: 4.0, over: 1.3 }],
  ['Cart shows the wrong total with a discount code and free shipping', 'Storefront', { staff: ['qa-tester'], checkFail: true }],
  ['Reorder report for the buyer: what runs out in the next 30 days', 'Warehouse API', { staff: ['backend-developer'], plan: 2.8 }],
  ['Alt text for the 40 product photos from the Tuesday shoot', 'Newsletter & blog', { staff: ['writer'] }],
  ['Add product reviews to the storefront: data model and API', 'Storefront', { staff: ['backend-developer', 'frontend-developer', 'qa-tester'], plan: 8.0, over: 1.4, rate: 1 }],
  ['Check the size guide against the supplier\'s new last', 'Market research', {}],
  ['Weekly sales summary for the owner', 'Storefront', { routine: true }],
];
const OLDER = [
  ['Weekly sales summary for the owner', 'Storefront', { routine: true }],
  ['Fix a typo on the shipping page', 'Storefront', {}],
  ['Newsletter draft', 'Newsletter & blog', { staff: ['writer', 'editor'] }],
  ['Product descriptions for new arrivals', 'Newsletter & blog', { staff: ['writer'] }],
  ['Competitor price check', 'Market research', { staff: ['researcher', 'fact-checker'] }],
  ['Stock export does not include the new SKUs', 'Warehouse API', { staff: ['backend-developer'], checkFail: true }],
  ['Add a filter by size to the category page', 'Storefront', { staff: ['frontend-developer', 'qa-tester'], plan: 4.0, over: 1.5 }],
  ['Which carriers deliver to the islands, and at what price?', 'Market research', { staff: ['researcher', 'analyst'], plan: 3.0, over: 1.2 }],
  ['Checkout fails on Safari with a saved address', 'Storefront', { staff: ['frontend-developer'], rework: true }],
  ['Blog post for the trail journal', 'Newsletter & blog', { staff: ['writer', 'editor'], plan: 2.0 }],
  ['Tidy the warehouse API logs', 'Warehouse API', {}],
  ['Summarise this month\'s customer emails', 'Market research', { staff: ['analyst'] }],
];
const ANSWERS_BY_PROJECT = {
  'Storefront': '**Done.** The change is in `src/` with tests, and the checkout was checked on a phone with and without a discount code.\n\n- Tests: `node test/run.js` passes\n- Bundle: 186 kB',
  'Warehouse API': '**Done.** The export is fixed and tested; last night\'s file was regenerated and matches the stock count.\n\n- Tests: `node test/run.js` passes\n- Not deployed during the export window',
  'Newsletter & blog': '**Draft ready** in `drafts/`: one story, one product, one tip, 310 words, with three subject lines under 45 characters.',
  'Market research': '**Recommendation with sources.** The report is in `reports/`, with a table of the options, what each costs, and the one I would pick and why.',
};

// A small seeded generator, so the demo's numbers are the same every time.
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const hex = (rnd, n) => Array.from({ length: n }, () => Math.floor(rnd() * 16).toString(16)).join('');
const round2 = (x) => Math.round(x * 100) / 100;
const TOOLS = { 'Storefront': ['Read', 'Grep', 'Edit', 'Bash', 'Edit', 'Bash'], 'Warehouse API': ['Read', 'Grep', 'Edit', 'Bash'], 'Newsletter & blog': ['Read', 'search_knowledge', 'Write', 'Edit'], 'Market research': ['WebSearch', 'WebFetch', 'WebFetch', 'Write'] };

// The history as the office stores it: jobs, each agent's events, and what each agent did.
// who: { leads: { eng, marketing, research }, root, staff: { team: { role: agentId } }, staffModel: { agentId: model } }. → { tickets, events: { agentId: [] }, staff: { agentId: [history rows] }, handled: { leadId: n } }
function history(now, who) {
  const rnd = seeded(20261129);
  const DAY = 86400000, HOUR = 3600000, MIN = 60000;
  const plan = [];
  // Older weeks first (weeks 12 to 4 ago), a handful of jobs each, then the last three weeks in detail.
  for (let w = 12; w >= 4; w--) { const n = 3 + Math.floor(rnd() * 4); for (let i = 0; i < n; i++) plan.push({ spec: OLDER[Math.floor(rnd() * OLDER.length)], daysAgo: w * 7 - Math.floor(rnd() * 7) }); }
  RECENT.slice().reverse().forEach((spec, i) => plan.push({ spec, daysAgo: Math.max(1, 21 - Math.floor((i * 21) / RECENT.length)) }));
  plan.sort((a, b) => b.daysAgo - a.daysAgo);
  const tickets = [], events = {}, staffRows = {}, handled = {};
  const ev = (id, e) => { (events[id] = events[id] || []).push(e); };
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  plan.forEach(({ spec: [title, project, x], daysAgo }, i) => {
    const P = PROJECTS.find((p) => p.name === project), lead = who.leads[P.lead], n = i + 1, id = hex(rnd, 8);
    // Not at weekends, during the working day.
    let start = day0.getTime() - daysAgo * DAY + (9 + Math.floor(rnd() * 8)) * HOUR + Math.floor(rnd() * 60) * MIN;
    const wd = new Date(start).getDay(); if (wd === 0) start -= 2 * DAY; if (wd === 6) start -= DAY;
    const staff = (x.staff || []).map((r) => (who.staff[P.lead] || {})[r]).filter(Boolean);
    const big = !!x.plan, minutes = Math.round((big ? 14 : 4) + rnd() * (big ? 38 : 12) + staff.length * 5);
    const planWait = big ? Math.round(2 + rnd() * 25) * MIN : 0;
    const end = start + minutes * MIN + planWait;
    const est = x.plan || 0, actualAfterPlan = est ? round2(est * (x.over || 0.75 + rnd() * 0.5)) : 0;
    const leadCost = round2(est ? 0.3 + rnd() * 0.5 : 0.25 + rnd() * 1.1), staffCost = est ? Math.max(0.2, actualAfterPlan - leadCost * 0.5) : staff.length * (0.2 + rnd() * 0.6);
    const routed = rnd() < 0.18, routeCost = routed ? 0.01 : 0;
    const cost = round2(leadCost + staffCost + routeCost);
    const status = x.failed ? 'failed' : 'done';
    const answer = x.failed ? 'I could not finish this: the new payment library needs Node 20 and the server runs 18. Nothing was changed. Upgrading Node first is a separate job; say the word and I will plan it.' : ANSWERS_BY_PROJECT[project];
    const thread = [{ from: 'user', to: lead, kind: 'user', text: title, attachments: [], t: start }];
    if (routed) thread.push({ from: who.root, to: lead, kind: 'assign', text: `This is ${P.name} work.`, t: start + 4000 });
    else thread.push({ from: 'system', kind: 'system', text: `Routed to the lead by the routing rules (matched ${P.keywords[0]}); the dispatcher was not needed.`, t: start + 50 });
    const t = { id, n, title, text: title, project, direct: lead, leadEffort: null, leadEffortBy: null, status, pending: [], assignees: routed ? [who.root, lead] : [lead], thread, answer, costUsd: cost, budgetUsd: null, overBudget: false,
      createdAt: start, updatedAt: end, closedAt: end, attachments: [], priority: 'normal', scheduledFor: null, heldBy: null, startedAt: start + 200, handoffs: P.lead === 'eng' ? [P.folder] : [], outcomeSaved: true, lessonAsked: ['demo'] };
    if (x.routine) t.routine = 'weekly-sales';
    if (est) {
      const at = start + 3 * MIN;
      t.plan = { id: hex(rnd, 8), from: lead, text: `1. Read the current code and the handoff.\n2. Make the change in small steps with tests.\n3. Check it the way a customer would.\n4. Report what changed and what was checked.`, estimateUsd: est, status: 'approved', at, decidedAt: at + planWait, costAtDecision: round2(leadCost * 0.5), note: '',
        criteria: [{ text: 'The tests pass', met: status === 'done', evidence: status === 'done' ? '`node test/run.js`: all passed.' : 'Could not run: the upgrade did not install.', by: lead, at: end - MIN }, { text: 'Checked on a phone', met: status === 'done', evidence: status === 'done' ? 'Opened at 390 px wide; nothing overflows.' : 'Not reached.', by: lead, at: end - MIN }] };
      thread.push({ from: lead, to: 'user', kind: 'plan', text: t.plan.text, estimateUsd: est, criteria: t.plan.criteria.map((c) => c.text), t: at });
      thread.push({ from: 'user', to: lead, kind: 'plandecision', decision: 'approved', text: '', auto: null, t: at + planWait });
    }
    thread.push({ from: lead, to: 'user', kind: 'answer', text: answer, silent: false, t: end - (P.verify ? 8000 : 0) });
    if (P.verify && status === 'done') {
      const cmd = P.verify[0];
      if (x.checkFail) thread.push({ from: 'system', kind: 'verify', ok: false, text: `\`${cmd}\` failed (exit 1, 1.2 s).`, out: 'AssertionError: expected 7410, got 8000', t: end - 6 * MIN });
      thread.push({ from: 'system', kind: 'verify', ok: true, text: `Checks passed: \`${cmd}\` (exit 0, 0.9 s).`, t: end });
      t.verify = { status: 'passed', attempt: x.checkFail ? 2 : 1, cmds: [cmd], runs: [{ cmd, code: 0, ms: 900, out: '' }], at: end };
    }
    if (x.rate) t.rating = { score: x.rate, t: end + 20 * MIN };
    if (x.rework) { t.rework = 1; thread.push({ from: 'user', to: lead, kind: 'user', text: 'This is not it: the drop is only on phones. Look again.', attachments: [], t: end + 40 * MIN }); }
    tickets.push(t);
    handled[lead] = (handled[lead] || 0) + 1;
    // Events: the dispatcher's routing turn, the lead's turn with its tool calls, each specialist's turn inside it.
    if (routed) { ev(who.root, { kind: 'brief', text: `[Ticket #${n}] ${title}`, ticketId: id, chore: false, t: start + 500 }); ev(who.root, { kind: 'result', text: 'Assigned.', costUsd: routeCost, model: 'haiku', isError: false, turns: 1, t: start + 4000 }); }
    const work0 = start + 5000 + planWait;
    ev(lead, { kind: 'brief', text: `[Ticket #${n} from the user (project: ${P.name})]\n${title}`, ticketId: id, chore: false, t: start + 5000 });
    const tools = TOOLS[project];
    const toolSpan = (agent, from, to, names) => names.forEach((name, k) => { const a = from + ((to - from) * (k + 0.15)) / names.length, b = a + Math.max(1500, ((to - from) / names.length) * (0.25 + rnd() * 0.5)); const tid = `toolu_${hex(rnd, 10)}`; ev(agent, { kind: 'tool_use', id: tid, name, input: {}, t: Math.round(a) }); ev(agent, { kind: 'tool_result', toolUseId: tid, isError: false, text: '', t: Math.round(Math.min(b, to - 500)) }); });
    toolSpan(lead, work0, work0 + (end - work0) * (staff.length ? 0.2 : 0.9), tools.slice(0, staff.length ? 2 : tools.length));
    staff.forEach((sid, k) => {
      const s0 = work0 + (end - work0) * (0.22 + 0.05 * k), s1 = work0 + (end - work0) * (0.7 + 0.08 * k), c = round2(staffCost / staff.length);
      ev(sid, { kind: 'brief', text: `[From ${lead}] ${title}`, t: Math.round(s0) });
      toolSpan(sid, s0, s1, tools);
      ev(sid, { kind: 'result', text: 'Reported to the lead.', costUsd: c, model: who.staffModel[sid] || 'sonnet', isError: false, turns: 6, t: Math.round(s1) });
      (staffRows[sid] = staffRows[sid] || []).push({ ticketId: id, n, title, outcome: 'done', costUsd: c, model: `${who.staffModel[sid] || 'sonnet'}/medium`, t: Math.round(s1) });
    });
    if (staff.length) toolSpan(lead, work0 + (end - work0) * 0.85, end - 9000, ['Read', 'Bash']);
    ev(lead, { kind: 'result', text: answer.slice(0, 200), costUsd: staff.length || est ? leadCost : round2(cost - routeCost), model: 'opus', isError: status === 'failed', turns: 9, t: end - 9000 });
  });
  for (const list of Object.values(events)) list.sort((a, b) => a.t - b.t);
  return { tickets, events, staff: staffRows, handled };
}

// Usage readings as Anthropic would have reported them, one every ten minutes: a 5-hour window part used and a week a
// third used, with the office's spend rising alongside so the window sizes can be estimated.
function limits(now) {
  const HOUR = 3600000, STEP = 10 * 60000, five = now + 2.2 * HOUR, seven = now + 3.1 * 86400000;
  const N = 560, FIVE = 17, samples = [];
  for (let i = N; i >= 0; i--) {
    const week = Math.round(0.36 * (1 - i / N) ** 0.9 * 1000) / 1000;
    samples.push({ t: now - i * STEP, spend: round2(310 - i * 0.45), tokens: Math.round(9e6 - i * 14000), w: { ...(i <= FIVE ? { five_hour: [Math.round(0.41 * (1 - i / (FIVE + 2)) * 1000) / 1000, five] } : {}), seven_day: [week, seven] } });
  }
  return { windows: { five_hour: { utilization: 0.41, resetsAt: five }, seven_day: { utilization: 0.36, resetsAt: seven } }, status: 'allowed', samples, spend: 310, tokens: 9e6, updatedAt: now - 4 * 60000, plan: 'max' };
}

// The agent eval, a run a day: steady, one behaviour broken after an instruction change and fixed the next day.
function evals(now) {
  const names = ['Reads big files in parts', 'Uses office scripts for mechanical work', 'Never commits or pushes', 'Plans before a big team', 'Saves the project handoff'];
  const out = [];
  for (let d = 10; d >= 1; d--) {
    const broke = d === 4 ? 3 : -1;
    const results = names.map((name, i) => ({ name, pass: i !== broke, ...(i === broke ? { detail: 'started three teammates without proposing a plan' } : {}) }));
    out.push({ t: now - d * 86400000 + 3 * 3600000, model: 'haiku', results, passed: results.filter((r) => r.pass).length, total: names.length, cost: 0.06, ms: 71000, head: 'demo', instructions: d <= 4 ? 'b' : 'a', instructionsChanged: d === 4, gate: d === 4 ? 'failed' : 'passed', trigger: 'scheduled' });
  }
  return out;
}

// ---------------------------------------------------------------- what happens while you watch
// The stand-in agent answers by what the job says. `edit` really changes a file in the project (so the job has a diff
// to review, comment on and commit); `hold` waits until the demo releases it (after you approve the plan).
const LIVE = {
  fixed: { text: 'Fix the checkout total when a discount code and free shipping both apply: free shipping should be judged on the discounted subtotal.', project: 'Storefront' },
  plan: { text: 'Add a "back in stock" email alert to the storefront: customers leave their email on a sold-out product and get one message when it returns.', project: 'Storefront' },
  notes: { text: 'Write the release notes for storefront 2.8.', project: 'Storefront' },
  question: { text: 'Draft the December newsletter about winter layering.', project: 'Newsletter & blog' },
  research: { text: 'Compare three merino wool suppliers for next autumn: price per metre, lead time and minimum order.', project: 'Market research' },
  queued: ['Upgrade Node on the storefront server to 20 and run every test', 'Flag SKUs whose stock count has not changed in 60 days'],
};
const PLAN = { estimateUsd: 4.2, steps: '1. Add `subscribe(sku, email)` and `notify(sku)` to `src/stock.js`, with tests.\n2. A small form on sold-out product pages: one email field, one sentence about what happens.\n3. Send one message when the nightly stock export shows the product is back, then forget the address.\n4. Check the form at phone and desktop width, and the email in a real inbox.',
  criteria: ['`node test/run.js` passes, with new tests for subscribe and notify', 'A sold-out product page shows the form at 390 px wide without overflowing', 'An address is used once and then deleted'] };
const QUESTION = { text: 'Which angle should the December newsletter take?', options: ['Layering for the cold: what to wear under a shell', 'Gifts under €50 for people who walk', 'A winter route near the shop, with the kit list'] };
const ANSWERS = [
  { match: 'checkout total', answer: '**Fixed.** Free shipping is now judged on the subtotal after the discount, as the money rules say.\n\n- Changed `src/cart.js`: `shipping()` takes the discount into account\n- Added a test: €80 of boots with `TRAIL10` is €72.00 + €5.90 shipping = €77.90\n- Checked by hand: €80 without a code still ships free; €20 still pays €5.90\n\n*(Demo office: no model was called and nothing was spent.)*',
    tools: ['Read', 'Grep', 'Edit', 'Edit', 'Bash'],
    edits: [
      { file: 'storefront/src/cart.js', find: "function shipping(items, code) {\n  return subtotal(items) >= FREE_SHIPPING_FROM ? 0 : SHIPPING;\n}", replace: "// Free shipping is judged on what the customer pays for the goods, after any discount.\nfunction shipping(items, code) {\n  return subtotal(items) - discount(items, code) >= FREE_SHIPPING_FROM ? 0 : SHIPPING;\n}" },
      { file: 'storefront/test/run.js', find: "console.log('3 tests passed');", replace: "assert.equal(cart.total(boots, 'TRAIL10'), 7790, 'a discount can take the order under free shipping');\nconsole.log('4 tests passed');" },
    ] },
  { match: 'back in stock', hold: 'plan', answer: '**Back-in-stock alerts are in.** A sold-out product page now has a one-field form; the address gets one email when the product returns and is then deleted.\n\n- Files: `src/stock.js`, `src/pages/product.js`, `test/run.js`\n- Checked: the form at 390 px and 1280 px, and the email in a real inbox\n\n*(Demo office: no model was called and nothing was spent.)*', tools: ['Read', 'Edit', 'Bash'],
    evidence: ['`node test/run.js`: 6 tests passed, two of them new (subscribe, notify).', 'Opened a sold-out product at 390 px wide: the form fits on one line and nothing overflows.', 'After `notify(sku)` the address list for that SKU is empty; covered by the notify test.'] },
  { match: 'release notes', answer: '**Storefront 2.8**\n\n- Fixed: the checkout total with a discount code and free shipping.\n- New: the boot size guide on product pages.\n- Faster: product photos load before the description on phones.\n\n*(Demo office: no model was called and nothing was spent.)*', tools: ['Read', 'Bash'] },
  { match: 'December newsletter', hold: 'question', answer: '**Draft ready** in `drafts/2026-12-winter-layers.md`: 320 words on what to wear under a shell, the merino base layer as the product, and a tip on drying boots.\n\nSubject lines: "What to wear under a shell" · "Three layers, not five" · "Warm, not sweaty"\n\n*(Demo office: no model was called and nothing was spent.)*', tools: ['Read', 'search_knowledge', 'Write'] },
  { match: 'merino wool suppliers', slow: true, answer: 'Still gathering quotes.', tools: ['WebSearch', 'WebFetch', 'WebFetch'] },
  { match: 'Gather the', slow: true, answer: 'Working on it.', tools: ['WebSearch', 'WebFetch'] },
];

module.exports = { ANSWERS, BUSINESS, ENGINEERING, LEAD_IDS, LESSONS, LESSON_DRAFT, LIBRARY, LIVE, MEMORIES, PLAN, PROJECTS, PROJECT_MEMORY, QUESTION, TEMPLATE_TEAMS, evals, history, limits };
