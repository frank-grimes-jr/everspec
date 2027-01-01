// Quality is an explicit, project-local Intelligence view, independent of Observer polling.
let qualityVersion = 0, qualitySelection, qualityRelease;
const qualityMode = {standard:'Without AI',ai:'AI outputs',autonomous:'AI with actions'};
const caseNames = {journey:'User journey',negative:'Failure and recovery',release:'Release objective',
  reference:'Reference scenario',integration:'Dependencies',exposure:'User exposure',access:'Data access',
  recovery:'Recovery rehearsal',recurrence:'Regression',grounding:'Grounding',uncertainty:'Uncertainty',
  authority:'Action boundaries',control:'Known defect'};
const qualityBadge = status => `<span class="pm-badge ${status==='Blocked'?'red':status==='Ready for review'?'green':'amber'}">${esc(status)}</span>`;
const qualityAction = (op,title,cls='') => `<button class="${cls}" data-qe="${op}">${esc(title)}</button>`;
async function openQuality(id='',releaseId='') {
  const ticket = ++qualityVersion;
  showProduct(qualityPage);
  productView.innerHTML = '<div class="pm-wrap" id="qe-root"><p>Checking feature evidence…</p></div>';
  const area = find('qe-root');
  try {
    await productReady;
    const scope = product.slices.find(s=>s.id===id);
    const data = await api('quality',{release:releaseId || scope?.release || qualityRelease});
    if (selected!==qualityPage || ticket!==qualityVersion) return;
    if (data.revision!==revision) throw Error('The product plan changed in another tab. Reload to review the latest plan.');
    qualityRelease = data.release;
    const choose = data.rows.find(r=>r.plan.slice===id) || data.rows.find(r=>r.report.status===data.status) || data.rows[0];
    qualitySelection = choose?.plan.slice;
    const release = product.releases.find(r=>r.id===data.release);
    area.innerHTML = `<div class="pm-row pm-tools"><div>${button('intelligence','‹ Intelligence','','pm-link')}
      <h1>Quality Engineer</h1><p>${server.demo?'Demo · ':''}Release recommendation · ${qualityBadge(data.status)}</p></div>
      <div class="pm-row">${qualityAction('refresh','Refresh')}${button('validate','Validate')}</div></div>
      <div class="pm-row qe-heading"><select aria-label="Quality release" id="qe-release">${options(product.releases,data.release)}</select>
      <button class="pm-link" data-qe="agents">Validation assignments</button>
      <small>${esc(release.type)} · ${data.rows.length} feature${data.rows.length===1?'':'s'} · Advisory only</small></div>
      ${!choose?'<article><h2>No features yet</h2><p>Add a feature to generate its first test plan.</p>'+button('focus','View release',data.release,'pm-link')+'</article>':
        `<div class="oi-layout"><div class="oi-list">${data.rows.map(({plan,report})=>
          `<button class="oi-item" aria-pressed="${plan.slice===qualitySelection}" data-act="quality" data-id="${esc(plan.slice)}">
          <small>${esc(plan.risk)} risk · ${qualityMode[plan.settings.mode]}</small><b>${esc(plan.feature)}</b>${qualityBadge(report.status)}</button>`).join('')}</div>
          <article id="qe-detail">${qualityDetails(choose)}</article></div>`}`;
    find('qe-release').onchange = e=>openQuality('',e.target.value);
    area.onclick = event=>{
      const b = event.target.closest('button');
      if (!b) return;
      if (b.dataset.run) return openFleet('',b.dataset.run);
      if (b.dataset.qe==='refresh') return openQuality(qualitySelection);
      if (b.dataset.qe==='agents') return agentCenter.open({release:data.release,phase:'Validate',range:'all'});
      if (b.dataset.qe==='configure') return configureQuality(choose.plan);
      if (b.dataset.qe==='evaluate') return requestQuality(choose);
    };
  } catch (err) {
    area.innerHTML = `<p role="alert">${esc(err.message)}</p>${button('quality','Refresh',id)}`;
  }
}
function qualityDetails({plan:p,report:r}) {
  const link = (id,title) => `<button class="pm-link" data-run="${esc(id)}">${title}</button>`;
  const messages = [...r.blockers,...r.gaps];
  return `<div class="pm-row">${eyebrow(p.risk+' risk · '+qualityMode[p.settings.mode])}${button('feature','Open feature',p.slice,'pm-link')}</div>
    <h2>${esc(p.feature)}</h2><p>${esc(p.outcome)}</p>
    <div class="qe-next">${qualityBadge(r.status)}
      ${messages.map(m=>`<p>${esc(m)}</p>`).join('') || '<p>Route this evidence to the release owner for approval.</p>'}
      ${r.previous?link(r.previous,'Earlier plan · excluded from this assessment'):''}</div>
    <div class="pm-row">${server.demo?'':qualityAction('configure','Edit quality plan')}
      ${r.active?link(r.active,'View active assignment'):qualityAction('evaluate','Assign evaluation','pm-primary')}</div>
    <h3>Risk factors</h3><p>${p.risks.map(esc).join(' · ')}</p>
    <h3>Acceptance criteria</h3>
    ${p.evidence.map(e=>`<div class="oi-row qe-criterion">${button('criterion',e.title,e.id,'pm-link')}
      <small>Independent · ${esc(e.independent)} &nbsp; Local · ${esc(e.local)}</small></div>`).join('') || '<p>No criteria linked.</p>'}
    <h3>Evaluation plan · ${p.cases.length} scenarios</h3>
    <p>2 meets the target, 1 partially meets it, 0 fails. A missing observation needs review. Every trial counts.</p>
    ${r.run?`<div class="oi-row">${link(r.run,'View evaluation in Agents')}${badge(r.result)}</div>`:''}
    ${p.cases.map(c=>{
      const grade = r.grades?.find(g=>g.id===c.id);
      return `<div class="qe-case"><div class="pm-row"><b>${caseNames[c.id]}</b><small>${grade?'Scores · '+grade.scores.map(s=>s??'Unknown').join(' / '):c.trials+' trial'+(c.trials===1?'':'s')}</small></div>
        <p>${esc(c.task)}</p>${c.id==='reference'?`<small>Input · ${esc(p.settings.scenario)}</small><small>Expected · ${esc(p.settings.expected)}</small>`:''}
        ${grade?.observations?`<small>Exact comparison · ${grade.observations.map(v=>esc(v??'Missing')).join(' / ')}</small>`:''}
        ${grade?`<small>Reported · ${esc(grade.evidence)}</small>`:''}</div>`;
    }).join('')}
    <h3>Product outcome · ${badge(r.observed)}</h3><p>${esc(p.measure || 'No measure recorded.')}</p>
    <small>Unmeasured outcomes can be checked after release. A harness report cannot verify the build or authorize a release.</small>`;
}
function configureQuality(plan) {
  const s = plan.settings;
  const toggle = (key,label)=>`<label class="pm-check"><input type="checkbox" name="${key}" ${s[key]?'checked':''}>${label}</label>`;
  form('Edit quality plan',`<p>${esc(plan.feature)} · ${esc(plan.release)}. Changes apply to this release and may invalidate an earlier evaluation.</p>
    <label>Product behavior<select name="mode">${options(Object.entries(qualityMode).map(([id,name])=>({id,name})),s.mode)}</select></label>
    ${select('Business impact','impact',['Low','Moderate','High','Critical'],s.impact)}
    ${toggle('exposed','Broad user exposure')}${toggle('sensitive','Sensitive data or restricted access')}${toggle('irreversible','Difficult to reverse')}
    <p>Use synthetic data only. Include a reference for AI outputs. Automated risk flags still apply.</p>
    ${field('Scenario or sample input','scenario',s.scenario,'A retry after a timeout',false,true)}
    ${field('Expected result or reference','expected',s.expected,'Exactly one assignment persists',false,true)}
    ${toggle('exact','Grade the reference by exact text match (up to 200 characters)')}`,
    'Save quality plan',async(get,values)=>{
      const draft = structuredClone(product);
      draft.slices.find(t=>t.id===plan.slice).quality = {
        mode:get('mode'),impact:get('impact'),exposed:values.has('exposed'),sensitive:values.has('sensitive'),
        irreversible:values.has('irreversible'),scenario:get('scenario'),expected:values.get('expected').trim(),exact:values.has('exact')
      };
      await persist(draft,qualityPage);
      await openQuality(plan.slice);
    });
  for (const box of editor.querySelectorAll('textarea')) box.maxLength=300;
}
function requestQuality({plan,stamp}) {
  form('Independent evaluation',`<p>${esc(plan.feature)} · ${plan.cases.length} scenarios. Choose a fresh reviewer session, separate from the builder.</p>
    ${field('Harness','harness','','Your local tool or provider') }${field('Session alias','session','','New opaque alias')}
    <p>Use only approved fixtures and evidence. Everspec does not grant access or run external tools.</p>`,
    'Preview assignment',async get=>{
      const req={slice:plan.slice,stamp,harness:get('harness'),session:get('session')};
      const draft=await api('previewQuality',req);
      form('Review quality assignment',`<p>For ${esc(req.harness)}. Check the full plan for sensitive data. Queuing saves this snapshot in agent history and sends nothing.</p>
        <textarea readonly class="oi-preview" aria-label="Quality preview">${esc(draft.prompt)}</textarea>
        <label class="pm-check"><input type="checkbox" required>I approve this evidence for the independent session and local history.</label>`,
        'Queue in Agents',async()=>{
          const result=await api('queueQuality',{...req,fingerprint:draft.fingerprint,confirm:true});
          editor.close();
          fleetData=null;
          openFleet('',result.claim.id);
          await pollFleet(true);
          qualityHandoff(result.prompt,result.claim);
        });
    });
}
function qualityHandoff(prompt,claim) {
  const pane=form('Quality Engineer handoff',`<p>Paste the request into the chosen review session. Use Record evaluation in Agents for the returned JSON.</p>
    <textarea class="oi-preview" aria-label="Quality request" readonly>${esc(prompt)}</textarea>
    <details><summary>Connected adapter</summary><textarea aria-label="Quality claim" readonly>${esc(JSON.stringify(claim))}</textarea></details>`,
    'Copy request',async()=>{
      const fresh=await api('readQuality',{id:claim.id,seq:claim.seq});
      if (fresh.prompt!==prompt) throw Error('Reopen this assignment to review the latest evidence.');
      try {await navigator.clipboard.writeText(prompt);}
      catch {pane.querySelector('textarea').select();throw Error('Use the copy shortcut for the selected request.');}
      editor.close();
      map.toast('Copied. The assignment stays queued until claimed or reported.');
    });
}
async function qualityControl(op,a) {
  const ref={id:a.id,seq:a.seq};
  if (op==='evaluation') return form('Record evaluation',`<p>Review every observation before saving it to agent history. Do not include secrets. Old plans stay in history only.</p>
    <label>Harness result<textarea name="evaluation" rows="9" maxlength="12000" required></textarea></label>
    <label class="pm-check"><input type="checkbox" required>I reviewed these observations.</label>`,
    'Save evaluation',async(get,values)=>{
      let evaluation;
      try {evaluation=JSON.parse(values.get('evaluation'));} catch {throw Error('Paste the JSON object from the review session.');}
      await changeFleet('report',{...ref,state:'completed',evaluation},()=>openQuality(a.slice));
    });
  try {
    const result=await api('readQuality',ref);
    qualityHandoff(result.prompt,{action:'claim',...ref,agent:a.agent,harness:a.harness,fingerprint:a.fingerprint});
  } catch(err) {map.toast(err.message);}
}
dialog.addEventListener('close',()=>{ if (selected===qualityPage && !active) openQuality(qualitySelection); });
