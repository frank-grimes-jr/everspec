// One selection and one set of filters across release, workload, board and history views.
function openFleet(scope='',id='',query='') {
  if (!scope && !id && !query) return agentCenter.open();
  return agentCenter.open({scope,query,range:'all'},id);
}
function mountFleet() { agentCenter.mount(); }
function drawFleet() { agentCenter.draw(); }

const agentCenter = (() => {
  const phases=['Plan','Design','Build','Validate','Release','Observe'];
  const modes={release:'By release',agent:'By agent',board:'Board',events:'Events'};
  const ranges={current:'Current work',finished:'Finished',all:'All work',archived:'Archived'};
  const tabs=['Overview','Instructions','Evidence','Dependencies','Timeline'];
  const defaults={mode:'release',range:'current',state:'',scope:'',release:'',phase:'',query:'',harness:'',attention:false};
  let view={...defaults}, tab=tabs[0], selectedId='', seq=0, current, visible=[], matches=[];
  let selecting=false, narrowOpen=false, panel='', size=420, limit=60, message='', initialTop;
  let initialDetail;
  const folded=new Map(), checks=new Map();
  const choice=(rows,value)=>options(Object.entries(rows).map(([id,name])=>({id,name})),value);
  const phaseOptions=value=>options([...phases,'Unassigned'].map(id=>({id,name:id})),value);
  const link=(op,title)=>`<button type="button" data-do="${op}" class="pm-link">${esc(title)}</button>`;
  const nameOf=r=>r.scope?.releaseName || (r.releaseId?product.releases.find(t=>t.id===r.releaseId)?.name || 'Unlinked release':
    r.a.slice?'Unlinked feature':'Project-wide');
  const titleOf=r=>r.scope?.name || nameOf(r);
  const sourceOf=a=>({runner:'Local validation',operator:'Manual tracking',adapter:'Harness adapter'})[a.source];
  const age=at=>{
    const min=Math.floor((Date.now()-at)/60000);
    return min<1?'Just now':min<60?min+'m':min<1440?Math.floor(min/60)+'h':Math.floor(min/1440)+'d';
  };
  function resetChoice(id='') {
    selectedId=id; seq=0; tab=tabs[0]; limit=60; checks.clear();
    narrowOpen=!!id;
  }
  function open(filters,id='') {
    if (filters) {
      view={...defaults,...filters};
      panel=''; folded.clear(); selecting=false; resetChoice(id); message=''; initialTop=0;
    }
    showProduct(agentsPage);
    if (filters) productView.scrollTop=0;
    if (fleetData && fleetIndex && fleetSummary===fleetData) draw();
  }
  function mount() {
    if (find('af-workspace')) return;
    productView.innerHTML=`<div class="pm-wrap" id="af-workspace">
      <div class="pm-row af-title"><div><h1>Agent Command Center</h1><p id="af-caption">Reading project activity…</p></div>
      <div class="pm-row"><button data-do="tools" id="af-tools" aria-controls="af-extra">Tools</button>
      <button id="af-add" class="pm-primary" disabled>+ Track activity</button></div></div>
      <div id="af-extra" hidden><div class="pm-row af-controls">
        <button id="af-review">Ask Intelligence Agent</button>
        <button id="af-audit" disabled>History</button>
        <label>Flag silence after <select id="af-minutes" aria-label="Stale activity threshold"></select></label></div>
        <div id="oi-observer" class="oi-context"></div></div>
      <div id="af-error" role="alert"></div>
      <div id="af-body" hidden>
        <div class="pm-row af-tools">
          <select id="af-mode" aria-label="View">${choice(modes,'release')}</select>
          <div class="ws-modes" aria-label="Group assignments">${Object.entries(modes).map(([key,label])=>
            `<button data-mode="${key}">${label}</button>`).join('')}</div>
          <div class="af-controls"><select id="af-release" aria-label="Agent release"></select>
            <button id="af-attention" data-do="attention"></button>
            <button data-do="filters" aria-controls="af-filters" id="af-filter-toggle">Filters</button></div>
        </div>
        <div id="af-filters" hidden>
          <div class="af-controls"><input type="search" maxlength="100" id="af-search" placeholder="Find agent, session or task  /" aria-label="Search assignments">
            <select id="af-scope" aria-label="Feature"></select><select id="af-phase" aria-label="Phase"></select>
            <select id="af-harness" aria-label="Harness"></select><select id="af-state" aria-label="Status"></select></div>
          <div class="af-controls" id="af-saved"></div></div>
        <div class="pm-row af-strip"><div class="af-controls"><select id="af-range" aria-label="Work to show"></select>
          <small id="af-summary" role="status"></small></div><div class="af-controls" id="af-actions"></div></div>
        <div id="af-bulk" hidden></div><p id="af-message" role="status"></p>
        <div class="af-layout"><div id="af-list"></div><aside id="af-inspector" aria-label="Assignment details"></aside></div>
      </div></div>`;
    const area=find('af-workspace');
    area.onclick=click;
    area.onchange=change;
    area.onkeydown=keyboard;
    find('af-search').oninput=e=>apply({query:e.target.value});
    find('af-review').onclick=startReview;
    find('af-add').onclick=()=>assignActivity(view.scope,undefined,phases.includes(view.phase)?view.phase:'',view.release);
    find('af-audit').onclick=async()=>{if(await pollFleet(true) && !editor.open) auditHistory();};
    paintSignals();
    if (fleetSummary===fleetData && fleetData) draw();
    pollFleet(true);
  }
  function apply(changes,keep=false) {
    const id=keep?selectedId:'';
    view={...view,...changes};
    resetChoice(id); folded.clear(); message='';
    narrowOpen=false;
    if (view.mode==='events') selecting=false;
    draw();
  }
  function filtered() {
    const history=view.mode==='events', term=view.query.trim().toLowerCase();
    const rows=[];
    for (const r of fleetIndex.rows) {
      const {a,scope}=r;
      if (view.release && (view.release==='*'?!!r.releaseId:r.releaseId!==view.release)) continue;
      if (view.scope && a.slice!==view.scope || view.component && !scope?.targets.includes(view.component)) continue;
      if (view.phase && (r.phase || 'Unassigned')!==view.phase) continue;
      if (view.range==='archived' ? !r.archived : r.archived && !history) continue;
      if (view.range==='finished' && !r.ended || view.range==='current' && r.ended && !r.issues.length) continue;
      let assignment={};
      for (const e of history?a.events:[a.events.at(-1)]) {
        if (history && e.assignment) assignment={...assignment,...e.assignment};
        const actor=history?{...a,...assignment}:a;
        if (view.harness && view.harness!==actor.harness) continue;
        if (view.state && view.state!==e.state) continue;
        if (term && ![a.id,actor.title,actor.agent,actor.session,actor.harness,actor.instruction,actor.outcome,
          scope?.name,nameOf(r),r.phase,e.seq,e.kind,e.digest,e.detail,e.reason].join(' ').toLowerCase().includes(term)) continue;
        rows.push({...r,a:actor,e});
      }
    }
    return rows.sort((a,b)=>b.e.seq-a.e.seq);
  }
  function filters(count) {
    const prefs=fleetPrefs();
    find('af-mode').value=view.mode;
    for (const b of find('af-workspace').querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',b.dataset.mode===view.mode);
    for (const [key,control,area] of [['tools','af-tools','af-extra'],['filters','af-filter-toggle','af-filters']]) {
      find(area).hidden=panel!==key;
      find(control).setAttribute('aria-expanded',panel===key);
    }
    const selectOptions=(key,html,value=view[key])=>{
      const select=find('af-'+key);
      if (select.dataset.html!==html) { select.innerHTML=html; select.dataset.html=html; }
      select.value=value;
    };
    selectOptions('minutes',choice({0:'Off',15:'15 min',30:'30 min',60:'1 hour',120:'2 hours',240:'4 hours'},''),prefs.minutes);
    selectOptions('range',choice(ranges,''));
    selectOptions('release','<option value="">All releases</option><option value="*">Project-wide / unlinked</option>'+options(product.releases,''));
    const scopes=product.slices.filter(s=>!view.release || view.release===s.release);
    const harnesses=new Set(fleetData.activities.map(a=>a.harness));
    if (view.harness) harnesses.add(view.harness);
    selectOptions('scope','<option value="">All features</option>'+options(scopes.map(s=>({id:s.id,name:feature(s).name+(!view.release?' · '+release(s).name:'')})),''));
    selectOptions('harness','<option value="">All harnesses</option>'+options([...harnesses].sort().map(id=>({id,name:id})),''));
    selectOptions('phase','<option value="">All phases</option>'+phaseOptions(''));
    selectOptions('state','<option value="">All statuses</option>'+options(Object.entries(fleetStates).map(([id,[name]])=>({id,name})),''));
    const search=find('af-search');
    if (search.value!==view.query) search.value=view.query;
    find('af-attention').innerHTML=`Needs attention <b>${count}</b>`;
    find('af-attention').setAttribute('aria-pressed',view.attention);
    find('af-attention').hidden=view.mode==='events' || view.range==='archived';
    find('af-saved').innerHTML=`<select id="af-views" aria-label="Saved agent views"><option value="">Saved views</option>
      <option value="tracked">Tracked release</option><option value="failed">Failed builds</option><option value="review">Awaiting review</option>
      ${options(prefs.views.map((v,i)=>({id:String(i),name:v.name})),'')}</select>
      ${view.component?'':link('save','Save view')}${prefs.views.length?link('remove','Manage saved views'):''}`;
    const scope=product.slices.find(s=>s.id===view.scope);
    const hints=[view.component && targetName(view.component),view.scope && (scope?feature(scope).name:'Unlinked feature'),
      view.phase,view.harness,fleetStates[view.state]?.[0],view.query && '“'+view.query+'”'].filter(Boolean);
    find('af-summary').textContent=[matches.length+' '+(view.mode==='events'?'events':'assignments'),...hints].join(' · ');
    const groups=['agent','release'].includes(view.mode);
    find('af-actions').innerHTML=(hints.length || view.attention || view.release || view.range!=='current'?link('clear','Reset'):'')+
      (groups && matches.length?link('fold',visible.length?'Collapse all':'Expand all'):'')+
      (view.mode!=='events' && matches.length?link('select',selecting?'Done selecting':'Select'):'');
  }
  function rowHtml(r,nested=false) {
    const {a,e,phase,issues}=r;
    const history=view.mode==='events';
    const active=selectedId===a.id && (!history || seq===e.seq);
    const info=[view.mode!=='agent' && a.agent,view.mode!=='release' && nameOf(r),
      nested===true?'':r.scope?.name,phase].filter(Boolean);
    const cue=!history && !r.archived && issues.find(i=>!['Failed','Paused','Decision required'].includes(i.label));
    return `<div class="af-entry">${selecting?`<input type="checkbox" data-pick="${a.id}" aria-label="Select ${esc(a.title)}" ${checks.has(a.id)?'checked':''}>`:''}
      <button class="af-row" data-event="${e.seq}" aria-pressed="${active}">
        <span><b>${history?'#'+e.seq+' · ':''}${esc(a.title)}</b>
          <small>${esc(info.join(' · '))}</small>${history?`<small>${esc(e.detail)}</small>`:''}</span>
        <span class="af-end">${fleetBadge(e.state)}<small title="${esc(fleetTime(e.at))}">${esc(cue?.label || (e.request?'Pending '+e.request:age(e.at)))}</small></span>
      </button></div>`;
  }
  function grouped(rows,keys,kind) {
    const buckets=new Map();
    for (const row of rows) {
      const key=keys(row);
      if (!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(row);
    }
    return [...buckets].map(([key,part],i)=>{
      const r=part[0], agent=kind==='agent', nested=kind==='feature';
      if (nested && part.length===1) return rowHtml(r);
      const label=agent?r.a.agent+' · '+r.a.harness:nested?titleOf(r):nameOf(r);
      const group=kind+'-'+key;
      const open=folded.get(group) ?? (buckets.size<=4 || i===0 || part.some(row=>row.a.id===selectedId));
      const flagged=part.filter(x=>x.issues.length && !x.archived).length;
      const summary=agent?part.filter(x=>x.a.state==='running').length+' running · '+part.filter(x=>x.a.state==='queued').length+' queued':
        part.length+(part.length===1?' task':' tasks');
      const children=!open?'':kind==='release' && r.releaseId && part.length>1 ? grouped(part,x=>x.a.slice || '#release','feature') : part.map(r=>rowHtml(r,nested)).join('');
      return `<section class="af-group ${nested?'af-child':''}"><button data-group="${esc(group)}" aria-expanded="${open}">
        <span aria-hidden="true">${open?'⌄':'›'}</span><b>${esc(label)}</b>
        <small>${summary}${flagged && !nested?' · '+flagged+' flagged':''}</small></button>${children}</section>`;
    }).join('');
  }
  function listHtml() {
    if (!matches.length) return `<div class="af-empty"><h2>${!fleetData.activities.length?'No assignments yet':view.attention?'Nothing needs attention here':'No matching work'}</h2>
      <p>${!fleetData.activities.length?'Track a task, connect an adapter or run validation.':'Try All work or clear the filters.'}</p>
      ${fleetData.activities.length?link('all','Show all work'):''}</div>`;
    if (view.mode==='events') return matches.slice(0,limit).map(rowHtml).join('')+
      (matches.length>limit?link('more','Show more events'):'');
    if (view.mode==='board') return `<div class="af-board">${Object.entries({
      'Queued':['queued'],'Running':['running'],'Waiting':['paused','review'],'Finished':['failed','completed','cancelled']
    }).map(([label,states])=>{
      const rows=matches.filter(r=>states.includes(r.e.state));
      return `<section><h3>${label} · ${rows.length}</h3>${rows.map(rowHtml).join('') || '<small>Empty</small>'}</section>`;
    }).join('')}</div>`;
    if (view.mode==='agent') return grouped(matches,r=>r.key,'agent');
    return grouped(matches,r=>r.releaseId || (r.a.slice?'#unlinked':'#project'),'release');
  }
  let overlapId,overlapStart=0;
  function inspect(r,outside) {
    const {a,e,phase,scope,issues}=r;
    const latest=e.seq===a.seq;
    const peer=t=>button('feature',t.name+' · '+t.releaseName,t.id,'pm-link');
    const context=scope?peer(scope):esc(nameOf(r));
    const workload=fleetIndex.agents.get(agentKey(a));
    const explain=i=>`<div><strong>${esc(i.label===fleetStates[e.state][0]?'Next step':i.label)}</strong>
      <p>${esc(i.reason)} ${esc(i.next)}</p><button class="pm-link" data-go="${i.section}">Open ${i.section} →</button></div>`;
    const signal=latest && !r.archived && issues.length ? `<div class="af-guidance">${explain(issues[0])}
      ${issues.length>1?`<details><summary>More flags (${issues.length-1})</summary>${issues.slice(1).map(explain).join('')}</details>`:''}</div>`:'';
    let content;
    if (tab==='Instructions') content=`<h3>Instruction summary</h3><p>${esc(a.instruction)}</p>
      <h3>Assigned outcome</h3><p>${esc(a.outcome)}</p>${a.fingerprint?'<p>Approved handoff · See Timeline for the fingerprint.</p>':''}`;
    else if (tab==='Timeline') content=`<small>Session</small> ${link('session',a.session)}${activityTimeline(a,e)}`;
    else if (tab==='Evidence') content=`<p>${esc(e.detail)}</p>
      ${activityEvidence(a,e)}
      ${scope?`<h3>Feature evidence today</h3>${tracks(scope)}${links(scope).map(req=>`<div class="pm-row">${button('criterion',req.title,req.id,'pm-link')} ${badge(testState(req))}</div>`).join('')}
      ${button('quality','Quality Engineer',scope.id,'pm-link')}`:''}
      <p>Agent completion alone does not verify the feature.</p>`;
    else if (tab==='Dependencies') {
      if (overlapId!==a.id || overlapStart>=r.overlapCount) overlapStart=0;
      overlapId=a.id;
      const peers=overlapStart?fleetIndex.overlapPage(r,overlapStart):r.overlaps;
      const downstream=product.slices.filter(t=>scope && t.dependencies.includes(scope.feature) &&
        (t.release===scope.release || !product.slices.some(s=>s.feature===scope.feature && s.release===t.release)));
      content=`<h3>Upstream</h3>${scope?.upstream.map(t=>`<div class="pm-row">${peer(t)}${badge(t.delivery)}</div>`).join('') || '<p>No linked prerequisites.</p>'}
        <h3>Required by</h3>${downstream.map(s=>`<div>${button('feature',feature(s).name+' · '+release(s).name,s.id,'pm-link')}</div>`).join('') || '<p>No linked dependents.</p>'}
        <h3>Possible overlaps now · ${r.overlapCount||0}</h3>${peers.map(t=>`<div><button class="pm-link" data-peer="${t.id}">${esc(t.agent)} · ${esc(targetName(t.shared))} ↗</button></div>`).join('') || '<p>No competing edits identified.</p>'}
        ${overlapStart?`<button data-offset="${overlapStart-10}">Previous overlaps</button>`:''}
        ${overlapStart+peers.length<r.overlapCount?`<button data-offset="${overlapStart+10}">Next overlaps</button>`:''}
        ${scope?button('trace','Trace in Architecture',scope.id,'pm-link'):''}`;
    } else {
      const ideas=pendingIdeas().filter(c=>scope ? c.slice===scope.id : c.evidence?.some(t=>t.id===a.id));
      const idea=ideas.find(c=>c.kind==='agent') || ideas[0];
      content=`<p>${esc(e.detail)}</p>${signal}
        <div class="pm-row af-actions">${activityControls(a,e)}
        ${latest && r.ended?link('archive',r.archived?'Restore from archive':'Archive'):''}</div>
        <dl><dt>Agent</dt><dd>${esc(a.agent)} · ${esc(a.harness)}</dd>
          <dt>Source</dt><dd>${esc(sourceOf(a))}</dd><dt>Phase</dt><dd>${esc(phase || 'Unassigned')}</dd>
          <dt>Scope</dt><dd>${context}</dd><dt>Updated</dt><dd>${esc(fleetTime(e.at))}</dd></dl>
        ${idea?button('intelligence','Related recommendation ↗',idea.id,'pm-link'):''}
        ${view.mode==='agent' && workload ? `<div class="af-guidance"><strong>Across the project</strong>
          <p>${workload.running} running · ${workload.queued} queued · ${workload.flagged} flagged</p>
          ${advice(r,workload)}</div>`:''}
        ${latest && a.state==='completed'?'<p>Reported completion · See Evidence for verification.</p>':''}`;
    }
    return `<div class="af-inside"><div class="pm-row">${fleetBadge(e.state)}${eyebrow(latest?'Assignment':'Event #'+e.seq)}
      <button data-do="close" aria-label="Close assignment details">✕</button></div>
      <h2>${esc(a.title)}</h2>${outside?'<p role="status">Updated outside these filters.</p>':''}
      <select id="af-section" aria-label="Assignment section">${options(tabs.map(id=>({id,name:id})),tab)}</select>
      <div class="af-tabs">${tabs.map(t=>`<button data-section="${t}" aria-pressed="${t===tab}">${t}</button>`).join('')}</div>
      ${content}</div>`;
  }
  function suggestions(scope,phase) {
    const reuse=suggestedReviewer(insights,scope,phase);
    return fleetIndex?.suggest(scope,phase,reuse) || [];
  }
  function advice(r,agent) {
    const candidate=suggestions(r.a.slice,r.phase).find(t=>t.agent!==agent.agent || t.harness!==agent.harness);
    if (agent.open>1 && candidate && candidate.open<agent.open) return `<p>For the next ${esc(r.phase)} task, consider ${esc(candidate.agent)} · ${esc(candidate.harness)}.
      ${candidate.open} open, ${candidate.completed} completed in this phase. Confirm availability first.</p>`;
    return agent.flagged?'<p>Review flagged work before adding more.</p>':
      '<p>Reported workload only. Confirm availability with the harness.</p>';
  }
  function draw() {
    const root=find('af-workspace');
    if (!root || !product || !fleetData || !fleetIndex || fleetSummary!==fleetData) return;
    const focus=document.activeElement;
    const key=focus?.dataset;
    const savedTop=initialTop ?? (find('af-body').hidden?workspace.position(agentsPage):productView.scrollTop);
    initialTop=undefined;
    const oldInspector=find('af-inspector');
    const previous=oldInspector.dataset.selected;
    const scroll=oldInspector.scrollTop;
    const opened=[...oldInspector.querySelectorAll('details[open] summary')].map(b=>b.textContent);
    const {seal,count}=fleetData;
    find('af-error').textContent='';
    find('af-body').hidden=false;
    find('af-audit').disabled=find('af-add').disabled=false;
    find('af-audit').textContent=seal?'Immutable history':'History · '+count;
    const n=fleetIndex.agents.size;
    find('af-caption').textContent=(server.demo?'Demo · ':'')+n+(n===1?' agent':' agents')+' in this project · Updates every 4s';
    const rows=filtered();
    const flagged=rows.filter(r=>!r.archived && r.issues.length);
    matches=view.attention?flagged:rows;
    const historical=view.mode==='events';
    let selectedRow=matches.find(r=>r.a.id===selectedId && (!historical || !seq || seq===r.e.seq));
    let outside=false;
    if (!selectedRow && selectedId && !historical) {
      const updated=fleetIndex.rows.find(r=>r.a.id===selectedId);
      if (updated) { selectedRow={...updated,e:updated.a.events.at(-1)}; outside=true; }
    }
    current=selectedRow || (selectedId!==null && !historical?matches[0]:undefined);
    if (current) {selectedId=current.a.id; seq=current.e.seq;}
    find('af-list').innerHTML=listHtml();
    visible=[...find('af-list').querySelectorAll('[data-event]')];
    filters(new Set(flagged.map(r=>r.a.id)).size);
    root.style.setProperty('--af-width',size+'px');
    root.classList.toggle('af-open',!!current && !selecting);
    root.classList.toggle('af-narrow-open',!!current && narrowOpen && !selecting);
    root.classList.toggle('af-kanban',view.mode==='board');
    oldInspector.hidden=!current || selecting;
    oldInspector.innerHTML=current && !selecting?`<button id="af-grip" aria-label="Resize assignment details with left and right arrows"></button>${inspect(current,outside)}`:'';
    oldInspector.dataset.selected=selectedId+'-'+tab;
    if (oldInspector.dataset.selected===previous) {
      oldInspector.scrollTop=scroll;
      for (const d of oldInspector.querySelectorAll('details')) d.open=opened.includes(d.querySelector('summary')?.textContent);
    } else oldInspector.scrollTop=initialDetail || 0;
    initialDetail=undefined;
    if (find('af-grip')) bindGrip();
    renderBulk();
    find('af-message').textContent=message;
    productView.scrollTop=savedTop;
    if (focus && !focus.isConnected && key) {
      const next=[...root.querySelectorAll('button,input,select')].find(el=>
        focus.id ? focus.id===el.id : Object.keys(key).length && Object.keys(key).every(k=>key[k]===el.dataset[k]));
      next?.focus({preventScroll:true});
    }
  }
  function bindGrip() {
    const grip=find('af-grip');
    const resize=value=>{
      size=Math.round(Math.max(320,Math.min(value,find('af-workspace').clientWidth*.5)));
      find('af-workspace').style.setProperty('--af-width',size+'px');
    };
    grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);e.preventDefault();};
    grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId)) resize(find('af-inspector').getBoundingClientRect().right-e.clientX);};
    grip.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();resize(size+(e.key==='ArrowLeft'?20:-20));
    }};
  }
  function selectRow(event) {
    const r=matches.find(r=>r.e.seq===Number(event));
    if (!r) return;
    selectedId=r.a.id;seq=r.e.seq;narrowOpen=true;tab=tabs[0];
    draw();
    const row=find('af-list').querySelector('[aria-pressed=true]');
    if (row?.offsetWidth) row.focus({preventScroll:true});
    else find('af-inspector').querySelector('[data-do=close]')?.focus();
  }
  function close() {
    const old=seq;
    resetChoice();selectedId=null;
    draw();
    find('af-list').querySelector('[data-event="'+old+'"]')?.focus();
  }
  function search() {
    if (find('af-body')?.hidden) return;
    panel='filters';narrowOpen=false;draw();find('af-search').focus();
  }
  function keyboard(e) {
    if (e.key==='Escape') {
      if (selecting) {selecting=false;checks.clear();draw();}
      else if (panel) {panel='';draw();}
      else if (current) close();
      return;
    }
    if (e.target.closest('input,select,textarea')) return;
    if (selecting || !e.target.closest('[data-event]') || !['ArrowDown','ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const next=visible[visible.indexOf(e.target.closest('[data-event]'))+(e.key==='ArrowUp'?-1:1)];
    if (next) {selectRow(next.dataset.event);document.activeElement.scrollIntoView({block:'nearest'});}
  }
  function click(event) {
    const b=event.target.closest('button');
    if (!b) return;
    const {mode,group,section,op,restore,peer}=b.dataset;
    if (mode) return apply({mode,attention:mode==='events'?false:view.attention,
      range:mode==='events'?'all':view.range},true);
    if (group) {folded.set(group,b.getAttribute('aria-expanded')!=='true');return draw();}
    if (b.dataset.event) return selectRow(b.dataset.event);
    if (section || b.dataset.go) {
      tab=section || b.dataset.go;
      draw();
      if (!section) {
        const control=find('af-inspector').querySelector('[aria-pressed=true]');
        (control?.offsetWidth?control:find('af-section')).focus();
      }
      return;
    }
    if (peer) return open({range:'all'},peer);
    if (b.dataset.offset!==undefined) { overlapStart=Number(b.dataset.offset); draw(); return; }
    if ((op || restore) && current?.a.seq===current?.e.seq) return activityControl(b,current.a);
    switch (b.dataset.do) {
      case 'close': return close();
      case 'all': return apply({...defaults,component:'',range:'all'});
      case 'clear': return apply({...defaults,component:''});
      case 'attention': return apply({attention:!view.attention});
      case 'tools': case 'filters': panel=panel===b.dataset.do?'':b.dataset.do; break;
      case 'more': limit+=60; break;
      case 'session': return apply({...defaults,component:'',mode:'events',range:'all',query:current.a.session});
      case 'save': case 'remove': return editView(b.dataset.do==='save');
      case 'select': selecting=!selecting;checks.clear();message='';break;
      case 'fold': {
        const expand=!visible.length;
        for (const row of matches) {
          folded.set('release-'+(row.releaseId || (row.a.slice?'#unlinked':'#project')),expand);
          folded.set('feature-'+(row.a.slice || '#release'),expand);
          folded.set('agent-'+row.key,expand);
        }
        break;
      }
      case 'archive': return archive([current.a],current.archived);
      case 'pick': {
        const all=visible.every(b=>checks.has(b.parentElement.querySelector('input').dataset.pick));
        for (const b of visible) {
          const id=b.parentElement.querySelector('input').dataset.pick;
          if (all) checks.delete(id);
          else checks.set(id,fleetData.activities.find(a=>a.id===id).seq);
        }
        break;
      }
      case 'bulk': return confirmBulk(find('af-command').value);
      default: return;
    }
    draw();
  }
  async function savePrefs(change) {
    const prior=fleetPrefs();
    workspace.prefs.agents={...prior,...change};
    try {await workspace.save();}
    catch(err) {workspace.prefs.agents=prior;throw err;}
  }
  async function change(event) {
    const b=event.target, value=b.value;
    if (b.dataset.pick) {
      const id=b.dataset.pick;
      if (b.checked) checks.set(id,fleetData.activities.find(a=>a.id===id).seq);
      else checks.delete(id);
      return renderBulk();
    }
    const key=b.id.slice(3);
    if (key==='mode') {
      find('af-workspace').querySelector('[data-mode="'+value+'"]')?.click();
      return;
    }
    if (key==='section') {tab=value;draw();return;}
    if (key==='views' && value) {
      const preset={tracked:{release:workspace.prefs.release},failed:{phase:'Build',state:'failed'},review:{state:'review'}};
      const v=preset[value] || fleetPrefs().views[Number(value)];
      return apply({...defaults,component:'',...v});
    }
    if (key==='minutes') {
      try {await savePrefs({minutes:Number(value)});acceptFleet(fleetData);}
      catch (err) {draw();find('af-error').textContent=err.message;}
    } else if (key==='release') apply({release:value,scope:''});
    else if (key==='range') apply({range:value,attention:false});
    else if (['scope','harness','phase','state'].includes(key)) apply({[key]:value});
  }
  function editView(create) {
    const views=fleetPrefs().views;
    form(create?'Save agent view':'Remove saved agent view',create?field('View name','name'):
      `<label>View<select name="index">${options(views.map((v,i)=>({id:String(i),name:v.name})))}</select></label>`,
      create?'Save view':'Remove',async get=>{
        const name=get('name');
        if (create && views.some(v=>v.name===name)) throw Error('Choose a different name.');
        await savePrefs({views:create?[...views,{...view,name}]:views.filter((_,i)=>i!==Number(get('index')))});
        editor.close();draw();
      });
  }
  async function archive(items,restore) {
    const prefs=fleetPrefs(), keys=new Set(items.map(a=>a.seq));
    const archived=restore?prefs.archived.filter(s=>!keys.has(s)):[...prefs.archived,...keys];
    try {await savePrefs({archived});}
    catch(err) {find('af-error').textContent=err.message;return;}
    selecting=false;resetChoice();acceptFleet(fleetData);
  }
  const commands={pause:'Request pause',resume:'Request resume',cancel:'Request cancellation',archive:'Archive finished',restore:'Restore archived'};
  function eligible(r,command) {
    if (command==='archive') return r.ended && !r.archived;
    if (command==='restore') return r.archived;
    if (r.ended || r.a.request || r.a.source!=='adapter') return false;
    return command==='cancel' || (command==='pause'?r.a.state==='running':['paused','review'].includes(r.a.state));
  }
  function renderBulk() {
    const area=find('af-bulk');
    area.hidden=!selecting;
    if (!selecting) return;
    const selected=matches.filter(r=>checks.has(r.a.id));
    const chosen=find('af-command')?.value;
    const available=Object.entries(commands).map(([id,name])=>{
      const n=selected.filter(r=>eligible(r,id)).length;
      return {id,name:name+' ('+n+')',n};
    }).filter(c=>c.n);
    area.innerHTML=`<div class="af-controls">${link('pick','Toggle visible')}<strong>${selected.length} selected</strong>
      ${available.length?`<select id="af-command" aria-label="Batch action">${options(available,chosen)}</select>
      <button data-do="bulk">Review action</button>`:'<small>Select adapter tasks for controls or finished work to archive.</small>'}</div>`;
  }
  function confirmBulk(command) {
    const selection=matches.filter(r=>checks.has(r.a.id));
    const targets=selection.filter(r=>eligible(r,command));
    if (!targets.length) return;
    const organize=['archive','restore'].includes(command);
    const panel=form(commands[command],`<p>${targets.length} eligible · ${selection.length-targets.length} skipped</p>
      <p>${organize?'Only the workspace view changes. History is preserved.':'Only connected adapter assignments are eligible. State changes require acknowledgment. Each request is recorded separately.'}</p>
      ${targets.map(r=>`<p>${esc(r.a.title)} · ${esc(r.a.agent)} · ${esc(titleOf(r))}</p>`).join('')}
      <label class="pm-check"><input type="checkbox" required> Confirm these ${targets.length} assignments</label>`,
      'Confirm',async()=>{
        if (!await pollFleet(true)) throw Error('Refresh history and retry.');
        if (targets.some(r=>fleetData.activities.find(a=>a.id===r.a.id)?.seq!==checks.get(r.a.id)))
          throw Error('Activity changed. Close this dialog and reselect the current assignments.');
        if (organize) {editor.close();return archive(targets.map(r=>r.a),command==='restore');}
        let sent=0;
        try {
          for (const {a} of targets) {
            const result=await api('request',{id:a.id,seq:a.seq,request:command});
            fleetVersion++; acceptFleet(result);sent++;
          }
          message=sent+' requests recorded. Waiting for adapter confirmation.';
        } catch (err) { message=sent+' of '+targets.length+' requests recorded. Stopped. '+err.message; }
        selecting=false;checks.clear();editor.close();draw();
      });
    panel.querySelector('input').focus();
  }
  function match(form) {
    const {phase,slice,agent,harness}=form.elements;
    const update=()=>{
      const box=find('af-match');
      const candidate=suggestions(slice.value,phase.value)[0];
      if (!candidate) {box.textContent='';return;}
      box.innerHTML=`<small>${candidate.recommended?'Intelligence recommendation':'Suggested from local history'} · ${candidate.completed} completed in ${esc(phase.value)}${candidate.related?' · previous feature experience':''} · ${candidate.open} open. Confirm availability.</small>
        <button type="button" class="pm-link">Use ${esc(candidate.agent)} · ${esc(candidate.harness)}</button>`;
      box.querySelector('button').onclick=()=>{agent.value=candidate.agent;harness.value=candidate.harness;};
    };
    phase.addEventListener('change',update);slice.addEventListener('change',update);update();
  }
  function updated(id) {
    if (selected!==agentsPage) return;
    if (view.mode==='events') seq=0;
    selectedId=id;tab=tabs[0];draw();
  }
  function snapshot() {
    return {view,tab,selectedId,seq,narrowOpen,panel,size,limit,groups:[...folded],
      detail:find('af-inspector')?.scrollTop};
  }
  function resume(saved,top) {
    ({view,tab,selectedId,seq,narrowOpen,panel,size,limit}=saved);
    for (const [key,value] of saved.groups) folded.set(key,value);
    initialTop=top;
    initialDetail=saved.detail;
  }
  return {open,mount,draw,match,updated,phases,search,snapshot,resume};
})();
