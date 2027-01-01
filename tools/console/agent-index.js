// Derived from reported activity only. Assignment signals never mutate delivery or validation.
const agentKey = a=>JSON.stringify([a.harness,a.agent]);
function assignmentPhase(a) {
  if (a.source==='runner' || a.quality) return 'Validate';
  if (a.review) return 'Observe';
  return a.phase || '';
}
function fleetModel(activities,scopes,prefs,now=Date.now()) {
  const byId = new Map(scopes.map(s=>[s.id,s]));
  const archived = new Set(prefs.archived);
  const agents = new Map();
  const rows = activities.map(a=>{
    const scope = byId.get(a.slice);
    const phase = assignmentPhase(a);
    const ended = ['completed','cancelled','failed'].includes(a.state);
    const issues = [];
    const issue = (label,reason,next,section)=>issues.push({label,reason,next,section});
    if (a.request) issue('Waiting for '+a.request,'The harness has yet to confirm the request.',
      'The last reported state still applies.','Timeline');
    if (a.state==='failed') issue('Failed','Compare the last report with the expected outcome.',
      'Check what failed before assigning a follow-up.','Evidence');
    if (a.evaluation && !a.detail?.startsWith('Evaluation passed.')) issue('Check evaluation',
      'The evaluation finished with a failure or inconclusive result.','Check the recorded findings.','Evidence');
    if (a.state==='review') issue('Decision required',a.source==='runner'?'Some criteria still need a manual check.':'Review the latest report.',
      a.source==='runner'?'Open Validate to complete them.':'Confirm the next step with the agent.','Evidence');
    if (a.state==='paused' && !a.request) issue('Paused','Check the reason for the pause.','Confirm it is resolved before resuming.','Timeline');
    const stale = a.state==='running' && prefs.minutes>0 && now-a.at>=prefs.minutes*60000;
    if (stale) issue('Stale update','No report in at least '+prefs.minutes+' minutes.','Confirm progress with the harness.','Timeline');
    // A planned prerequisite can be normal parallel work. Keep it in Dependencies.
    const blocker = scope?.upstream?.find(s=>s.delivery==='blocked');
    if (!ended && scope?.delivery==='blocked') issue('Feature blocked',scope.name+' is marked blocked.',
      'Check the feature and its prerequisites before continuing.','Dependencies');
    else if (!ended && blocker) issue('Dependency blocked',blocker.name+' is marked blocked.',
      'Confirm this work can proceed.','Dependencies');
    const key = agentKey(a);
    if (!agents.has(key)) agents.set(key,{agent:a.agent,harness:a.harness,rows:[]});
    const row = {a,scope,releaseId:scope?.release || a.release,key,phase,ended,stale,archived:ended && archived.has(a.seq),issues,overlaps:[]};
    agents.get(key).rows.push(row);
    return row;
  });
  // Flag possible competing edits only when independent agents are reporting active
  // work on the same scope, directly mapped component, or overlapping file paths.
  const editing = rows.filter(r=>r.scope && r.a.state==='running' && ['Build','Design'].includes(r.phase));
  const inside = (a,b)=>a===b || a.startsWith(b.replace(/\/$/,'')+'/');
  for (let i=0;i<editing.length;i++) {
    const x = editing[i];
    for (let j=0;j<i;j++) {
      const y = editing[j];
      if (x.key===y.key) continue;
      const a=x.scope,b=y.scope;
      const shared = a.id===b.id ? a.name : a.targets.find(t=>b.targets.includes(t)) ||
        a.paths.find(p=>b.paths.some(q=>inside(p,q)||inside(q,p)));
      if (!shared) continue;
      for (const [row,peer] of [[x,y],[y,x]]) {
        if (!row.overlaps.length) row.issues.push({label:'Potential overlap',reason:'Another agent is working on related scope.',
          next:'Compare the assignments before assuming a conflict.',section:'Dependencies'});
        row.overlaps.push({id:peer.a.id,agent:peer.a.agent,shared});
      }
    }
  }
  const alerts = rows.filter(r=>!r.archived && r.issues.length);
  for (const agent of agents.values()) {
    const count=state=>agent.rows.filter(r=>r.a.state===state).length;
    agent.running=count('running');
    agent.queued=count('queued');
    agent.open=agent.rows.filter(r=>!r.ended).length;
    agent.flagged=agent.rows.filter(r=>r.issues.length && !r.archived).length;
  }
  function suggest(id,phase,reuse='') {
    if (!phase) return [];
    const focus = byId.get(id);
    const candidates = [];
    for (const agent of agents.values()) {
      if (agent.flagged) continue;
      const completed = agent.rows.filter(r=>r.a.source!=='runner' && !r.a.review && !r.a.quality &&
        r.a.state==='completed' && r.phase===phase);
      if (!completed.length) continue;
      const related = focus && completed.some(r=>r.scope?.feature===focus.feature);
      const recommended=!!reuse && reuse===agent.agent+' · '+agent.harness;
      candidates.push({...agent,related:!!related,recommended,completed:completed.length});
    }
    return candidates.sort((a,b)=>a.open-b.open || Number(b.recommended)-Number(a.recommended) || Number(b.related)-Number(a.related) ||
      b.completed-a.completed || a.agent.localeCompare(b.agent));
  }
  return {rows,alerts,agents,suggest};
}
