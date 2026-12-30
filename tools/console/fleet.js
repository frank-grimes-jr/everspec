// Agent Command Center. The product navigation and feature links share this workspace.
const agentsButton = el('button','Agents','btn');
agentsButton.id = 'pm-agents';
agentsButton.title = 'Agent Command Center';
agentsButton.onclick = () => openFleet();
find('pm-architecture').before(agentsButton);
const fleetStates = {
  running:['Running','blue'], completed:['Completed','green'], failed:['Failed','red'],
  paused:['Paused','amber'], review:['Needs review','amber'], queued:['Queued','gray'], cancelled:['Cancelled','gray'],
};
const fleetBadge = state => `<span class="pm-badge ${fleetStates[state][1]}">${fleetStates[state][0]}</span>`;
const fleetTime = at => new Date(at).toLocaleString(undefined,{ month:'short', day:'numeric', hour:'numeric',minute:'2-digit',second:'2-digit' });
const assignmentAt = (item,seq) => Object.assign({},...item.events.filter(e => e.seq <= seq).map(e => e.assignment));
let fleetData, fleetScope, fleetState, fleetHarness, fleetQuery, fleetId, fleetEvent, fleetMode, fleetPage, fleetVersion = 0;

function openFleet(scope='',id='',query='') {
  fleetScope = scope;
  fleetState = fleetHarness = '';
  fleetQuery = query;
  fleetId = id;
  fleetMode = 'activities';
  fleetPage = fleetEvent = 0;
  showProduct(agentsPage);
  if (fleetData) drawFleet();
}
function mountFleet() {
  if (find('af-workspace')) return;
  productView.innerHTML = `<div class="pm-wrap" id="af-workspace">
    <div class="pm-row pm-tools"><div><h1>Agent Command Center</h1><p id="af-caption">Opening project history…</p></div>
    <div class="pm-row"><button id="af-review">Ask Intelligence Agent</button><button id="af-audit" disabled>History</button><button id="af-add" class="pm-primary" disabled>+ Track activity</button></div></div>
    <div id="oi-observer" class="oi-context"></div>
    <div id="af-error" role="alert"></div><div id="af-body" hidden>
    <div id="af-stats"></div>
    <div class="pm-row af-tools"><div class="pm-row af-tabs"><button data-mode="activities">Activities</button><button data-mode="events">Event viewer</button></div>
    <div class="pm-row af-controls"><input type="search" id="af-search" aria-label="Search agent history" placeholder="Search agent, session, activity…">
    <select id="af-harness" aria-label="Filter by harness"></select><select id="af-scope" aria-label="Filter by feature"></select></div></div>
    <div class="af-layout"><article id="af-list"></article><article id="af-inspector"></article></div></div></div>`;
  paintSignals();
  find('af-search').oninput = e => { fleetQuery = e.target.value; fleetPage = 0; drawFleet(); };
  find('af-harness').onchange = e => { fleetHarness = e.target.value; fleetPage = 0; drawFleet(); };
  find('af-scope').onchange = e => { fleetScope = e.target.value; fleetPage = 0; drawFleet(); };
  find('af-review').onclick = startReview;
  find('af-add').onclick = () => assignActivity(fleetScope);
  find('af-audit').onclick = async () => {
    if (await pollFleet(true) && !editor.open) auditHistory();
  };
  find('af-workspace').onclick = fleetClick;
  pollFleet(true);
}
let explicitFleetReads = 0;
async function pollFleet(force=false) {
  // Never let the background timer invalidate an explicit history or handoff read.
  if (productView.hidden || selected !== agentsPage || (!force && (document.hidden || explicitFleetReads))) return;
  if (force) explicitFleetReads++;
  const version = ++fleetVersion;
  try {
    const next = await api('fleet',force ? {} : { head:fleetData?.head, runner:fleetData?.runner });
    if (version !== fleetVersion || !find('af-body')) return;
    if (!next.unchanged) {
      fleetData = next;
      drawFleet();
    }
    return true;
  } catch (err) {
    if (version !== fleetVersion || !find('af-body')) return;
    fleetData = null;
    find('af-body').hidden = true;
    find('af-audit').disabled = find('af-add').disabled = true;
    find('af-caption').textContent = 'History unavailable';
    find('af-error').textContent = err.message;
  } finally {
    if (force) explicitFleetReads--;
  }
}
setInterval(() => pollFleet(),4000);
const scopeOptions = current => options((product?.slices || []).map(s => ({
  id:s.id, name:feature(s).name + ' · ' + release(s).name,
})),current);
function drawFleet() {
  if (!find('af-body') || !fleetData) return;
  const { activities, seal, count } = fleetData;
  const harnesses = [...new Set(activities.map(a => a.harness))].sort();
  find('af-error').textContent = '';
  find('af-body').hidden = false;
  find('af-audit').disabled = find('af-add').disabled = false;
  find('af-audit').textContent = seal ? 'Immutable history' : 'History · ' + count;
  const agents = new Set(activities.map(a => JSON.stringify([a.harness,a.agent]))).size;
  find('af-caption').textContent = (server.demo ? 'Demo data · ' : '') + agents + (agents === 1 ? ' agent' : ' agents') +
    ' across ' + harnesses.length + (harnesses.length === 1 ? ' harness' : ' harnesses') + ' · Refreshes every 4s';
  find('af-harness').innerHTML = '<option value="">All harnesses</option>' + options(harnesses.map(id => ({id,name:id})),fleetHarness);
  find('af-scope').innerHTML = '<option value="">All features</option>' + scopeOptions(fleetScope);
  find('af-search').value = fleetQuery;
  for (const tab of productView.querySelectorAll('[data-mode]')) tab.setAttribute('aria-pressed',tab.dataset.mode === fleetMode);
  const history = fleetMode === 'events';
  const rows = [];
  const query = fleetQuery.trim().toLowerCase();
  for (const a of activities) {
    if ((fleetHarness && a.harness !== fleetHarness) || (fleetScope && a.slice !== fleetScope)) continue;
    const scope = product?.slices.find(s => s.id === a.slice);
    let assignment = {};
    for (const e of history ? a.events : [a.events.at(-1)]) {
      if (history && e.assignment) assignment = { ...assignment,...e.assignment };
      const snapshot = history ? { ...a,...assignment } : a;
      const terms = [a.id,snapshot.agent,a.title,a.harness,snapshot.session,snapshot.instruction,snapshot.outcome,scope && feature(scope).name].join(' ').toLowerCase();
      if (query && !terms.includes(query) && ![e.detail,e.reason,e.kind,e.digest,e.seq].join(' ').toLowerCase().includes(query)) continue;
      rows.push({ a:snapshot,e });
    }
  }
  rows.sort((x,y) => y.e.seq-x.e.seq);
  const stats = [['',['All ' + fleetMode,'gray']],...Object.entries(fleetStates)];
  find('af-stats').innerHTML = stats.map(([state,[label,color]]) => {
    const n = state ? rows.filter(({e}) => e.state === state).length : rows.length;
    return `<button class="${color}" data-state="${state}" aria-pressed="${fleetState === state}"><small>${label}</small><strong>${n}</strong>
      <span><i style="width:${100*n/(rows.length || 1)}%"></i></span></button>`;
  }).join('');
  const matching = rows.filter(({e}) => !fleetState || e.state === fleetState);
  const size = 15;
  fleetPage = Math.min(fleetPage,Math.max(0,Math.ceil(matching.length/size)-1));
  const pageRows = matching.slice(fleetPage*size,(fleetPage+1)*size);
  const current = pageRows.find(({a,e}) => a.id === fleetId && (!history || e.seq === fleetEvent)) || pageRows[0];
  fleetId = current?.a.id;
  fleetEvent = current?.e.seq;
  find('af-list').innerHTML = pageRows.length ? `<div class="af-grid af-head"><small>${history ? 'Event' : 'Activity'}</small><small>Agent / Harness</small><small>Status</small><small>Updated</small></div>
    ${pageRows.map(({a,e}) => `<button class="af-grid af-row" data-event="${e.seq}" aria-pressed="${e.seq === fleetEvent}">
    <span><b>${history ? '#' + e.seq + ' · ' : ''}${esc(a.title)}</b><small>${esc(e.kind === 'rollback' ? 'Rollback · ' + e.reason : e.detail)}</small></span>
    <span>${esc(a.agent)}<small>${esc(a.harness)}</small></span>
    <span>${fleetBadge(e.state)}${e.request ? '<small>Pending · ' + esc(e.request) + '</small>' : ''}</span>
    <small>${esc(fleetTime(e.at))}</small></button>`).join('')}
    ${matching.length > size ? `<div class="pm-row af-pages"><button data-page="-1" ${fleetPage ? '' : 'disabled'}>Previous</button>
      ${fleetPage+1} / ${Math.ceil(matching.length/size)}<button data-page="1" ${(fleetPage+1)*size >= matching.length ? 'disabled' : ''}>Next</button></div>` : ''}` :
    `<div class="af-empty"><h2>${activities.length ? 'No matches' : 'No agent activity yet'}</h2><p>${activities.length ?
      'Try another state, search or harness.' : 'Choose Track activity to log an assignment, connect a local adapter for live reports, or run Validate to record a check.'}</p>
      ${activities.length ? '<button data-op="clear">Clear filters</button>' : ''}</div>`;
  find('af-inspector').hidden = !current;
  find('af-inspector').innerHTML = current ? inspectActivity(current.a,current.e) : '';
  find('af-list').classList.toggle('af-wide',!current);
}
function inspectActivity(a,e) {
  const scope = product?.slices.find(s => s.id === a.slice);
  const manual = a.source === 'operator', local = a.source === 'runner', latest = e.seq === a.seq;
  const ended = ['completed','failed','cancelled'].includes(a.state);
  const control = (op,label) => `<button data-op="${op}">${label}</button>`;
  let controls = '';
  if (latest && !ended) {
    if (manual) {
      controls = control('report','Record update');
      if (a.state === 'queued' && !a.fingerprint) controls += control('revise','Edit assignment');
    }
    else if (local && fleetData.runner !== a.id) controls = a.state === 'review' ? '' : '<small>No live runner in this viewer.</small>';
    else if (!a.request) {
      if (a.state === 'running') controls = control('pause',local ? 'Pause' : 'Request pause');
      if (['paused','review'].includes(a.state)) controls = control('resume',local ? 'Resume' : 'Request resume');
      controls += control('cancel',local ? 'Stop' : 'Request cancellation');
    }
  }
  if (latest && a.review && manual && !ended && a.state !== 'paused') {
    controls = (['queued','running'].includes(a.state) ? control('handoff','View request') : '') +
      control('finding','Record finding') + controls;
  }
  if (latest && a.finding && a.finding.kind !== 'none') controls += control('proposal','View recommendation');
  if (latest && a.quality) {
    controls += button('quality','Quality plan',a.slice);
    if (manual && !ended && a.state!=='paused') {
      if (a.state!=='review') controls += control('qualityRequest','View request');
      controls += control('evaluation','Record evaluation');
    }
  }
  return `<div class="pm-row">${eyebrow(latest ? 'Activity details' : 'Historical event #' + e.seq)}${fleetBadge(e.state)}</div>
    <h2>${esc(a.title)}</h2><p>${esc(e.detail)}</p>
    ${e.request && e.kind === 'report' ? `<p class="af-pending">Pending ${esc(e.request)} · ${latest ? 'Waiting for the adapter to confirm.' : 'Awaiting confirmation at this event.'}</p>` : ''}
    <div class="pm-row af-actions">${controls}</div>
    ${a.quality ? '<details><summary>Approved plan</summary><pre class="qe-record">'+esc(JSON.stringify(JSON.parse(a.quality).plan,null,2))+'</pre></details>' : ''}
    ${e.evaluation ? '<details><summary>Evaluation evidence</summary><pre class="qe-record">'+esc(JSON.stringify(e.evaluation,null,2))+'</pre></details>' : ''}
    ${a.review ? '<details><summary>Reviewed evidence</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(JSON.stringify(JSON.parse(a.review).map(({stamp,ticket,...d})=>d),null,2))+'</pre></details>' : ''}
    ${e.finding ? '<h3>'+esc(e.finding.title)+'</h3><p>'+esc(e.finding.reason)+'</p><p>'+esc(e.finding.trial)+'</p><small>Evidence '+esc(e.finding.evidence.join(', '))+'</small>' : ''}
    <dl><dt>Agent</dt><dd>${esc(a.agent)} · ${esc(a.harness)}</dd>
    <dt>Source</dt><dd>${manual ? 'Manual tracking' : local ? 'Local validation' : 'Harness adapter'}</dd>
    <dt>Session</dt><dd><button class="pm-link" data-op="session">${esc(a.session)}</button></dd>
    ${scope ? `<dt>Feature</dt><dd>${button('feature',feature(scope).name + ' · ' + release(scope).name,scope.id,'pm-link')}</dd>` : ''}
    <dt>Instructions</dt><dd>${esc(a.instruction)}</dd>
    <dt>Assigned outcome</dt><dd>${esc(a.outcome)}</dd></dl>
    <details><summary>Correlation IDs</summary><p>Activity · ${esc(a.id)}</p><p>Event · ${e.seq}</p>${a.slice ? '<p>Feature scope · ' + esc(a.slice) + '</p>' : ''}
    ${a.fingerprint ? '<p>Handoff SHA-256 · ' + esc(a.fingerprint) + '</p>' : ''}<p>Event SHA-256 · ${esc(e.digest)}</p></details>
    <h3>Activity timeline</h3>
    <ol>${a.events.slice().reverse().map(t => `<li class="${fleetStates[t.state][1]}" ${t.seq === e.seq ? 'aria-current="true"' : ''}>
      <small>#${t.seq} · ${esc(fleetTime(t.at))} · ${esc(t.source)}</small><b>${t.kind === 'rollback' ? 'Rolled back to #' + esc(t.target) + ' · ' : ''}${fleetStates[t.state][0]}</b>
      <p>${esc(t.detail)}</p>${t.reason ? '<p>Reason · ' + esc(t.reason) + '</p>' : ''}
      ${manual && latest && t.seq < a.seq && !((a.review || a.quality) && t.kind === 'rollback') ? `<button class="pm-link" data-restore="${t.seq}">Roll back to this event</button>` : ''}</li>`).join('')}</ol>`;
}

async function changeFleet(action, data, onSuccess) {
  const result = await api(action,data);
  fleetVersion++;
  fleetData = result;
  refreshIntelligence(true);
  if (editor.open) editor.close();
  if (onSuccess) return onSuccess(result);
  openFleet('',result.activities[0]?.id);
}
function fleetClick(event) {
  const btn = event.target.closest('button');
  if (!btn) return;
  const { state,mode,page,event:seq,op,restore } = btn.dataset;
  if (state !== undefined || mode) {
    fleetMode = mode || fleetMode;
    fleetState = state || '';
    fleetPage = 0;
  } else if (page) fleetPage += Number(page);
  else if (seq) {
    fleetEvent = Number(seq);
    fleetId = fleetData.activities.find(a => a.events.some(e => e.seq === fleetEvent)).id;
  } else if (op === 'clear') return openFleet();
  else if (op || restore) {
    const a = fleetData.activities.find(a => a.id === fleetId);
    const ref = { id:a.id,seq:a.seq };
    if (['handoff','finding','proposal'].includes(op)) return reviewControl(op,a);
    if (['qualityRequest','evaluation'].includes(op)) return qualityControl(op,a);
    if (op === 'session') {
      fleetQuery = assignmentAt(a,fleetEvent).session;
      fleetPage = 0;
      fleetState = fleetScope = fleetHarness = '';
    } else if (restore) {
      const target = a.events.find(e => e.seq === Number(restore));
      const prior = assignmentAt(a,target.seq);
      return form('Roll back activity',`<p>${esc(a.title)} · ${fleetStates[a.state][0]} → ${fleetStates[target.state][0]}</p>
        <p>Restore event #${target.seq} from ${esc(fleetTime(target.at))}. All events remain. External jobs, files and commits stay unchanged.</p>
        <p>Agent · ${esc(prior.agent)}</p><p>Instructions · ${esc(prior.instruction)}</p><p>Outcome · ${esc(prior.outcome)}</p>
        <p>${esc(target.detail)}</p>${field('Reason','reason','','',true,true)}`,'Roll back',get =>
        changeFleet('rollback',{ ...ref,target:target.seq,reason:get('reason') }));
    } else if (op === 'revise') {
      return form('Edit queued assignment',field('Agent','agent',a.agent) +
        field('Instruction summary','instruction',a.instruction,'',true,true) +
        field('Assigned outcome','outcome',a.outcome,'',true,true),'Save revision',get =>
        changeFleet('revise',{ ...ref,agent:get('agent'),instruction:get('instruction'),outcome:get('outcome') }));
    } else if (op === 'report') {
      return form('Record agent update',`<p>${esc(a.title)} · ${esc(a.agent)}</p>
        <label>Reported state<select name="state">${options(Object.entries(fleetStates).filter(([id]) => id !== 'queued' && (!(a.review || a.quality) || id !== 'completed'))
          .map(([id,[name]]) => ({ id,name })),a.state)}</select></label>
        ${field('Description or result','detail','','What happened? Include evidence or a blocker.',true,true)}
        <p>Record a confirmed update here. This updates the local record only.</p>`,'Save update',get =>
        changeFleet('report',{ ...ref,state:get('state'),detail:get('detail') }));
    } else {
      const local = a.source === 'runner';
      return form(btn.textContent,`<p>${esc(a.title)} · ${esc(a.agent)}</p><p>${local ?
        'Pausing takes effect between checks. Stopping interrupts the run.' :
        'The current state stays visible until the adapter confirms the change. Check the harness directly if the request stays pending.'}</p>`,
        'Confirm',() => changeFleet(local ? 'runner' : 'request',{ ...ref,request:op }));
    }
  } else return;
  drawFleet();
  if (seq) {
    find('af-list').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    if (matchMedia('(max-width:850px)').matches) find('af-inspector').scrollIntoView({behavior:'instant'});
  }
}

function auditHistory() {
  const { count,head,seal } = fleetData;
  const pane = form('Agent history',`<p>${count} events · ${seal ? 'Immutable since event #' + seal.seq : 'Standard history'}</p>
    <p>${head ? 'The hash chain matches the local head. Keep this SHA-256 digest separately to compare later.' : 'No recorded events yet.'}</p>
    <code>${esc(head)}</code>
    <p>Immutable mode marks existing and future event files read-only. Everspec cannot turn it off. Rollbacks append a new event. A machine administrator can still replace local files.</p>
    ${server.demo ? '<p>Demo history lives only in memory. Sealing is available in saved projects.</p>' : ''}
    ${!seal && !server.demo ? '<label class="pm-check"><input type="checkbox" required> Enable permanently for this project</label>' : ''}`,
    'Enable immutable mode',() => changeFleet('seal',{ head },drawFleet));
  if (seal || server.demo) {
    pane.querySelector('.pm-primary').remove();
    pane.querySelector('[data-act=cancel]').textContent = 'Close';
    pane.onsubmit = event => event.preventDefault();
  }
}
function assignActivity(scope='',handoff) {
  const pane = form('Track agent activity',`<p>This saves a queued assignment. Send the instructions to your agent separately or have a connected adapter claim the work.</p>
    ${field('Activity','title',handoff?.title,'e.g. Check the save flow')}
    ${field('Agent','agent',handoff?.agent,'Agent name or ID')}
    ${field('Harness','harness',handoff?.harness,'Any provider or local tool')}
    ${field('Session reference (optional)','session','','Stored as a hash. Leave blank for a new session.',false)}
    <label>Feature<select name="slice"><option value="">Project-wide</option>${scopeOptions(scope)}</select></label>
    ${field('Instruction summary','instruction',handoff?.instruction,'Describe the task without prompt text or secrets.',true,true)}
    ${field('Assigned outcome','outcome','','What should change for the user?',true,true)}
    <p>Summaries are saved locally. Keep secrets and personal data out.${handoff ? ' Only a fingerprint of the request is saved with the summary.' : ''}</p>`,
    'Track activity',async (get,values) => {
      const data = Object.fromEntries(values);
      if (handoff) {
        data.slice = scope;
        const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(handoff.text));
        data.fingerprint = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
      }
      await changeFleet('assign',{ ...data,revision },result => {
        if (handoff) {
          find('es-build-copy-status').textContent = 'Tracked in Agents';
          handoff.button.disabled = true;
        } else openFleet('',result.activities[0].id);
      });
    });
  const { slice,outcome } = pane.elements;
  if (handoff) {
    slice.disabled = true;
    pane.elements.harness.readOnly = pane.elements.agent.readOnly = true;
  }
  const scopeChanged = () => {
    const s = product?.slices.find(s => s.id === slice.value);
    outcome.readOnly = !!s;
    outcome.value = s ? feature(s).outcome : '';
  };
  slice.onchange = scopeChanged;
  scopeChanged();
}
// The build dialog is lazy. Tracking is a deliberate opt-in separate from copy/save.
function trackHandoff(s) {
  const dialog = find('everspec-build');
  if (!dialog?.open || find('es-build-handoff').hidden || find('af-track')) return;
  const track = el('button','Track in Agents');
  track.id = 'af-track';
  find('es-build-copy').before(track);
  const refresh = () => { track.disabled = !find('es-build-request').value; };
  const handoff = find('es-build-handoff');
  handoff.addEventListener('input',refresh);
  handoff.addEventListener('change',refresh);
  refresh();
  track.onclick = () => {
    const qa = find('es-build-role').value === 'qa';
    assignActivity(s.id,{ title:((qa ? 'QA · ' : 'Build · ') + feature(s).name).slice(0,100),
      agent:find('es-build-agent').value.trim(), harness:find('es-build-harness').selectedOptions[0].text,
      instruction:((qa ? 'Review ' : 'Implement ') + s.scope).slice(0,500),
      text:find('es-build-request').value, button:track });
  };
  dialog.addEventListener('close',() => {
    track.remove();
    handoff.removeEventListener('input',refresh);
    handoff.removeEventListener('change',refresh);
  },{once:true});
}
