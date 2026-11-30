'use strict';
// Teams & roles: roles, models, instructions, projects, and the new-lead wizard.
// ================================================================ app: Settings
APPS.settings = {
  mount(root) { root.innerHTML = `<div class="app"><div class="toolbar"><h1>Teams & roles</h1><span class="hint">Teams, roles, models and projects. Leads pick up changes when they're next idle.</span></div><div class="page" id="cfgBody"></div></div>`; S.cfg = null; S.cfgKey = null; },
  update() {
    if (!S.cfg) { if (!S.tpls) { S.tpls = 'loading'; api('GET', '/api/config/team/templates').then((l) => { S.tpls = l; S.cfgKey = null; dirty(); }).catch(() => { S.tpls = []; }); }
      S.cfg = 'loading'; api('GET', '/api/config').then((c) => { S.cfg = c; S.cfgKey = null; dirty(); }).catch((e) => { S.cfg = { error: e.message }; }); return; }
    if (S.cfg === 'loading') return;
    const cfg = S.cfg;
    const key = JSON.stringify(cfg).length;
    if (key === S.cfgKey) return;
    S.cfgKey = key;
    const ls = cfg.residents.filter((k) => k !== cfg.root);
    const byKey = Object.fromEntries(cfg.roles.map((r) => [r.key, r]));
    const sel = (id, opts, v) => `<select id="${id}">${opts.map((o) => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o || 'usual')}</option>`).join('')}</select>`;
    let html = '<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(420px,1fr))">';
    for (const lk of ls) {
      const L = byKey[lk];
      html += `<div class="card"><h3>${esc(L.room)} · lead ${esc(L.persona)}<span class="sp"></span><button class="btn sm" data-act="tplSave" data-lead="${esc(lk)}" data-tip="Save this team as a template you can start new teams from">Save as template</button><button class="btn sm" data-act="teamExport" data-lead="${esc(lk)}" data-name="${esc(L.room)}" data-tip="Save this team as a file to share: its purpose, routing words, instructions and specialists. No jobs, memory or paths go along.">Export</button></h3>` + (L.children || []).filter((c) => byKey[c]).map((c) => { const r = byKey[c]; return `<div class="rolerow"><div class="top"><b>${esc(r.name)}</b>${sel('m_' + c, ['', 'haiku', 'sonnet', 'opus'], r.model || '')}${sel('e_' + c, ['', 'low', 'medium', 'high', 'xhigh'], r.effort || '')}<button class="btn sm" data-act="saveRole" data-key="${esc(c)}" data-team="${esc(lk)}">Save</button>${r.createdInUi ? `<button class="btn sm danger" data-act="delRole" data-key="${esc(c)}">Remove</button>` : ''}</div><div class="hint">${esc(r.description)}${r.agentFile ? ' · instructions in ' + esc(r.agentFile) : ''}</div>${r.agentFile ? '' : `<details><summary>instructions</summary><textarea id="p_${esc(c)}" style="min-height:90px">${esc(r.prompt)}</textarea></details>`}</div>`; }).join('')
        + `<details style="margin-top:8px"><summary>+ Add a role</summary><div class="form" style="margin-top:8px"><input class="in" id="nr_name_${lk}" placeholder="Role name"><select id="nr_access_${lk}"><option value="readonly">reads only</option><option value="edit">can edit files</option><option value="web">reads + web</option></select><select id="nr_model_${lk}"><option>sonnet</option><option>haiku</option><option>opus</option></select><select id="nr_effort_${lk}"><option>medium</option><option>low</option><option>high</option><option>xhigh</option></select><input class="in full" id="nr_desc_${lk}" placeholder="One line: what they do"><textarea class="full" id="nr_prompt_${lk}" placeholder="Instructions"></textarea><button class="btn pri sm" data-act="addRole" data-team="${esc(lk)}">Add role</button></div></details></div>`;
    }
    html += `<div class="card"><h3>Projects</h3>${cfg.projects.map((p, i) => `<div class="rolerow"><div class="form"><input class="in" id="pj_name_${i}" value="${esc(p.name)}" placeholder="Name"><input class="in" id="pj_path_${i}" value="${esc(p.path)}" placeholder="Folder"><select id="pj_dep_${i}">${ls.map((k) => `<option value="${k}" ${k === p.department ? 'selected' : ''}>${esc(byKey[k].persona)} · ${esc(byKey[k].room)}</option>`).join('')}</select><select id="pj_eff_${i}">${['', 'medium', 'high', 'xhigh', 'max'].map((e) => `<option value="${e}" ${e === (p.leadEffort || '') ? 'selected' : ''}>${e ? 'lead effort ' + e : 'lead effort auto'}</option>`).join('')}</select><input class="in full" id="pj_desc_${i}" value="${esc(p.description || '')}" placeholder="Description"><input class="in full" id="pj_kw_${i}" value="${esc((p.keywords || []).join(', '))}" placeholder="Routing keywords, comma-separated"><input class="in full mono" id="pj_ver_${i}" value="${esc((Array.isArray(p.verify) ? p.verify : String(p.verify || '').split(/\n|;;/).map((c) => c.trim()).filter(Boolean)).join(' ;; '))}" placeholder="Checks before a job counts as done, e.g. npm test ;; npm run lint"><label class="chk pjsand" title="Jobs on this project run inside a Docker container that sees only this folder (Preferences → Agents &amp; teams → Sandbox)"><input type="checkbox" id="pj_sbx_${i}" ${p.sandbox ? 'checked' : ''}> Sandbox: run its jobs in Docker</label></div><a class="hint" data-act="delProj" data-i="${i}">remove</a></div>`).join('')}<div class="row"><button class="btn sm" data-act="addProj">+ Project</button><button class="btn pri sm" data-act="saveProj">Save projects</button></div></div>`;
    html += leadWizardHtml() + '</div>';
    $('#cfgBody').innerHTML = html;
  },
};

// The new-lead wizard (lib/lead-wizard.js): explain the purpose, get a full draft, review every field, create.
function leadWizardHtml() {
  const W = S.lw || {};
  const v = (k) => esc(W.draft ? W.draft[k] ?? '' : '');
  if (!W.draft) {
    if (!S.tpls) { S.tpls = 'loading'; api('GET', '/api/config/team/templates').then((l) => { S.tpls = l; S.cfgKey = null; dirty(); }).catch(() => { S.tpls = []; }); }
    const tpls = Array.isArray(S.tpls) ? S.tpls : [];
    const tplHtml = tpls.length ? `<div class="label" style="margin-top:4px">Start from a template</div><div class="tplgrid">${tpls.map((t) => `<div class="tplcard"><button class="lnk" data-act="lwTemplate" data-id="${esc(t.id)}"><b>${esc(t.title)}</b><span>${esc(t.blurb || '')}</span><span class="hint">${esc(t.persona)} + ${esc((t.roles || []).join(', '))}</span></button>${t.own ? `<button class="x" data-act="tplDel" data-id="${esc(t.id)}" title="Remove this template" aria-label="Remove template ${esc(t.title)}">×</button>` : ''}</div>`).join('')}</div><div class="hint" style="margin-top:6px">Got a team file from someone? <a data-act="teamImport">Import it</a>: it opens here for you to review before anything is created.</div><div class="label" style="margin-top:12px">Or describe your own</div>` : '<div class="hint">Got a team file from someone? <a data-act="teamImport">Import it</a>.</div>';
    return `<div class="card lwiz wide"><h3>${ic('teams')} New team lead</h3>${tplHtml}
      <div class="hint">Explain what this lead should look after, like you would to a new colleague. The office drafts the rest (name, routing, instructions, specialists) the way the built-in leads are set up; you review everything before it is created.</div>
      <textarea id="lw_purpose" class="full" style="min-height:96px;margin-top:8px" placeholder="e.g. Look after my home server: Docker containers, backups and the Raspberry Pi in ~/homelab. Keep things running, explain what changed, and never expose services to the internet.">${esc(W.purpose || '')}</textarea>
      <div class="form" style="margin-top:6px"><input class="in" id="lw_persona" placeholder="Lead's name (optional)" value="${esc(W.persona || '')}"><input class="in" id="lw_room" placeholder="Team name (optional)" value="${esc(W.room || '')}"><input class="in" id="lw_cwd" placeholder="Working folder, e.g. ~/homelab (optional)" value="${esc(W.cwd || '')}"></div>
      <div class="row" style="margin-top:8px"><button class="btn pri sm" data-act="lwDraft" ${W.busy ? 'disabled' : ''}>${W.busy ? 'Drafting… (about 15 s)' : 'Draft the lead'}</button><a class="hint" data-act="lwDraft" data-skip="1">or fill it in yourself</a></div></div>`;
  }
  const roles = W.draft.roles || [];
  return `<div class="card lwiz wide"><h3>${ic('teams')} New team lead · review</h3>
    <div class="hint">${esc(W.draft.note || (W.draft.drafted === 'model' ? 'Drafted from your description. Change anything, then create the lead.' : 'Fill in the fields, then create the lead.'))}</div>
    <div class="lwgrid">
      <label>Lead's name<input class="in" id="lw_d_persona" value="${v('persona')}"></label>
      <label>Team<input class="in" id="lw_d_room" value="${v('room')}"></label>
      <label>Working folder<input class="in" id="lw_d_cwd" value="${v('cwd')}"></label>
      <label>Files<select id="lw_d_access"><option value="edit" ${W.draft.access === 'edit' ? 'selected' : ''}>can edit files</option><option value="readonly" ${W.draft.access !== 'edit' ? 'selected' : ''}>reads only</option></select></label>
      <label>Model<select id="lw_d_model">${['opus', 'sonnet', 'haiku'].map((m) => `<option ${W.draft.model === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label>Effort<select id="lw_d_effort">${['medium', 'high', 'xhigh'].map((m) => `<option ${W.draft.effort === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="full">What the team owns <span class="hint">The dispatcher routes jobs with this; say what it does not own too</span><textarea id="lw_d_description" style="min-height:52px">${v('description')}</textarea></label>
      <label class="full">Routing keywords <span class="hint">a job that mentions one goes straight to this lead</span><input class="in" id="lw_d_keywords" value="${esc((W.draft.keywords || []).join(', '))}"></label>
      <label class="full">Instructions <span class="hint">the lead reads these at the start of every session; the office adds its own rules (never commit, report progress)</span><textarea id="lw_d_prompt" style="min-height:180px">${v('prompt')}</textarea></label>
    </div>
    <div class="label" style="margin-top:10px">Specialists the lead can hire</div>
    ${roles.map((r, i) => `<div class="form lwrole"><input class="in" id="lw_r_name_${i}" value="${esc(r.name)}" placeholder="Role"><select id="lw_r_access_${i}">${[['readonly', 'reads only'], ['edit', 'can edit files'], ['web', 'reads + web']].map(([k, l]) => `<option value="${k}" ${r.access === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input class="in full" id="lw_r_desc_${i}" value="${esc(r.description)}" placeholder="One line: what they do"><a class="hint" data-act="lwRoleDel" data-i="${i}">remove</a></div>`).join('') || '<div class="hint">None yet. The lead can still hire a custom specialist for a job.</div>'}
    <div class="row" style="margin-top:6px"><a class="hint" data-act="lwRoleAdd">+ Add a specialist</a></div>
    <div class="row" style="margin-top:12px"><button class="btn pri sm" data-act="lwCreate" ${W.busy ? 'disabled' : ''}>${W.busy ? 'Creating…' : `Create ${esc(W.draft.persona || 'the lead')}`}</button><button class="btn sm" data-act="lwBack">Back</button><span class="hint">The lead starts as a permanent process under the dispatcher, with its own library and message room.</span></div></div>`;
}
