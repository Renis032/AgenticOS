'use strict';
// Memory and Library: what agents learned and each team's documentation.
// ================================================================ app: Memory
APPS.memory = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="two"><div class="list" id="memList"></div><div style="flex:1;display:flex;flex-direction:column;min-width:0"><div class="toolbar"><h1 id="memTitle">Memory</h1><span class="hint" id="memSub"></span></div><div class="page" id="memBody"></div></div></div></div>`;
    S.memKey = null;
  },
  update() {
    const groups = leads().map((k) => [k, [S.agents[k], ...Object.values(S.agents).filter((a) => a.staff && a.homeId === k).sort((x, y) => !!x.retired - !!y.retired || !!x.onCall - !!y.onCall || (y.memoryVersion || 0) - (x.memoryVersion || 0))].filter(Boolean)]);
    $('#memList').innerHTML = groups.map(([k, list]) => `<div class="grp">${esc(teamName(k))}</div>` + list.map((a) => `<div class="li ${S.memAgent === a.id ? 'on' : ''}" data-act="memSel" data-id="${a.id}"><span>${esc(a.persona)}${a.retired ? ' <span class="hint">retired</span>' : a.onCall ? ` <span class="hint">on call · ${esc(a.onCall.project || 'past job')}</span>` : ''}</span><span class="hint">${a.memoryVersion ? 'v' + a.memoryVersion : 'empty'}</span></div>`).join('')).join('');
    const a = S.agents[S.memAgent];
    if (!a) { $('#memBody').innerHTML = '<div class="empty">Pick an agent to read what they have learned. Each agent rewrites its memory at the end of a task, and sees it at the start of the next.</div>'; return; }
    const L = a.lessons || [];
    const drafts = lessonDrafts().filter((x) => x.a.id === a.id);
    const key = a.id + '|' + a.memoryVersion + '|' + L.map((l) => l.id).join() + '|' + lessonKey();
    if (key === S.memKey) return;
    if (lessonTyping()) return;
    S.memKey = key;
    $('#memTitle').textContent = `${a.persona} · memory`;
    $('#memSub').textContent = a.memoryVersion ? `version ${a.memoryVersion}${a.memoryUpdatedAt ? ' · updated ' + ago(a.memoryUpdatedAt) : ''}` : '';
    // Lessons: one line each, written after a job failed, was rated 👎, needed rework or was undone (lib/lessons.js).
    const lessonsHtml = L.length ? `<div class="card lessons" style="max-width:820px;margin-bottom:14px"><h3>${ic('bell')} Lessons from jobs that went wrong <span class="hint">${L.length} of 8</span></h3>${L.slice().reverse().map((l) => `<div class="li"><span style="flex:1;min-width:0">${esc(l.text)}</span><span class="hint">${l.ticketN ? '#' + l.ticketN + ' · ' : ''}${ago(l.t)}</span><button class="btn sm" data-act="lessonDel" data-id="${a.id}" data-lid="${l.id}" title="Remove this lesson">Remove</button></div>`).join('')}</div>` : '';
    api('GET', `/api/agents/${a.id}/memory`).then((r) => { if (S.memAgent === a.id) $('#memBody').innerHTML = `<div style="max-width:820px;margin-bottom:14px">${lessonReviewHtml(drafts)}</div>` + lessonsHtml + (r.text ? `<div class="md" style="max-width:820px">${md(r.text)}</div>` : '<div class="empty">Nothing written yet.</div>'); });
  },
};

// ================================================================ app: Library (file browser)
APPS.library = {
  mount(root) {
    root.innerHTML = `<div class="app"><div class="two"><div class="list" id="libList"></div><div style="flex:1;display:flex;flex-direction:column;min-width:0">
      <div class="toolbar"><h1 id="libTitle">Library</h1><span class="sp"></span><button class="btn sm" data-act="libCheck">Run library check</button><button class="btn sm" data-act="libTidy">Tidy now</button></div>
      <div class="page" id="libBody"></div></div></div></div>`;
    S.libKey = null;
  },
  update() {
    if (!S.teams) { S.teams = 'loading'; api('GET', '/api/teams').then((l) => { S.teams = l; dirty(); }).catch(() => { S.teams = []; }); return; }
    if (S.teams === 'loading') return;
    if (!S.libTeam) S.libTeam = (S.teams.find((x) => leads().includes(x.key)) || S.teams[0] || {}).key;
    if (!S.inbox) { S.inbox = 'loading'; api('GET', '/api/arms/inbox').then((l) => { S.inbox = l; S.libKey = null; dirty(); }).catch(() => { S.inbox = []; }); }
    const inbox = Array.isArray(S.inbox) ? S.inbox : [];
    $('#libList').innerHTML = `<div class="grp">Reading inbox</div>${inbox.filter((x) => x.kind === 'inbox').slice(0, 30).map((x) => `<div class="li ${S.libPage === 'inbox:' + x.name ? 'on' : ''}" data-act="libPage" data-team="inbox" data-path="inbox:${esc(x.name)}"><span class="mono" style="font-size:12px;overflow:hidden;text-overflow:ellipsis">${esc(x.name)}</span><span class="hint">${ago(x.mtime)}</span></div>`).join('') || '<div class="li hint">Empty. Save pages with the Chrome extension.</div>'}
      <div class="grp">Artifacts</div><div class="li"><a href="/artifacts/" target="_blank">open the artifacts inbox</a><span class="hint">${inbox.filter((x) => x.kind === 'artifact').length}</span></div>` + S.teams.map((tm) => `<div class="grp">${esc(tm.room || tm.key)}</div>` + tm.pages.map((pg) => `<div class="li ${S.libPage === pg.path ? 'on' : ''}" data-act="libPage" data-team="${tm.key}" data-path="${esc(pg.path)}"><span class="mono" style="font-size:12px">${esc(pg.name)}</span><span class="hint">${ago(pg.mtime)}</span></div>`).join('')).join('');
    const tm = S.teams.find((x) => x.key === S.libTeam);
    const key = `${S.libTeam}|${S.libPage}|${S.libCheck ? S.libCheck.at : 0}`;
    if (key === S.libKey) return;
    S.libKey = key;
    $('#libTitle').textContent = tm ? `${tm.room || tm.key} library` : 'Library';
    const body = $('#libBody');
    const check = S.libCheck && S.libCheck.team === S.libTeam ? `<div class="card" style="margin-bottom:14px"><h3>Library check</h3><pre>${esc(S.libCheck.text)}</pre></div>` : '';
    if (!S.libPage) { body.innerHTML = check + `<div class="hint">${tm ? `${tm.pages.length} pages · ${tm.sinceTidy || 0} notes since the last check${tm.lastTidy ? ` · last tidy-up ${ago(tm.lastTidy)}` : ''}. Pick a page.` : ''}</div>`; return; }
    (S.libPage.startsWith('inbox:') ? api('GET', '/api/arms/inbox/page?kind=inbox&name=' + encodeURIComponent(S.libPage.slice(6))) : api('GET', '/api/teams/page?path=' + encodeURIComponent(S.libPage))).then((r) => { if (S.libKey === key) body.innerHTML = check + `<div class="hint mono" style="margin-bottom:10px">${esc(S.libPage)}</div><div class="md" style="max-width:860px">${md(r.text)}</div>`; }).catch((e) => { body.innerHTML = esc(e.message); });
  },
};
