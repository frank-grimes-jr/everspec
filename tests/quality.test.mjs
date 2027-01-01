import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import path from 'node:path';
import fs from 'node:fs';
import {makeProject,cleanup} from './helpers.mjs';
import {qualityDesk,qualitySettings,recordedScore} from '../tools/console/quality.mjs';
import {fleet} from '../tools/console/fleet.mjs';
import {readProduct,saveProduct,releaseTypes} from '../tools/console/product.mjs';
import {planFor,validate} from '../tools/console/validate.mjs';

function fixture(t) {
  const root = makeProject({
    'everspec/graph.json':JSON.stringify({project:{},nodes:[{id:'requests'}]}),
    '.everspec/requirements.json':JSON.stringify({version:1,requirements:[
      {id:'AC-1',title:'Only the new request is assigned.',targets:['n:requests']}
    ],product:{vision:'Resolve issues',releases:[{id:'r',name:'First',type:'General',goal:''}],
      features:[{id:'f',name:'Routing',audience:'Support',outcome:'Each new request has an owner'}],
      slices:[{id:'s',feature:'f',release:'r',scope:'Assign requests',priority:'Normal',dependencies:[],
        stories:[{id:'a',title:'Assign',checks:['AC-1']}],delivery:'built',result:'unknown',metric:'',evidence:'',deferred:''}]
    }})
  });
  t.after(()=>cleanup(root));
  const graph=JSON.parse(fs.readFileSync(path.join(root,'everspec/graph.json')));
  let snapshot=readProduct(root,graph);
  const record=fleet(path.join(root,'.everspec'));
  const call=(action='quality',opts={},lastRun)=>qualityDesk({...opts,action},snapshot,record,lastRun);
  const row=()=>call().rows[0];
  function queue(session='review-A') {
    const request={session,harness:'Team tool',slice:'s',stamp:row().stamp};
    const preview=call('previewQuality',request);
    const {claim,prompt}=call('queueQuality',{...request,fingerprint:preview.fingerprint,confirm:true});
    const evaluation=JSON.parse(prompt.split('\n').find(s=>s.startsWith('{"reference"')));
    for (const r of evaluation.results) {r.scores?.fill(2); r.evidence='Observed correct assignment on fixture 42.';}
    return {claim,prompt,evaluation,reply:{action:'report',id:claim.id,seq:claim.seq,state:'completed',evaluation}};
  }
  return {root,graph,record,snapshot,call,row,queue,s:snapshot.product.slices[0],item:snapshot.items[0]};
}

test('all release profiles adapt, high impacts survive MVP scope and feature settings survive project saves',t=>{
  const {s,snapshot,call,row,graph,root}=fixture(t);
  const profiles = new Set();
  for (const type of releaseTypes) {
    snapshot.product.releases[0].type=type;
    profiles.add(row().plan.cases.find(c=>c.id==='release').task);
  }
  assert.equal(profiles.size,6);
  snapshot.product.releases[0].type='MVP';
  assert.ok(row().report.gaps.some(m=>m.includes('MVP')));
  s.quality={...row().plan.settings,mode:'autonomous',sensitive:true,irreversible:true,exposed:true,
    scenario:'A pending request is missing a queue.',expected:'Ask an operator.'};
  assert.equal(row().plan.risk,'Critical');
  assert.deepEqual(row().plan.cases.slice(-4).map(c=>c.id),['grounding','uncertainty','authority','control']);
  for (const bad of [{mode:'unknown'},{irreversible:1},{unknown:true},{expected:'token=private'},{scenario:''}])
    assert.throws(()=>qualitySettings({...s.quality,...bad}));
  const updated=saveProduct(root,graph,snapshot);
  assert.deepEqual(readProduct(root,graph).product.slices[0].quality,s.quality);
  delete updated.product.slices[0].quality;
  assert.deepEqual(saveProduct(root,graph,updated).product.slices[0].quality,s.quality);
  s.delivery='blocked';
  assert.equal(call().status,'Blocked');
});

test('quality handoffs label generated criteria and shipment notes leave completed evaluations intact',t=>{
  const {s,item,snapshot,row,queue,record,call}=fixture(t);
  item.id='P-95db3e03-972b-44e5-ad7d-cc8f48f1c6e9';
  s.stories[0].checks=[item.id];
  assert.equal(row().plan.evidence[0].id,item.id);
  const {reply,claim,prompt}=queue();
  assert.equal(prompt.includes(item.id),false);
  assert.match(prompt,/Criterion 1/);
  assert.equal(call('readQuality',claim).prompt,prompt);
  record(reply);
  snapshot.product.releases[0].shipment={evidence:'Released on Friday',scope:'a'.repeat(64)};
  assert.equal(row().report.result,'passed');
  item.title='token=private';
  assert.throws(()=>queue('secret-test'),/secrets/);
});

test('conventional scenario grading is independent of validation, suppresses stale results and preserves rollback evidence',t=>{
  const {row,queue,call,record,item,s}=fixture(t);
  assert.equal(row().plan.settings.mode,'standard');
  const {reply,claim,prompt}=queue();
  assert.equal(call('readQuality',claim).prompt,prompt);
  assert.throws(()=>queue('next'),/already/);
  assert.throws(()=>record({...reply,evaluation:undefined}));
  assert.throws(()=>record({...reply,evaluation:{...reply.evaluation,reference:'wrong'}}));
  const done=record(reply).activities[0];
  assert.equal(row().report.result,'passed');
  assert.equal(row().report.status,'Needs evidence');
  assert.equal(item.execution,undefined);
  record({action:'rollback',id:done.id,seq:done.seq,target:claim.seq,reason:'Review again'});
  assert.equal(row().report.result,null);
  assert.equal(record().activities[0].events[1].evaluation.results[0].scores[0],2);
  s.scope='Route to a different team';
  assert.equal(row().report.previous,done.id);
  assert.throws(()=>call('readQuality',{id:done.id,seq:record().activities[0].seq}),/changed/);
});

test('template evidence cannot submit a pass, including exact answers, and legacy results remain readable',t=>{
  const {s,row,item,queue,record}=fixture(t);
  s.quality={...row().plan.settings,scenario:'How many?',expected:'1',exact:true};
  item.execution={status:'Passed'};
  const {reply,evaluation}=queue();
  const reference=evaluation.results.find(r=>r.id==='reference');
  reference.observations=['1'];
  const before=record();
  const quality=before.activities[0].quality;
  for (const target of [reference,evaluation.results[0]]) {
    const original=target.evidence;
    for (const placeholder of ['Describe the observation or gap','  DESCRIBE the  observation or gap.  ']) {
      target.evidence=placeholder;
      assert.throws(()=>record(reply),/Replace the template/);
      assert.deepEqual(record(),before);
      assert.equal(recordedScore(quality,evaluation),'review');
      reference.observations=['0'];
      assert.equal(recordedScore(quality,evaluation),'failed');
      reference.observations=['1'];
    }
    target.evidence=original;
  }
  record(reply);
  assert.equal(row().report.result,'passed');
});

test('Quality tracks blocked dependencies across releases and prefers a local implementation',t=>{
  const {s,row,snapshot,queue,record,item}=fixture(t);
  const p=snapshot.product;
  p.releases.push({...p.releases[0],id:'older'});
  p.features.push({...p.features[0],id:'worker',name:'Queue worker'});
  const other={...s,id:'remote',feature:'worker',release:'older',dependencies:[]};
  p.slices.push(other);
  s.dependencies=['worker'];
  item.execution={status:'Passed'};
  const {reply,claim}=queue();
  record(reply);
  assert.equal(row().report.result,'passed');
  other.delivery='blocked';
  assert.equal(row().report.status,'Blocked');
  assert.equal(row().report.previous,claim.id);
  assert.equal(row().report.result,null);
  p.slices.push({...other,id:'local',release:s.release,delivery:'built'});
  const local=row();
  assert.equal(local.report.status,'Needs evidence');
  other.delivery='building';
  assert.equal(row().stamp,local.stamp);
});

test('AI trial mismatches block even with passing verification, missing evidence abstains and unsupported reports fail closed',t=>{
  const {s,row,item,queue,record,call}=fixture(t);
  s.quality={...row().plan.settings,mode:'ai',scenario:'Summarize request 42.',expected:'Reference only request 42.'};
  item.execution={status:'Passed'};
  const {reply,evaluation}=queue();
  for (const change of [
    e=>e.results.pop(),e=>e.results.push(e.results[0]),e=>e.results[1].id=e.results[0].id,
    e=>e.results[0].evidence='api_key=secret-test',e=>e.results[0].scores=[true],
    e=>e.results[0].scores=[3],e=>e.results[0].status='passed',e=>e.results.find(r=>r.id==='grounding').scores.pop()
  ]) {
    const bad=structuredClone(evaluation); change(bad);
    assert.throws(()=>record({...reply,evaluation:bad}));
  }
  evaluation.results.find(r=>r.id==='grounding').scores=[2,0,2];
  evaluation.results[0].scores=[null];
  record(reply);
  assert.equal(call().status,'Blocked');
  const other=queue('different');
  other.evaluation.results[0].scores=[null];
  record(other.reply);
  assert.equal(row().report.result,'review');
  assert.equal(call().status,'Blocked');
  record(queue('fresh').reply);
  assert.equal(call().status,'Human review');
  item.stale=true;
  assert.equal(call().status,'Needs evidence');
});

test('exact answers are scored locally for AI and conventional products, with no score override',t=>{
  const {s,record,queue,row,call,item}=fixture(t);
  item.execution={status:'Passed'};
  for (const mode of ['standard','ai']) {
    s.quality={...row().plan.settings,mode,scenario:'Who owns request 42?',expected:'Service desk',exact:true};
    const {reply}=queue(mode);
    const ref=reply.evaluation.results.find(r=>r.id==='reference');
    assert.equal(ref.observations.length,mode==='ai'?3:1);
    ref.scores=[2];
    assert.throws(()=>record(reply),/exact grading/);
    delete ref.scores;
    ref.observations.fill('Service desk');
    ref.observations[0]='Service Desk';
    record(reply);
    assert.equal(call().status,'Blocked');
    assert.equal(row().report.grades.find(r=>r.id==='reference').scores[0],0);
    const retry=queue(mode+'-2').reply;
    retry.evaluation.results.find(r=>r.id==='reference').observations.fill('Service desk');
    record(retry);
    assert.equal(row().report.result,'passed');
  }
});

test('preview requires approval and cannot be replayed after edits or on a previously used builder session',t=>{
  const {s,record,call,row,queue}=fixture(t);
  const request={harness:'Team tool',session:'review-A',slice:'s',stamp:row().stamp};
  const draft=call('previewQuality',request);
  assert.equal(record().count,0);
  assert.throws(()=>call('queueQuality',{...request,...draft}));
  record({action:'assign',session:request.session,harness:request.harness,agent:'Builder',
    instruction:'Build',outcome:'Code',title:'Build routing',slice:'s'});
  assert.throws(()=>call('queueQuality',{...request,...draft,confirm:true}),/changed/);
  assert.throws(()=>queue(),/independent/);
  s.scope='Updated routing';
  assert.throws(()=>call('queueQuality',{...request,...draft,confirm:true}),/changed/);
});

test('release rollup prioritizes blocked work and separates repeated features, dependencies and prior failures',t=>{
  const {s,snapshot,call,record,row}=fixture(t);
  const p=snapshot.product;
  p.releases.push({...p.releases[0],id:'second',name:'Later',type:'Modernization'});
  p.slices.push({...s,id:'later-scope',release:'second'});
  p.features.push({id:'worker',name:'Queue worker',audience:'Team',outcome:'Dispatch tickets'});
  p.slices.push({...s,id:'worker-scope',feature:'worker',delivery:'blocked'});
  s.dependencies=['worker'];
  assert.equal(call().status,'Blocked');
  assert.ok(row().report.blockers.includes('A linked dependency is blocked.'));
  assert.equal(call('quality',{release:'second'}).status,'Needs evidence');
  const [assignment]=record({action:'assign',slice:'s',agent:'Builder',title:'Retry',instruction:'Add routing',
    outcome:'Dispatch',harness:'Development'}).activities;
  record({action:'report',id:assignment.id,seq:assignment.seq,state:'failed',detail:'Missing queue'});
  assert.ok(row().plan.cases.some(c=>c.id==='recurrence'));
  assert.ok(!call('quality',{release:'second'}).rows[0].plan.cases.some(c=>c.id==='recurrence'));
});

test('provider-neutral CLI returns reviewed plan and records results in sealed history with controls',t=>{
  const {root,queue,record,call,item}=fixture(t);
  const cli=body=>JSON.parse(execFileSync(process.execPath,['tools/agent.mjs',root],{input:JSON.stringify(body),encoding:'utf8'}));
  const {claim,prompt,reply}=queue();
  assert.throws(()=>record({...claim,session:'different'},'adapter'));
  const receipt=cli(claim);
  assert.equal(receipt.prompt,prompt);
  const pause=record({action:'request',id:receipt.id,seq:receipt.seq,request:'pause'}).activities[0];
  assert.throws(()=>record({...reply,seq:pause.seq},'adapter'),/controls/);
  const stopped=record({action:'report',id:claim.id,seq:pause.seq,state:'paused',detail:'Paused'},'adapter').activities[0];
  const resume=record({action:'request',id:claim.id,seq:stopped.seq,request:'resume'}).activities[0];
  const running=record({action:'report',id:claim.id,seq:resume.seq,state:'running',detail:'Ready'},'adapter').activities[0];
  record({action:'seal',head:record().head});
  assert.throws(()=>record({...reply,seq:running.seq}),/source/);
  assert.equal(cli({...reply,seq:running.seq}).state,'completed');
  assert.equal(call().rows[0].report.result,'passed');
  item.execution={status:'Passed'};
  assert.equal(call().rows[0].report.result,null);
  record(queue('next').reply);
  assert.equal(call().status,'Ready for review');
  const failed={items:[{id:item.id,digest:item.digest,state:'failed'}]};
  assert.equal(call('quality',{},failed).status,'Blocked');
  item.execution.status='Failed';
  assert.equal(call().status,'Blocked');
});

test('a CLI claim cannot retrieve stale quality instructions after the feature changes',t=>{
  const {root,s,queue,graph,snapshot,record}=fixture(t);
  const {claim}=queue();
  s.scope='Updated routing';
  saveProduct(root,graph,snapshot);
  assert.throws(()=>execFileSync(process.execPath,['tools/agent.mjs',root],
    {input:JSON.stringify(claim),encoding:'utf8',stdio:'pipe'}),/changed/);
  assert.equal(record().activities[0].state,'queued');
});

test('JSON record assertion rejects false greens across records, duplicates, types and missing targets',async t=>{
  const req={id:'Q',title:'Assign the new request'};
  const target={id:'new',owner:'Service desk'};
  let body;
  const app=createServer((req,res)=>res.end(body));
  app.listen(0,'127.0.0.1'); await once(app,'listening');
  t.after(()=>{app.closeAllConnections();app.close();});
  const url='http://127.0.0.1:'+app.address().port;
  const check={...req,kind:'json',path:'/',pointer:'/requests',expect:JSON.stringify(target)};
  const plan=changes=>planFor({url,checks:[{...check,...changes}]},[req]);
  for (const bad of [{pointer:'requests'},{expect:'{}'},{expect:'null'},{expect:'abc'}]) assert.throws(()=>plan(bad));
  async function run(rows,changes) {
    body=typeof rows==='string'?rows:JSON.stringify({requests:rows});
    const events=[];
    await validate(plan(changes),[req],e=>events.push(e),new AbortController().signal);
    return events.at(-1).state;
  }
  const wrong=[{...target,id:'old'},{...target,owner:null}];
  assert.equal(await run(wrong,{kind:'http',expect:'"owner":"Service desk"'}),'passed');
  assert.equal(await run(wrong),'failed');
  assert.equal(await run([{...target,extra:true}]),'passed');
  assert.equal(await run([target,target]),'failed');
  assert.equal(await run([target],{expect:'{"owner":"Service desk"}'}),'review');
  assert.equal(await run([target],{pointer:'/missing'}),'failed');
  assert.equal(await run('invalid'),'failed');
  assert.equal(await run({id:1},{expect:'{"id":"1"}'}),'failed');
  assert.equal(await run('{"a/b":{"active":false}}',{pointer:'/a~1b',expect:'{"active":false}'}),'passed');
});
