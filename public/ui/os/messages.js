'use strict';
// Messages: team rooms and talking to a lead.
// ================================================================ app: Messages (team rooms)
APPS.messages = {
  mount(root) {
    if (!S.chatTeam || !leads().includes(S.chatTeam)) S.chatTeam = leads()[0];
    root.innerHTML = `<div class="app"><div class="two"><div class="list" id="mtList"></div><div style="flex:1;display:flex;flex-direction:column;min-width:0">
      <div class="toolbar"><h1 id="mtTitle"></h1><div class="seg" id="mtMode"></div><span class="hint" id="mtAbout"></span><span style="flex:1"></span><button class="btn sm" id="mtClear" data-act="talkClear" hidden>Clear chat</button></div>
      <div class="body" id="mtBody" style="padding:6px 18px"></div>
      <div class="composer"><textarea id="mtText"></textarea><div class="row">${undoBtns('mtText')}<span class="hint" id="mtHint" style="flex:1"></span><button class="btn pri sm" id="mtSend" data-act="askTeam">Ask the team</button></div></div></div></div></div>`;
    S.chat = null;
    $('#mtText').onkeydown = (e) => { if (S.chatMode === 'talk' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ACT.talkSend(); } };
    $('#mtBody').addEventListener('scroll', (e) => { if (e.target.scrollTop < 80 && S.chatFrom) chatMore(); }, { passive: true });
  },
  update() {
    $('#mtList').innerHTML = '<div class="grp">Teams</div>' + leads().map((k) => `<div class="li ${S.chatTeam === k ? 'on' : ''}" data-act="chatTeam" data-id="${k}"><b>${esc(teamName(k))}</b><span class="hint">${esc(who(k))}</span></div>`).join('');
    const k = S.chatTeam;
    $('#mtTitle').textContent = teamName(k);
    const talk = S.chatMode === 'talk';
    $('#mtMode').innerHTML = [['room', 'Team room'], ['talk', `Talk to ${who(k)}`]].map(([v, l]) => `<button class="${(S.chatMode || 'room') === v ? 'on' : ''}" data-act="chatMode" data-v="${v}">${esc(l)}</button>`).join('');
    $('#mtAbout').textContent = talk ? 'Questions, new jobs and job changes. You confirm each change.' : 'What teammates say to each other while they work, and your questions to a whole team.';
    $('#mtClear').hidden = !talk;
    $('#mtSend').dataset.act = talk ? 'talkSend' : 'askTeam';
    $('#mtSend').textContent = talk ? 'Send' : 'Ask the team';
    if (talk) return talkUpdate(k);
    $('#mtText').placeholder = `Ask the whole ${teamName(k)} team… (${who(k)} gathers their input and answers)`;
    $('#mtHint').textContent = `Opens a job on ${who(k)}'s desk.`;
    if (!S.chat || S.chat.k !== k) {
      S.chat = { k, list: null };
      wireUndo($('#mtText'), 'mtText:' + k);
      api('GET', `/api/teams/${k}/chat`).then((l) => { S.chat = { k, list: l }; S.chatKey = null; dirty(); });
    }
    const list = S.chat.list;
    // Show the latest messages; earlier ones render on scroll-to-top or "Show earlier" (S.chatFrom = how many stay hidden).
    if (list && (S.chatFrom == null || S.chatRoomFor !== k)) S.chatFrom = Math.max(0, list.length - 40);
    const key = k + '|' + (list ? list.length : -1) + '|' + S.chatFrom;
    if (key === S.chatKey) return;
    S.chatKey = key;
    const b = $('#mtBody');
    const sameRoom = S.chatRoomFor === k;
    const grew = sameRoom && list && list.length > (S.chatLen || 0);
    const mineChat = grew && list.slice(S.chatLen || 0).every((m) => m.fromId === 'user');
    const atEndChat = b.scrollHeight - b.scrollTop - b.clientHeight < 60;
    const topChat = b.scrollTop;
    b.innerHTML = list === null ? skel(5) : list.length ? (S.chatFrom ? `<button class="btn sm threadmore" data-act="chatMore">Show earlier · ${S.chatFrom} more</button>` : '') + list.slice(S.chatFrom).map((m) => `<div class="chatmsg ${m.fromId === 'user' ? 'me' : ''}"><div class="h"><b ${m.fromId !== 'user' ? `data-act="sel2" data-id="${m.fromId}" style="cursor:pointer"` : ''}>${esc(m.from)}</b> → ${esc(m.to || '')}${m.ask ? ' · question' : ''}<span class="ts">${ago(m.t)}</span></div><div class="md">${md(m.text)}</div>${m.ticketId ? `<a class="hint" data-act="openJob" data-id="${m.ticketId}">open job</a>` : ''}</div>`).join('') : '<div class="empty">Quiet so far.</div>';
    if (!sameRoom || atEndChat || mineChat) b.scrollTop = b.scrollHeight;
    else { b.scrollTop = topChat; if (grew) newPill(b, list.length - (S.chatLen || 0)); }
    S.chatRoomFor = k; S.chatLen = list ? list.length : 0;
  },
};

// Talk to the lead (lib/lead-chat.js): S.talk[lead] = { list, thinking }.
function talkCard(k, m, x) {
  const job = x.ticketId && S.tickets[x.ticketId];
  const verb = x.type === 'create' ? 'New job' : { rewrite: `Rewrite #${x.n}`, send: `Send a change to #${x.n}`, reopen: `Reopen #${x.n} with a change` }[x.mode];
  const head = `<b>${esc(verb)}</b>${x.project ? ` · ${esc(x.project)}` : ''}${x.title ? ` · <span class="hint">${esc(x.title)}</span>` : ''}`;
  if (x.status !== 'pending') return `<div class="talkcard done">${head}<div class="hint">${x.status === 'dismissed' ? 'Dismissed' : esc(x.note || 'Done')}${job ? ` · <a data-act="openJob" data-id="${x.ticketId}">open job</a>` : ''}</div></div>`;
  const go = x.type === 'create' ? 'Create job' : x.mode === 'rewrite' ? 'Save' : x.mode === 'send' ? 'Send' : 'Reopen and send';
  return `<div class="talkcard">${head}<textarea class="in" id="tk-${x.id}" rows="4" aria-label="${esc(verb)}">${esc(x.text)}</textarea><div class="row"><span style="flex:1"></span><button class="btn sm" data-act="talkDecide" data-m="${m.id}" data-x="${x.id}" data-v="dismiss">Dismiss</button><button class="btn pri sm" data-act="talkDecide" data-m="${m.id}" data-x="${x.id}" data-v="apply">${go}</button></div></div>`;
}

function talkUpdate(k) {
  S.talk = S.talk || {};
  $('#mtText').placeholder = `Message ${who(k)}… (Enter to send, Shift+Enter for a new line)`;
  $('#mtHint').textContent = 'Does not interrupt their work.';
  if (!S.talk[k]) {
    S.talk[k] = { list: null };
    api('GET', `/api/teams/${k}/talk`).then((r) => { S.talk[k] = { list: r.list, thinking: r.thinking }; S.chatKey = null; dirty(); }).catch(() => { S.talk[k] = { list: [] }; S.chatKey = null; dirty(); });
  }
  const T = S.talk[k];
  const key = `talk|${k}|${JSON.stringify(T.list)}|${!!T.thinking}`;
  if (key === S.chatKey) return;
  S.chatKey = key;
  S.chatRoomFor = null;
  const b = $('#mtBody');
  const msg = (m) => `<div class="chatmsg ${m.from === 'user' ? 'me' : ''}"><div class="h"><b>${m.from === 'user' ? 'You' : esc(who(k))}</b><span class="ts">${ago(m.t)}</span></div><div class="md">${md(m.text)}</div>${(m.actions || []).map((x) => talkCard(k, m, x)).join('')}</div>`;
  b.innerHTML = T.list === null ? skel(5) : (T.list.length || T.thinking ? T.list.map(msg).join('') : `<div class="empty">Ask ${esc(who(k))} about their jobs, or ask them to add or change one.</div>`) + (T.thinking ? `<div class="chatmsg"><div class="h"><b>${esc(who(k))}</b></div><div class="hint">Thinking…</div></div>` : '');
  b.scrollTop = b.scrollHeight;
}

function chatMore() {
  const b = $('#mtBody');
  if (!b || !S.chatFrom) return;
  const fromEnd = b.scrollHeight - b.scrollTop;
  S.chatFrom = Math.max(0, S.chatFrom - 40);
  APPS.messages.update();
  b.scrollTop = b.scrollHeight - fromEnd;
}
