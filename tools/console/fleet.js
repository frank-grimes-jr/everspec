// Agent Command Center. The product navigation and feature links share this workspace.
find('pm-agents').onclick = () => openFleet();
const fleetStates = {
  running:['Running','blue'], completed:['Completed','green'], failed:['Failed','red'],
  paused:['Paused','amber'], review:['Needs review','amber'], queued:['Queued','gray'], cancelled:['Cancelled','gray'],
};
const fleetBadge = state => `<span class="pm-badge ${fleetStates[state][1]}">${fleetStates[state][0]}</span>`;
const fleetTime = at => new Date(at).toLocaleString(undefined,{ month:'short', day:'numeric', hour:'numeric',minute:'2-digit',second:'2-digit' });
const assignmentAt = (item,seq) => Object.assign({},...item.events.filter(e => e.seq <= seq).map(e => e.assignment));
let fleetData, fleetVersion = 0;
function activityControls(a,e) {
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
  return controls;
}

function activityEvidence(a,e) {
  return `${a.quality ? '<details><summary>Approved plan</summary><pre class="qe-record">'+esc(JSON.stringify(JSON.parse(a.quality).plan,null,2))+'</pre></details>' : ''}
    ${e.evaluation ? '<details><summary>Evaluation evidence</summary><pre class="qe-record">'+esc(JSON.stringify(e.evaluation,null,2))+'</pre></details>' : ''}
    ${a.review ? '<details><summary>Reviewed evidence</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(JSON.stringify(JSON.parse(a.review).map(({stamp,ticket,...d})=>d),null,2))+'</pre></details>' : ''}
    ${e.finding ? '<h3>'+esc(e.finding.title)+'</h3><p>'+esc(e.finding.reason)+'</p><p>'+esc(e.finding.trial)+'</p><small>Evidence '+esc(e.finding.evidence.join(', '))+'</small>' : ''}
`;
}

function activityTimeline(a,e) {
  const manual = a.source==='operator', latest = e.seq===a.seq;
  return `<details><summary>Correlation IDs</summary><p>Activity · ${esc(a.id)}</p><p>Event · ${e.seq}</p>${a.slice ? '<p>Feature scope · ' + esc(a.slice) + '</p>' : ''}
    ${a.release ? '<p>Release · ' + esc(a.release) + '</p>' : ''}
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
  acceptFleet(result);
  refreshIntelligence(true);
  if (editor.open) editor.close();
  if (onSuccess) return onSuccess(result);
  agentCenter.updated(result.activities[0]?.id);
}
function activityControl(btn,a) {
    const {op,restore} = btn.dataset;
    const ref = { id:a.id,seq:a.seq };
    if (['handoff','finding','proposal'].includes(op)) return reviewControl(op,a);
    if (['qualityRequest','evaluation'].includes(op)) return qualityControl(op,a);
    if (restore) {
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
function assignActivity(scope='',handoff,phase='',releaseId='') {
  const selectedRelease=product.slices.find(s=>s.id===scope)?.release || releaseId;
  const pane = form('Track agent activity',`<p>This saves a queued assignment. Send the instructions to your agent separately or have a connected adapter claim the work.</p>
    ${field('Activity','title',handoff?.title,'e.g. Check the save flow')}
    ${field('Agent','agent',handoff?.agent,'Agent name or ID')}
    ${field('Harness','harness',handoff?.harness,'Any provider or local tool')}
    ${field('Session reference (optional)','session','','Stored as a hash. Leave blank for a new session.',false)}
    <label>Release<select name="release"><option value="">Project-wide</option>${options(product.releases,selectedRelease)}</select></label>
    <label>Feature<select name="slice"></select></label>
    <label>Phase<select name="phase"><option value="">Unassigned</option>${options(agentCenter.phases.map(id=>({id,name:id})),handoff?.phase || phase)}</select></label>
    ${handoff?'':'<div id="af-match"></div>'}
    ${field('Instruction summary','instruction',handoff?.instruction,'Describe the task without prompt text or secrets.',true,true)}
    ${field('Assigned outcome','outcome','','What should change for the user?',true,true)}
    <p>Summaries are saved locally. Keep secrets and personal data out.${handoff ? ' Only a fingerprint of the request is saved with the summary.' : ''}</p>`,
    'Track activity',async (get,values) => {
      const data = Object.fromEntries(values);
      if (handoff) {
        data.slice = scope;
        data.phase = handoff.phase;
        const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(handoff.text));
        data.fingerprint = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
      }
      if (data.slice) delete data.release;
      await changeFleet('assign',{ ...data,revision },result => {
        if (handoff) {
          find('es-build-copy-status').textContent = 'Tracked in Agents';
          handoff.button.disabled = true;
        } else openFleet('',result.activities[0].id);
      });
    });
  const { slice,outcome } = pane.elements;
  const releaseSelect=pane.elements.release;
  function populate() {
    const scopes=product.slices.filter(s=>s.release===releaseSelect.value);
    slice.innerHTML=`<option value="">${releaseSelect.value?'Entire release':'Project-wide'}</option>`+
      options(scopes.map(s=>({id:s.id,name:feature(s).name})),scope);
    slice.parentElement.hidden=!scopes.length;
  }
  populate();
  if (handoff) {
    slice.disabled = pane.elements.phase.disabled = releaseSelect.disabled = true;
    pane.elements.harness.readOnly = pane.elements.agent.readOnly = true;
  }
  const scopeChanged = () => {
    const s = product?.slices.find(s => s.id === slice.value);
    outcome.readOnly = !!s;
    outcome.value = s ? feature(s).outcome : product.releases.find(r=>r.id===releaseSelect.value)?.goal || '';
  };
  if (!handoff) agentCenter.match(pane);
  slice.onchange = scopeChanged;
  releaseSelect.onchange=()=>{populate();slice.dispatchEvent(new Event('change'));};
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
    assignActivity(s.id,{ phase:qa?'Validate':'Build', title:((qa ? 'QA · ' : 'Build · ') + feature(s).name).slice(0,100),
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
