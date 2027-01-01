// Pure functions shared by the installed viewer and project service. No DOM or I/O.
const phaseNames = ['Plan','Design','Build','Validate','Release','Observe'];
const levels = { planned:'Planned', building:'In progress', built:'Built', blocked:'Blocked', failed:'Failed',
  passed:'Passed', running:'Running', review:'Review', unknown:'Unmeasured', met:'Met', missed:'Missed',
  pending:'Untested', partial:'Partial', complete:'Complete' };
const byPriority = (a,b) => ['High','Normal','Low'].indexOf(a.priority) - ['High','Normal','Low'].indexOf(b.priority);
function handoffSummary(role,name,scope) {
  const qa=role==='qa';
  return {phase:qa?'Validate':'Build',title:((qa?'QA · ':'Build · ')+name).slice(0,100),
    instruction:((qa?'Review ':'Implement ')+scope).slice(0,500)};
}
// A streamed pass is provisional until the runner commits a matching snapshot.
function provisional(state) {
  return state==='passed' || state==='queued' ? 'running' : state;
}
function needsAttention(state) {
  return ['blocked','failed','review'].includes(state);
}
function recordedValidation(items,lastRun) {
  const current = new Map(items.map(r=>[r.id,r.digest]));
  const result=new Map();
  for (const r of lastRun?.items || []) {
    if (!current.has(r.id) || !['passed','failed','review'].includes(r.state)) continue;
    if (r.digest && current.get(r.id)===r.digest) result.set(r.id,r.state);
    // No component digest means a passing HTTP response cannot establish
    // coverage. Keep the need for review visible after the runner exits.
    else if (!r.digest && !current.get(r.id)) result.set(r.id,'review');
  }
  return result;
}
// Prefer the local release. If it has no matching scope, every release that
// supplies this prerequisite must be considered by both delivery and Quality.
function upstreamSlices(s,slices) {
  return s.dependencies.flatMap(id=>{
    const all=slices.filter(t=>t.feature===id);
    const same=all.find(t=>s.release===t.release);
    return same?[same]:all;
  });
}
function deliveryModel(graph,current,requirements,validation,evidenceCurrent=()=>true) {
  const feature = s => current().features.find(f => f.id === s.feature);
  const release = s => current().releases.find(r => r.id === s.release);
  const reqById = id => requirements.find(r => r.id === id);
  const links = s => [...new Set(s.stories.flatMap(story => story.checks))].map(reqById).filter(Boolean);
  const targetsOf = s => [...new Set(links(s).flatMap(r => r.targets))];
  const pathsOf = s => [...new Set([...(s.paths || []),...links(s).flatMap(r => r.implementation?.files || []),
    ...targetsOf(s).flatMap(id => graph.nodes.find(n => 'n:' + n.id === id)?.paths || [])])];
  function affectedSlices(file) {
    return (current()?.slices || []).filter(s => pathsOf(s).some(p => file === p || file.startsWith(p.replace(/\/$/,'') + '/')));
  }
  function testState(r) {
    if (!evidenceCurrent()) return 'pending';
    const status = r.execution?.status;
    if (status === 'Failed' || r.status === 'Failed') return 'failed';
    if (r.stale || r.execution?.stale || ['Stale','Blocked'].includes(status)) return 'review';
    const live = validation.get(r.id);
    if (live === 'queued') return 'running';
    return live || (status === 'Passed' ? 'passed' : 'pending');
  }
  function testsFor(s) {
    const states = links(s).map(testState);
    if (s.stories.some(story => !story.checks.length)) states.push('pending');
    for (const state of ['failed','running','review']) if (states.includes(state)) return state;
    if (!states.includes('passed')) return 'pending';
    return states.includes('pending') ? 'partial' : 'passed';
  }
  function stateFor(s) {
    const tests = testsFor(s);
    if (s.delivery === 'blocked') return 'blocked';
    if (tests === 'failed' || s.result === 'missed') return 'failed';
    if (tests === 'running' || tests === 'review' || s.result === 'review') return tests === 'running' ? tests : 'review';
    if (s.delivery === 'built' && tests === 'passed' && s.result === 'met') return 'complete';
    return s.delivery === 'planned' && tests === 'pending' && s.result === 'unknown' ? 'planned' : 'building';
  }
  function dependencyNames(s) {
    return current().features.filter(f => s.dependencies.includes(f.id)).map(f => f.name).join(', ');
  }
  const targetName = id => graph.nodes.find(n => 'n:' + n.id === id)?.label || graph.infrastructure?.resources?.find(r => r.id === id)?.name || id;
  function featureSpec(s) {
    const f = feature(s);
    const spec = [`# ${f.name}`,`Product: ${graph.project.name} — ${current().vision}`,`Release: ${release(s).name} (${release(s).type})`,release(s).goal && `Release goal: ${release(s).goal}`,
      `Audience: ${f.audience}`,`Outcome: ${f.outcome}`,`Scope: ${s.scope}`,s.deferred && `Out of scope: ${s.deferred}`,
      s.metric && `Success measure: ${s.metric}`,s.dependencies.length && `Dependencies: ${dependencyNames(s)}`,
      ...s.stories.flatMap(story => ['## ' + story.title,...story.checks.map(reqById).map(r => `- ${r.id} ${r.title}`)]),
      ...targetsOf(s).map(t => 'Component: ' + targetName(t)),...pathsOf(s).map(p => 'Mapped path: ' + p),
      'Verify each criterion and report gaps. Treat the outcome measure separately from automated checks.'].filter(Boolean).join('\n');
    return spec;
  }
  const resources = graph.infrastructure?.resources || [];
  const files = new Map((graph.files || []).map(f=>[f.p,'n:'+f.n]));
  const layers = {ui:'Entry points',client:'Entry points',cli:'Entry points',api:'Entry points',frontend:'Entry points',
    feature:'Features',service:'Services',worker:'Services',backend:'Services',queue:'Services',app:'Services',
    data:'Data',database:'Data',storage:'Data',integration:'Integrations',external:'Integrations',infra:'Infrastructure',
    test:'Quality',config:'Configuration',lib:'Libraries',library:'Libraries',shared:'Libraries'};
  const items = graph.nodes.map(n=>{
    const stage = graph.meta?.workflow && graph.nodes.find(p=>p.id===(n.parent || n.id));
    return {...n,id:'n:'+n.id,group:stage?.label || layers[n.kind] || 'Other components'};
  });
  const inventory = resources.map(r=>({...r,label:r.name,group:r.type,kind:r.tool,resource:true,
    paths:[r.path+(r.line?':'+r.line:'')],summary:r.type+' · '+r.tool+(r.documented?' · Documented':'')}));
  const index = new Map([...items,...inventory].map(n=>[n.id,n]));
  // A linked folder may span many components. Index it once instead of scanning
  // the entire repository for each path on every filter change.
  const owners = new Map();
  function register(path,id) {
    if (!index.has(id)) return;
    if (!owners.has(path)) owners.set(path,new Set());
    owners.get(path).add(id);
  }
  for (const [path,id] of files) {
    register(path,id);
    for (let slash=path.indexOf('/');slash>=0;slash=path.indexOf('/',slash+1)) register(path.slice(0,slash),id);
  }
  for (const n of items) for (const path of n.paths || []) register(path.replace(/\/$/,''),n.id);
  const neighbors = new Map([...index.keys()].map(id=>[id,new Map()]));
  const owner = id=>id.startsWith('f:') ? files.get(id.slice(2)) : id;
  for (const link of [...(graph.links || []),...(graph.infrastructure?.links || [])]) {
    const a = owner(link.a), b = owner(link.b);
    if (a===b || !index.has(a) || !index.has(b)) continue;
    const kind = link.k || 'declared dependency';
    const add = (source,target,direction)=>{
      const connections = neighbors.get(source);
      if (!connections.has(target)) connections.set(target,new Set());
      connections.get(target).add(direction+' '+kind);
    };
    add(a,b,'→'); add(b,a,'←');
  }
  function impact(s) {
    const mapped = new Set(targetsOf(s).filter(id=>index.has(id)));
    for (const path of [...(s.paths || []),...links(s).flatMap(r=>r.implementation?.files || [])]) {
      for (const id of owners.get(path.replace(/\/$/,'')) || []) mapped.add(id);
    }
    const adjacent = new Set();
    for (const id of mapped) for (const key of neighbors.get(id).keys()) if (!mapped.has(key)) adjacent.add(key);
    return {mapped,adjacent};
  }
  function scopes() {
    const product = current();
    const scopes = product.slices.map(s=>({...s,name:feature(s).name,releaseName:release(s).name,
      targets:[...impact(s).mapped],paths:pathsOf(s)}));
    for (const s of scopes) {
      s.upstream=upstreamSlices(s,scopes);
    }
    return scopes;
  }
  function aggregate(states) {
    for (const state of ['failed','blocked','review']) if (states.includes(state)) return state;
    if (states.length && states.every(x=>x==='complete')) return 'complete';
    return states.some(x=>x!=='pending')?'active':'pending';
  }
  function evidence(s) {
    const criteria = links(s);
    const coverage = s.stories.length && s.stories.every(story=>story.checks.length);
    const traced = criteria.filter(r=>r.targets.length || r.implementation?.files?.length).length;
    const passed = criteria.filter(r=>testState(r)==='passed').length;
    const tests = testsFor(s);
    return {
      Plan:[coverage?'complete':'active',s.stories.length+' stories · '+criteria.length+' criteria'+(coverage?'':' · Needs criteria')],
      Design:[s.paths?.length || (coverage && traced===criteria.length)?'complete':traced?'active':'pending',
        s.paths?.length?s.paths.length+' linked paths':traced+'/'+criteria.length+' criteria mapped'],
      Build:[{built:'complete',blocked:'blocked',building:'active',planned:'pending'}[s.delivery],levels[s.delivery]],
      Validate:[{passed:'complete',running:'active',partial:'active'}[tests] || tests,
        passed+'/'+criteria.length+' passed · '+levels[tests]],
      Observe:[{met:'complete',missed:'failed',review:'review',unknown:s.evidence?'active':'pending'}[s.result],
        levels[s.result]+(s.evidence?' · '+s.evidence:s.metric?' · '+s.metric:' · No measure')]
    };
  }
  function lifecycle(releaseId,changed=false,quality) {
    const product = current();
    const r = product.releases.find(r=>r.id===releaseId);
    const rows = product.slices.filter(s=>s.release===releaseId).map(s=>({s,...evidence(s)}));
    const states = {};
    for (const key of phaseNames) {
      if (key!=='Release') states[key] = aggregate(rows.map(row=>row[key][0]));
    }
    const blocked=rows.flatMap(({s})=>upstreamSlices(s,product.slices)).find(dep=>dep.delivery==='blocked');
    const objection = !evidenceCurrent() ? 'Refresh the evidence before reviewing this release.' :
      changed ? 'Shipment evidence covers an earlier scope.' :
      rows.some(({s})=>s.result==='missed') ? 'Investigate the missed outcome.' :
      rows.some(({s})=>s.result==='review') ? 'Resolve the disputed outcome.' :
      rows.some(({s})=>links(s).some(c=>c.review?.outcome==='changes-requested')) ? 'Resolve the open review objection.' :
      blocked ? 'Blocked dependency: '+feature(blocked).name :
      quality==='Blocked' ? 'Review blocked Quality Engineer evidence.' :
      quality==='Unavailable' ? 'Verify the project history before reviewing this release.' : '';
    const ready = !objection && states.Build==='complete' && states.Validate==='complete';
    states.Release = objection ? 'blocked' : r.shipment ? ready?'complete':'review' : ready?'review':'pending';
    const shipment = (objection ? objection+' ' : '') + (r.shipment ? (!ready?'Recheck current evidence · ':'Recorded · ')+r.shipment.evidence :
      ready?'Ready for human review. No shipment recorded.':'No shipment recorded.');
    for (const row of rows) row.Release = [states.Release,levels[row.s.delivery]+' · '+levels[testsFor(row.s)]];
    return {release:releaseId,states,rows,shipment,ready,changed,objection};
  }
  return {feature,release,reqById,links,targetsOf,pathsOf,affectedSlices,testState,testsFor,stateFor,
    dependencyNames,targetName,featureSpec,layers,items,inventory,index,neighbors,impact,scopes,lifecycle};
}

if (typeof module!=='undefined') module.exports={handoffSummary,deliveryModel,recordedValidation,provisional,needsAttention,phaseNames,byPriority,upstreamSlices};
