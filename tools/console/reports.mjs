import { createHash } from 'node:crypto';
import delivery from './delivery.js';
import agents from './agent-index.js';
import build from '../../skills/everspec/assets/ui/45-build.js';
import { InputError } from './github.mjs';
import { qualityDesk } from './quality.mjs';

export function selectScope(product,{slice,feature,release}) {
  if (release && !product.releases.some(r=>r.id===release)) throw new InputError('Unknown release. Check releases.');
  const matches=product.slices.filter(s=>(!slice || s.id===slice) && (!feature || feature===s.feature) &&
    (!release || release===s.release));
  if (slice || feature) {
    if (!matches.length) throw new InputError('Unknown feature scope. Check features for the release.');
    if (matches.length!==1) throw new InputError('This feature spans releases. Supply release or slice.');
    return matches[0];
  }
}

export const reportActions = ['summary','lifecycle','readiness','blockers','next','dependencies','impact',
  'attention','conflicts','workload','recommend','handoffBuild','handoffQA','starter'];

export function projectReport(body,graph,snapshot,config,journal,live,insights) {
  const {product,items,revision,changedShipments=[]}=snapshot;
  const focus=selectScope(product,body);
  const releaseId=focus?.release || body.release;
  const validation=delivery.recordedValidation(items,config.lastRun);
  if (live?.active) for (const event of live.events) validation.set(event.id,delivery.provisional(event.state));
  const model=delivery.deliveryModel(graph,()=>product,items,validation);
  const {action}=body;
  if (['handoffBuild','handoffQA','starter'].includes(action)) {
    if (!releaseId) throw new InputError('Choose a release or one feature scope.');
    const rows=focus?[focus]:product.slices.filter(s=>s.release===releaseId).sort(delivery.byPriority);
    const spec=rows.map(model.featureSpec).join('\n\n');
    if (!spec || spec.length>64000) throw new InputError('Choose a nonempty scope of up to 64,000 characters.');
    if (action==='starter') return {revision,...build.starter(spec,()=>{})};
    const role=action==='handoffQA'?'qa':'build';
    const prompt=build.handoffText({...body,spec,role});
    const fingerprint=createHash('sha256').update(prompt).digest('hex');
    const release=product.releases.find(r=>r.id===releaseId);
    const assignment={revision,agent:body.agent,harness:build.harnesses[body.harness][0],
      ...delivery.handoffSummary(role,focus?model.feature(focus).name:release.name,focus?.scope || release.goal || release.name),fingerprint,
      ...(focus?{slice:focus.id,outcome:model.feature(focus).outcome}:{release:releaseId,outcome:release.goal || release.name})};
    return {revision,prompt,fingerprint,assignment};
  }
  const scopes=model.scopes();
  const selected=scopes.filter(s=>focus?s.id===focus.id:!releaseId || s.release===releaseId);
  const describe=s=>({slice:s.id,release:s.release,feature:s.feature,name:s.name,delivery:s.delivery});
  if (action==='dependencies') return {revision,features:selected.map(s=>({...describe(s),
    upstream:s.upstream.map(describe),downstream:scopes.filter(t=>t.upstream.includes(s)).map(describe)}))};
  if (action==='impact') {
    const component=id=>({id,name:model.targetName(id),paths:model.index.get(id).paths || [],
      links:[...model.neighbors.get(id)].map(([target,relations])=>({target,relations:[...relations]}))});
    return {revision,features:selected.map(s=>{
      const {mapped,adjacent}=model.impact(s);
      return {...describe(s),paths:s.paths,criteria:model.links(s).map(r=>r.id),
        mapped:[...mapped].map(component),adjacent:[...adjacent].map(component)};
    })};
  }
  const view=journal();
  const prefs=config.workspace?.agents || {minutes:30,archived:[]};
  const fleet=agents.fleetModel(view.activities,scopes,prefs);
  const matches=row=>(!releaseId || row.releaseId===releaseId) && (!focus || row.a.slice===focus.id) &&
    (!body.phase || row.phase===body.phase);
  const task=({a,releaseId,phase,issues,overlaps,overlapCount=0})=>({id:a.id,seq:a.seq,title:a.title,state:a.state,overlapCount,
    release:releaseId,slice:a.slice,agent:a.agent,harness:a.harness,phase,issues,overlaps});
  const alerts=fleet.alerts.filter(matches).map(task);
  const meta={revision,head:view.head};
  if (action==='attention') return {...meta,alerts};
  if (action==='conflicts') {
    const offset=body.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset<0) throw new InputError('Choose a nonnegative peer offset.');
    return {...meta,offset,conflicts:fleet.alerts.filter(row=>matches(row) && row.overlapCount && (!body.id || body.id===row.a.id))
      .map(row=>({...task(row),overlaps:fleet.overlapPage(row,offset)}))};
  }
  if (action==='workload') return {...meta,agents:[...fleet.agents.values()].filter(a=>a.rows.some(matches))
    .map(a=>{
      const rows=a.rows.filter(matches);
      return {agent:a.agent,harness:a.harness,open:rows.filter(r=>!r.ended).length,
        running:rows.filter(r=>r.a.state==='running').length,queued:rows.filter(r=>r.a.state==='queued').length,
        flagged:rows.filter(r=>!r.archived && r.issues.length).length,assignments:rows.map(task)};
    })};
  if (action==='recommend') return {...meta,candidates:fleet.suggest(focus?.id,body.phase || 'Build',
    agents.suggestedReviewer(insights,focus?.id,body.phase))
    .map(({rows,...person})=>person)};
  const releases=product.releases.filter(r=>!releaseId || r.id===releaseId).map(r=>{
    const quality=qualityDesk({action:'quality',release:r.id},snapshot,()=>view,config.lastRun);
    const {rows,states,shipment,ready,changed,objection}=model.lifecycle(r.id,changedShipments.includes(r.id),quality.status);
    const blockers=[],steps=[];
    const add=(slice,phase,reason,blocked=false)=>{
      const step={release:r.id,slice,phase,reason};
      steps.push(step);
      if (blocked) blockers.push(step);
    };
    if (!rows.length) add(null,'Plan','Add a feature and its acceptance criteria.');
    const features=rows.map(({s,...phases})=>{
      const scope=scopes.find(t=>t.id===s.id);
      for (const dep of scope.upstream) if (dep.delivery==='blocked') add(s.id,'Build','Blocked dependency: '+dep.name,true);
      if (s.delivery==='blocked') add(s.id,'Build','Resolve the recorded implementation blocker.',true);
      const tests=phases.Validate[0];
      if (tests==='failed' || tests==='review') add(s.id,'Validate',phases.Validate[1],true);
      if (phases.Plan[0]!=='complete') add(s.id,'Plan','Link each story to acceptance criteria.');
      else if (phases.Design[0]!=='complete') add(s.id,'Design','Map criteria or link implementation paths.');
      else if (['planned','building'].includes(s.delivery)) add(s.id,'Build','Finish the scoped implementation.');
      else if (s.delivery==='built' && (tests==='pending' || model.testsFor(s)==='partial')) add(s.id,'Validate','Check the linked criteria.');
      if (['review','failed'].includes(phases.Observe[0])) add(s.id,'Observe',phases.Observe[1],true);
      else if (states.Release==='complete' && phases.Observe[0]!=='complete') add(s.id,'Observe','Record the measured outcome.');
      return {...describe(scope),state:model.stateFor(s),phases,criteria:model.links(s).map(c=>({id:c.id,state:model.testState(c)}))};
    });
    if (changed) add(null,'Release','Shipment evidence covers an earlier scope.',true);
    if (quality.status==='Blocked') add(null,'Validate','Review blocked Quality Engineer evidence.',true);
    if (objection && !blockers.length) add(null,'Release',objection,true);
    if (ready && !blockers.length && !r.shipment) add(null,'Release','Review the evidence with a human before recording shipment.');
    const result={id:r.id,name:r.name,states,shipment,readyForHumanReview:ready && !blockers.length,
      attentionSlices:features.filter(f=>delivery.needsAttention(f.state)).map(f=>f.slice),
      nextAction:objection || blockers[0]?.reason || steps[0]?.reason || shipment,scopeChanged:changed,features,quality:quality.status};
    if (action==='lifecycle') return result;
    return {...result,blockers,steps};
  });
  if (action==='blockers') return {...meta,blockers:releases.flatMap(r=>r.blockers),alerts};
  if (action==='next') return {...meta,steps:releases.flatMap(r=>r.steps).sort((a,b)=>
    Number(releases.some(r=>r.blockers.includes(b)))-Number(releases.some(r=>r.blockers.includes(a)))),alerts};
  return {...meta,releases,...(action==='summary'?{project:graph.project.name,alerts,
    active:fleet.rows.filter(r=>matches(r)&&!r.ended).map(task)}:{})};
}
