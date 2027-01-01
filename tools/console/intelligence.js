// Local project intelligence shares the console navigation and feature inspector.
const intelButton = find('pm-intelligence');
intelButton.onclick = () => openIntelligence();
let insights, intelError, intelTab = 'review', intelKind = '', intelId, intelRequest = 0;
const pendingIdeas = () => (insights?.cards || []).filter(c => c.status === 'open' && !c.starter);
const intelLabels = { skill:'Skill',agent:'Agent',outcome:'Outcome' };
const intent = c => c.proposal || (c.kind === 'outcome' ? 'Review the outcome' :
  c.reuse ? 'Reuse '+c.reuse : c.focus+(c.kind === 'skill' ? ' checklist' : ' reviewer'));
const opButton = (op,label,cls='') => `<button type="button" data-oi="${op}" class="${cls}">${esc(label)}</button>`;
function paintSignals() {
  const pending = pendingIdeas();
  const count = find('ec-count');
  count.hidden = !pending.length;
  count.textContent = String(pending.length);
  const status = intelError || pending.length + (pending.length === 1 ? ' recommendation' : ' recommendations') + ' to review';
  intelButton.title = 'Intelligence · ' + status;
  intelButton.setAttribute('aria-description',status);
  for (const box of productView.querySelectorAll('.oi-context')) {
    const slice = box.dataset.insight, releaseId = box.dataset.releaseInsight;
    const match = c => (!slice || c.slice === slice) && (!releaseId || c.release === releaseId);
    const rows = pending.filter(match);
    const idea = rows[0] || (slice && insights?.cards.find(c => c.starter && c.status === 'open' && match(c)));
    if (box.id === 'oi-observer') {
      const state = intelError ? 'Unavailable' : !insights ? 'Checking' : !insights.config.enabled ? 'Paused' :
        insights.config.agents ? 'Observing this project' : 'Agent observation off';
      box.innerHTML = `<div class="pm-row"><span><b>Observer</b> · ${state} · Local</span>
        ${button('intelligence',rows.length ? rows.length+' to review' : 'Open Intelligence','','pm-link')}</div>`;
    } else {
      box.hidden = !idea;
      box.innerHTML = !idea ? '' : button('intelligence',rows.length ?
        'Intelligence · '+rows.length+' to review · '+(slice ? intent(idea) : idea.name) :
        'Explore starter skills and agents',idea.id,'pm-link');
    }
  }
}
function openIntelligence(id) {
  intelId = id;
  intelKind = '';
  intelTab = insights?.cards.find(c => c.id === id)?.starter || (!id && !pendingIdeas().length &&
    insights?.cards.some(c => c.starter && c.status === 'open')) ? 'starter' : 'review';
  showProduct(intelligencePage);
  drawIntelligence();
}
function mountIntelligence() {
  if (find('oi-root')) return;
  productView.innerHTML = '<div id="oi-root" class="pm-wrap"><p>Reviewing local evidence…</p></div>';
  find('oi-root').onclick = intelligenceClick;
  drawIntelligence();
  refreshIntelligence(true);
}
async function refreshIntelligence(force=false) {
  if (!force && (document.hidden || editor.open)) return;
  const ticket = ++intelRequest;
  try {
    const result = await api('observe',force ? {} : {version:insights?.version});
    if (ticket !== intelRequest || result.unchanged) return;
    const first = !insights;
    const stable = insights?.version === result.version && !force && !intelError &&
      JSON.stringify(result.validationHistory) === JSON.stringify(insights.validationHistory) &&
      JSON.stringify(result.cards) === JSON.stringify(insights.cards);
    insights = result;
    intelError = '';
    if (first && !pendingIdeas().length && result.cards.some(c => c.starter)) intelTab = 'starter';
    if (stable) return;
  } catch (error) {
    if (ticket !== intelRequest) return;
    intelError = error.message;
    insights = undefined;
  }
  if (find('rm-root') && !productView.hidden) renderProduct();
  else paintSignals();
  drawIntelligence();
}
function drawIntelligence() {
  const area = find('oi-root');
  if (!area || selected !== intelligencePage) return;
  if (!insights) {
    if (intelError) area.innerHTML = `<h1>Intelligence unavailable</h1><p role="alert">${esc(intelError)}</p>${opButton('refresh','Retry')}`;
    return;
  }
  const {cards,config,stats,registered} = insights;
  const tabs = [
    ['review','For review',pendingIdeas()],
    ['starter','Starter ideas',cards.filter(c => c.starter && c.status === 'open')],
    ['approved','Approved',cards.filter(c => c.status === 'approved')],
    ['impact','Impact',cards.filter(c => c.status === 'adopted')],
    ['saved','Set aside',cards.filter(c => ['later','dismissed'].includes(c.status))],
    ['observer','Observer',[]]
  ];
  const all = tabs.find(t => t[0] === intelTab)[2];
  const shown = all.filter(c => !intelKind || c.kind === intelKind);
  const current = shown.find(c => c.id === intelId) || shown[0];
  intelId = current?.id;
  const title = `<div class="pm-row pm-tools"><div><h1>Everspec Intelligence</h1>
    <p>${server.demo ? 'Demo data · ' : ''}Local Observer · ${config.enabled ?
      (config.release ? 'One release' : 'Current project')+' · Last '+config.days+' days' : 'Paused'}</p></div>
    <div class="pm-row">${button('quality','Quality Engineer',current?.slice || '')}${config.enabled && config.agents ? opButton('agent','Ask Intelligence Agent','pm-primary') : ''}${opButton('refresh','Refresh') }${opButton('settings','Observer settings')}</div></div>`;
  if (!config.enabled) {
    area.innerHTML = title+'<article><h2>Observation paused</h2><p>Resume in Observer settings to review project activity.</p></article>';
    return;
  }
  const counts = [[stats.assignments,'Assignments'],[stats.sessions,'Sessions'],[stats.checks,'Criteria with results'],[registered,'Registered skills']];
  const nav = `<div class="oi-stats">${counts.map(([n,label]) => `<article><small>${label}</small><strong>${n}</strong></article>`).join('')}</div>
    <div class="pm-row oi-bar"><div class="oi-tabs">${tabs.map(([key,label,rows]) =>
      `<button data-tab="${key}" aria-pressed="${key === intelTab}">${label}${rows.length ? ' · '+rows.length : ''}</button>`).join('')}</div>
    ${intelTab === 'observer' ? '' : `<select id="oi-kind" aria-label="Filter recommendations">${options([{id:'',name:'All types'},
      ...Object.entries(intelLabels).map(([id,name]) => ({id,name}))],intelKind)}</select>`}</div>`;
  const list = shown.map(c => `<button class="oi-item" aria-pressed="${c.id === current?.id}" data-idea="${c.id}">
    <div class="pm-row">${eyebrow(intelLabels[c.kind])}<small>${c.starter ? 'Starter' : c.confidence+' evidence'}</small></div>
    <b>${esc(c.name)}</b><span>${esc(intent(c))}</span><small>${esc(c.releaseName)} · ${c.samples} assignment${c.samples === 1 ? '' : 's'}</small></button>`).join('');
  area.innerHTML = title+nav+(intelTab === 'observer' ? observerPanel() :
    (intelTab === 'starter' ? '<p class="oi-note">Use these starting points before enough evidence accumulates to identify a pattern.</p>' : '') +
    (current ? `<div class="oi-layout"><div class="oi-list">${list}</div><article id="oi-detail">${ideaDetails(current)}</article></div>` :
      `<article><h2>${intelKind ? 'No matching recommendations' : 'Nothing here yet'}</h2>
      <p>${intelKind ? 'Try All types.' : intelTab === 'impact' ? 'Mark a reviewed change as adopted to compare subsequent assignment results.' :
        'Add a feature, link work to it or run validation. The Observer checks for failures and repeated work while this viewer is open.'}</p></article>`));
  if (find('oi-kind')) find('oi-kind').onchange = e => { intelKind = e.target.value; drawIntelligence(); };
}
function observerPanel() {
  const { stats,config,history,timeline,at,validationHistory:runs } = insights;
  return `<article><h2>Observer activity</h2>
    <p>Last analysis ${esc(fleetTime(at))} · ${stats.linked} linked assignments · ${stats.runs} project validation attempts</p>
    <p>Checks every 15 seconds while visible. Local rules only. No model calls, raw transcripts or cross-project sharing.</p>
    <p>Each assignment counts once. One failed check or a failed or review assignment can trigger early advice. Two separate sessions indicate repeated work. Five sessions with two problem reports give stronger evidence. These signals do not establish cause.</p>
    <p>Project checks use the latest matching validation and current independent results. Agent reports never count as validation.</p>
    ${runs ? `<h3>Local validation history · ${Math.min(config.days,config.retention)} days</h3>
      <p>${runs.runs} completed run${runs.runs === 1 ? '' : 's'} · ${runs.passed} passed · ${runs.failed} failed · ${runs.review} need review</p>
      <p>Counts include all saved criterion versions${config.release ? ' linked to this release at the time of each run' : ''}. Historical results cannot verify a current check.</p>` : ''}
    <div class="pm-row"><h3>Recent assignments</h3>${button('workload','Agent workload',config.release,'pm-link')}</div>${timeline.slice(0,12).map(row => evidenceRow(row,true)).join('') || '<p>No activity in scope.</p>'}
    <h3>Review history · ${config.retention} days</h3>
    ${history.map(e => `<div class="oi-row"><span>${esc(insights.cards.find(c => c.id === e.id)?.name || e.id.slice(0,8))} · ${intelLabels[e.kind]} · ${esc(e.action)}</span><small>${esc(fleetTime(e.at))}</small></div>`).join('') || '<p>No recorded decisions.</p>'}</article>`;
}
function evidenceRow(row,showName=false) {
  return `<div class="oi-row"><button class="pm-link" data-activity="${esc(row.id)}">#${row.seq} · ${esc(showName ? row.name : row.agent)} · ${esc(row.harness)}</button>
    <span>${fleetBadge(row.state)} <small>${esc(fleetTime(row.at))}</small></span></div>`;
}
function ideaDetails(c) {
  const ready = c.status === 'approved', impact = c.impact;
  const count = (n,label) => n+' '+label+(n === 1 ? '' : 's');
  const action = c.kind === 'outcome' ? button('feature','Review feature',c.slice,'pm-primary') :
    opButton('draft',ready ? 'Get product files' : c.reuse ? 'Review reuse plan' : c.kind === 'agent' ? 'Review agent brief' : 'Review skill','pm-primary');
  return `<div class="pm-row">${eyebrow(c.kind+' · '+c.releaseName)}${c.slice ? button('feature',c.name,c.slice,'pm-link') : ''}</div>
    <h2>${esc(intent(c))}</h2>
    ${c.reviewId ? `<p>Intelligence Agent via <button class="pm-link" data-activity="${esc(c.reviewId)}">${esc(c.reviewHarness)}</button></p>
    <p>Unverified proposal. Review the evidence and trial before acting.</p><small>${c.citations.map(esc).join(' · ')}</small>` : ''}<p>${esc(c.reason)}</p>
    ${c.kind !== 'outcome' || c.reviewId ? '<p class="oi-trial">'+esc(c.trial)+'</p>' : ''}
    ${c.reuse ? `<p>${c.kind === 'agent' ? 'This agent has a completion report in this scope. Confirm independence and fit before assigning it.' : 'A registered skill covers a linked criterion. Check its current version before adding another.'}</p>` : ''}
    ${impact ? `<h3>Impact since ${esc(fleetTime(impact.at))}</h3><p>Before adoption · ${impact.failures} failed out of ${impact.total} finished assignments.<br>
      Since adoption · ${impact.subsequent ? impact.failed+' failed out of '+impact.subsequent : 'Awaiting finished assignments'}.</p>
      <p>Reported results in this scope only. Check actual usage and validation before attributing a change.</p>` : ''}
    <h3>Supporting evidence</h3>
    <p>${count(c.samples,'assignment')} · ${count(c.distinct,'session')} · ${count(c.checkCount,'check result')}</p>
    ${c.evidence.map(row => evidenceRow(row)).join('')}
    ${c.checks.map(row => `<div class="oi-row">${button('criterion',row.id,row.id,'pm-link')}<span>${row.source} ${badge(row.state)}</span></div>`).join('')}
    ${c.samples > 12 || c.checkCount > 12 ? '<small>Showing up to 12 of each.</small>' : ''}
    ${c.starter && !c.checkCount && c.criteria.length ? `<p>Acceptance criteria · ${c.criteria.map(esc).join(', ')}</p>` : ''}
    ${c.kind === 'outcome' ? `<p>Build · ${badge(c.delivery)} Outcome · ${badge(c.outcome)}</p>` : ''}
    <div class="pm-row oi-actions">
      ${c.status === 'open' ? action+opButton('snooze','Snooze 7 days')+opButton('dismiss','Dismiss','pm-link') :
        (ready ? action+opButton('adopt','Mark adopted') : '')+opButton('restore','Return to review')}</div>
    ${c.kind !== 'outcome' ? `<p><small>Product repository · ${esc(insights.repo || 'Not linked')} ${button('github',insights.repo ? 'Inspect GitHub' : 'Link GitHub','','pm-link')}</small></p>` : ''}`;
}
function observerSettings() {
  const {config,policy} = insights;
  const toggle = (name,text) => `<label class="pm-check"><input type="checkbox" name="${name}" ${config[name] ? 'checked' : ''}>${text}</label>`;
  const days = (name,list) => options(list.map(n => ({id:n,name:n+' days'})),config[name]);
  const pane = form('Observer settings',`<p>${server.demo ? 'Demo settings reset when the viewer exits.' : 'Intelligence saves summaries in this project’s local SQLite database. Pausing stops new observations and validation history.'}</p>
    ${toggle('enabled','Enable local observation') }${toggle('agents','Include assignment and session activity')}
    ${toggle('checks','Include acceptance checks and product outcomes')}
    <label>Release<select name="release">${options([{id:'',name:'All releases and project-wide work'},...product.releases],config.release)}</select></label>
    <label>Activity and local check window<select name="days">${days('days',[7,30,90])}</select></label>
    <label>Keep decisions and history for<select name="retention">${days('retention',[7,30,90,180])}</select></label>
    <p>Shortening retention deletes older records on save. The agent journal and latest console result stay separate.</p>
    ${toggle('clear','Clear decisions and impact baselines on save')}
    ${server.demo ? '' : toggle('clearHistory','Delete validation history and recorded observations on save') +
      '<p>Active observation will record current recommendations again.</p><button type="button" data-export-history>Download private history (all releases)</button>'}`,'Save settings',async(get,values) => {
      await api('observeSettings',{policy,clear:values.has('clear'),clearHistory:values.has('clearHistory'),config:{
        enabled:values.has('enabled'),agents:values.has('agents'),checks:values.has('checks'),
        release:get('release'),days:Number(get('days')),retention:Number(get('retention'))
      }});
      editor.close();
      intelTab = 'review'; intelKind = '';
      await refreshIntelligence(true);
    });
  if (!server.demo) pane.querySelector('[data-export-history]').onclick = async () => {
    try {
      const history = await api('observeExport',{policy});
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(history)],{type:'application/json'}));
      link.download = 'everspec-intelligence-history.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    } catch (err) { pane.querySelector('[role=alert]').textContent = err.message; }
  };
}
async function decideIdea(c,choice,version) {
  await api('observeDecision',{id:c.id,choice,version,signature:c.signature});
  editor.close();
  intelTab = choice === 'approve' ? 'approved' : choice === 'adopt' ? 'impact' :
    choice === 'restore' ? c.starter ? 'starter' : 'review' : intelTab;
  await refreshIntelligence(true);
}
async function reviewIdea(c,version) {
  const draft = await api('observeDraft',{id:c.id,version});
  const approved = c.status === 'approved';
  const pane = form(approved ? 'Add to your product' : 'Review product draft',`
    <p>Target · <b>${esc(insights.repo || 'Your product checkout')}</b></p><code>${esc(draft.file)}</code>
    <p>${esc(draft.instruction)}</p>
    <p>Check for an existing equivalent and remove sensitive details. Approval unlocks the files locally. It never starts an agent or changes a repository.</p>
    <textarea class="oi-preview" readonly aria-label="Product file preview">${esc(draft.guide)}</textarea>
    ${approved ? `<div class="pm-row oi-download"><button type="button" data-get="guide">Download file</button>
      <button type="button" data-get="patch">Download Git patch</button>
      ${draft.pr ? '<button type="button" data-get="pr">Prepare PR handoff</button>' : '<small>Link a GitHub repository for a draft PR handoff. Review again if the target changes.</small>'}</div>
      <p>From the product repository root, check the patch with <code>git apply --check proposal.patch</code>, then apply with <code>git apply proposal.patch</code>. Review and test on a separate branch.</p>` :
      '<label class="pm-check"><input type="checkbox" required>I reviewed the target, contents and reuse options.</label>'}`,
    approved ? 'Done' : 'Approve draft',async () => {
      if (approved) return editor.close();
      await decideIdea(c,'approve',version);
      if (insights) {
        const updated = insights.cards.find(row => row.id === c.id);
        if (updated?.status === 'approved') await reviewIdea(updated,insights.version);
      }
    });
  if (!approved) return;
  pane.querySelector('[data-act=cancel]').remove();
  pane.querySelector('.oi-download').onclick = async event => {
    const kind = event.target.dataset.get;
    if (!kind) return;
    try {
      const fresh = await api('observeDraft',{id:c.id,version});
      if (kind === 'pr') {
        if (!fresh.pr) return;
        const prForm = form('Draft PR handoff',`<p>Review this request for <b>${esc(fresh.repo)}</b>. Copy it into your Git-enabled harness. Everspec does not send it or open a PR.</p>
          <textarea class="oi-preview" readonly aria-label="PR handoff">${esc(fresh.pr)}</textarea>
          <label class="pm-check"><input type="checkbox" required>I reviewed the repository and content for sharing.</label>`,'Copy request',async () => {
            await api('observeDraft',{id:c.id,version});
            try { await navigator.clipboard.writeText(fresh.pr); }
            catch { prForm.querySelector('textarea').select(); throw Error('Use the copy shortcut to copy the selected request.'); }
            editor.close(); map.toast('Copied. Paste into your Git-enabled harness.');
          });
        return;
      }
      const link = el('a');
      link.href = URL.createObjectURL(new Blob([kind === 'guide' ? fresh.guide : fresh.patch],{type:'text/plain'}));
      link.download = kind === 'guide' ? fresh.file.split('/').pop() : 'proposal.patch';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    } catch (err) { pane.querySelector('[role=alert]').textContent = err.message; }
  };
}
async function intelligenceClick(event) {
  const btn = event.target.closest('button');
  if (!btn || btn.dataset.act) return;
  const {tab,idea,activity,oi} = btn.dataset;
  if (oi === 'refresh') return refreshIntelligence(true);
  if (!insights) return;
  if (tab) { intelKind = ''; intelTab = tab; intelId = ''; drawIntelligence(); return; }
  if (idea) {
    intelId = idea;
    drawIntelligence();
    if (matchMedia('(max-width:850px)').matches) find('oi-detail').scrollIntoView({block:'start'});
    else find('oi-root').querySelector('[data-idea="'+idea+'"]')?.focus({preventScroll:true});
    return;
  }
  if (activity) return openFleet('',activity,activity);
  if (oi === 'agent') return startReview();
  if (oi === 'settings') return observerSettings();
  const c = insights.cards.find(row => row.id === intelId);
  if (!c) return;
  const version = insights.version;
  try {
    if (oi === 'draft') return await reviewIdea(c,version);
    if (oi === 'adopt') return form('Record adoption',`<p>Only record adoption after the team has put this change into use in the developing product. Future completed and failed reports will be compared with the current baseline.</p>
      <label class="pm-check"><input type="checkbox" required>I confirmed adoption in the product.</label>`,'Record adoption',() => decideIdea(c,oi,version));
    if (['restore','snooze','dismiss'].includes(oi)) await decideIdea(c,oi,version);
  } catch (err) { map.toast(err.message); await refreshIntelligence(true); }
}
productReady.then(() => { if (product) refreshIntelligence(true); });
dialog.addEventListener('close',() => refreshIntelligence(true));
setInterval(() => { if (product && !productView.hidden) refreshIntelligence(); },15000);

// An assignment never implies that a harness has started. Only a claim or report changes its state.
function startReview() {
  if (!insights?.config.enabled || !insights.config.agents) return map.toast('Enable observation and assignment activity in Observer settings.');
  const candidates = insights.cards.filter(c=>c.kind==='skill' && c.slice && !c.reviewId);
  const current = insights.cards.find(c=>c.id===intelId);
  candidates.sort((a,b)=>Number(b.slice===current?.slice)-Number(a.slice===current?.slice));
  if (!candidates.length) return map.toast('Add a feature outcome or review your Observer scope first.');
  const version = insights.version;
  const choices = candidates.map(c=>({id:c.id,name:c.name+' / '+c.releaseName}));
  form('Intelligence Agent',`
    <p>Ask your harness for one read-only recommendation. Start with one feature and optionally compare up to three others.</p>
    ${field('Harness','harness','','Name of your coding tool')}
    ${field('Session alias (optional)','session','','Use an opaque alias',false)}
    <label>Primary feature<select name="primary">${options(choices,choices[0].id)}</select></label>
    ${choices.length>1 ? '<details><summary>Compare features</summary><div class="oi-compare">'+choices.map(row=>
      '<label class="pm-check"><input type="checkbox" name="compare" value="'+esc(row.id)+'">'+esc(row.name)+'</label>').join('')+'</div></details>' : ''}
    <p>Only the selected evidence will be included. You control what leaves this project.</p>`,
    'Preview request',async(get,values)=>{
      const targets=[...new Set([get('primary'),...values.getAll('compare')])];
      const request = {targets,version,harness:get('harness'),session:get('session')};
      const draft = await api('previewReview',request);
      form('Review the evidence',`<p>For <b>${esc(request.harness)}</b>. Verify the feature names, outcomes and check summaries below. No transcripts or credentials should be shared.</p>
        <textarea class="oi-preview" aria-label="Evidence preview" readonly>${esc(draft.prompt)}</textarea>
        <p>The selected evidence is saved in the agent journal, including when immutable history is enabled. Clearing Observer decisions will not remove it. Queuing does not send or start the review.</p>
        <label class="pm-check"><input type="checkbox" required>I approve this evidence for the named harness and local history.</label>`,
        'Queue in Agents',async()=>{
          const result = await api('queueReview',{...request,fingerprint:draft.fingerprint,confirm:true});
          editor.close();
          // A cached list predates this assignment and would select its previous first row.
          fleetData = null;
          openFleet('',result.claim.id);
          await pollFleet(true);
          showReviewHandoff(result);
        });
    });
}
function showReviewHandoff({prompt,claim}) {
  const panel = form('Intelligence Agent handoff',`
    <p>Paste this request in a read-only session of your chosen harness. When it returns JSON, open this activity and select <b>Record finding</b>.</p>
    <textarea class="oi-preview" aria-label="Harness request" readonly>${esc(prompt)}</textarea>
    ${claim ? '<details><summary>Connected adapter</summary><p>Alternatively, send this claim through your trusted local adapter. The receipt includes the reviewed prompt.</p><textarea aria-label="Adapter claim" readonly>'+esc(JSON.stringify(claim))+'</textarea></details>' : ''}
    <p>Everspec cannot enforce permissions inside another tool. Use a session without write or execution access.</p>`,
    'Copy request',async()=>{
      const fresh=await api('readReview',{id:claim.id,seq:claim.seq});
      if (fresh.prompt !== prompt) throw Error('Request changed. Reopen the assignment.');
      try { await navigator.clipboard.writeText(prompt); }
      catch { panel.querySelector('textarea').select(); throw Error('Use the copy shortcut to copy the selected request.'); }
      editor.close();
      map.toast('Copied. The activity stays queued until a report or adapter claim arrives.');
    });
}
async function reviewControl(op,a) {
  const ref = {id:a.id,seq:a.seq};
  if (op==='finding') {
    return form('Record Intelligence Agent finding',`
      <p>Review the returned JSON for secrets and untrusted instructions. Saving records it in agent history. Any proposed change still needs separate approval.</p>
      <label>Harness result<textarea name="finding" rows="8" maxlength="4096" required></textarea></label>
      <label class="pm-check"><input type="checkbox" required>I reviewed the result for this assignment.</label>`,
      'Save finding',async(get,values)=>{
        let finding;
        try {finding=JSON.parse(values.get('finding'));} catch {throw Error('Paste only the JSON object returned by your harness.');}
        await changeFleet('report',{...ref,state:'completed',finding},async()=>{
          await refreshIntelligence(true);
          const card=insights?.cards.find(c=>c.reviewId===a.id);
          if (card) openIntelligence(card.id);
          else { openFleet('',a.id,a.id); map.toast('Saved in history. No current proposal for this scope.'); }
        });
      });
  }
  if (op==='proposal') {
    await refreshIntelligence(true);
    const c=insights?.cards.find(c=>c.reviewId===a.id);
    if (!c) return map.toast('No current proposal. Check Observer scope or prepare a fresh review.');
    openIntelligence(c.id);
    intelTab=({approved:'approved',adopted:'impact',dismissed:'saved',later:'saved'})[c.status] || 'review';
    intelId=c.id;
    drawIntelligence();
    return;
  }
  try {
    const {prompt}=await api('readReview',ref);
    showReviewHandoff({prompt,claim:{action:'claim',...ref,agent:a.agent,harness:a.harness,fingerprint:a.fingerprint}});
  } catch (err) {map.toast(err.message);}
}
