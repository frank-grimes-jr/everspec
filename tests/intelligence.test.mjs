import {test as nodeTest} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeProject, cleanup } from './helpers.mjs';
import { fleet } from '../tools/console/fleet.mjs';
import { observer } from '../tools/console/observer.mjs';
import { withIntelligence } from '../tools/console/intelligence-store.mjs';
import { day, defaults } from '../tools/console/intelligence.mjs';

const launcher = Number(process.versions.node.split('.')[0]) >= 24;
const test = launcher ? nodeTest : nodeTest.skip;
const { DatabaseSync } = launcher ? await import('node:sqlite') : {};
function inspect(folder,query) {
  const db = new DatabaseSync(path.join(folder,'intelligence.db'),{readOnly:true});
  try { return db.prepare(query).all().map(row=>({...row})); }
  finally { db.close(); }
}

function fixture(t) {
  const root = makeProject({'.everspec/requirements.json':'{}'});
  t.after(() => cleanup(root));
  const folder = path.join(root,'.everspec');
  const record = fleet(folder);
  const slice = {id:'market',feature:'loot',release:'first',stories:[{checks:['A1']}],delivery:'built',result:'unknown'};
  const input = {
    snapshot:{ revision:'v1',items:[{id:'A1',digest:'v1',title:'The merchant debits the player once.'}],
      product:{releases:[{id:'first',name:'Economy'},{id:'next',name:'Guilds'}],
        features:[{id:'loot',name:'Treasure rewards'}],slices:[slice]} }
  };
  let offset = 0;
  const create = () => observer(folder,record,() => Date.now()+offset);
  const run = create();
  const call = (action='observe',details={}) => run({action,...details},() => input);
  const decide = (view,choice,kind='skill') => call('observeDecision',{id:view.cards.find(c=>c.kind===kind).id,
    signature:view.cards.find(c=>c.kind===kind).signature,version:view.version,choice});
  const configure = (view,change,clear=false) => call('observeSettings',{policy:view.policy,config:{...view.config,...change},clear});
  const draft = (view,kind='skill') => call('observeDraft',{id:view.cards.find(c=>c.kind===kind).id,version:view.version});
  function assign(session='test',state='failed',fields={}) {
    const [a] = record({action:'assign',harness:'Local',agent:'Reviewer',instruction:'Private summary',
      outcome:'Keep private',title:'Check merchant',slice:'market',session,...fields}).activities;
    return record({action:'report',id:a.id,seq:a.seq,state,detail:'Private details'}).activities[0];
  }
  return {root,folder,input,record,call,create,assign,decide,configure,draft,days:n => {offset=n*day;}};
}

test('release assignments are distinct from project-wide work with the same title', t => {
  const {assign,folder,call,configure} = fixture(t);
  const local = assign('one','failed',{slice:'',release:'next'});
  assign('two','failed',{slice:''});
  const all = call();
  const releaseCard = all.cards.find(c=>c.release==='next');
  assert.equal(releaseCard.samples,1);
  assert.equal(releaseCard.releaseName,'Guilds');
  assert.deepEqual(inspect(folder,"SELECT release, slice FROM activities WHERE release IS NOT NULL"),[{release:'next',slice:null}]);
  configure(all,{release:'next'});
  assert.deepEqual(call().timeline.map(t=>t.id),[local.id]);
});

test('the Observer leaves the journal untouched and counts sessions, not status events', t => {
  const {input,record,folder,call,assign} = fixture(t);
  const initial = call();
  assert.deepEqual(initial.cards.map(c=>[c.kind,c.starter]),[['skill',true],['agent',true],['outcome',false]]);
  assert.deepEqual(fs.readdirSync(folder).sort(),['intelligence.db','requirements.json']);
  const a = assign('same','running');
  record({action:'report',id:a.id,seq:a.seq,state:'completed',detail:'Internal evidence'});
  assign('same','completed');
  assert.equal(call().cards[0].starter,true);
  assign('other','failed',{agent:'Builder'});
  const before = record().head;
  const view = call();
  assert.equal(view.stats.sessions,2);
  assert.equal(view.stats.assignments,3);
  assert.equal(view.cards[0].starter,false);
  assert.equal(view.cards[0].confidence,'Moderate');
  assert.equal(view.cards[1].reuse,'Reviewer · Local');
  assert.doesNotMatch(JSON.stringify(view),/Private details|Private summary|Internal evidence|Keep private/);
  assert.equal(record().head,before);
  assert.equal(inspect(folder,'SELECT * FROM sessions').length,2);
  assert.equal(inspect(folder,'SELECT * FROM activities').length,3);
  const observations = inspect(folder,'SELECT * FROM observations');
  assert.ok(observations.length > 3);
  call();
  assert.deepEqual(inspect(folder,'SELECT * FROM observations'),observations);
  assert.deepEqual(call('observe',{version:view.version}),{unchanged:true});
  input.registry = {skills:[{name:'item-review',checks:[{id:'A1'}]}]};
  const changed = call('observe',{version:view.version});
  assert.equal(changed.cards[0].reuse,'item-review');
  assert.equal(changed.cards[0].samples,3);
  assert.match(call('observeDraft',{id:changed.cards[0].id,version:changed.version}).file,/^docs\/workflows\//);
});

test('a new feature with only an outcome gets an actionable starter pair', t => {
  const {input,call,draft,configure} = fixture(t);
  Object.assign(input.snapshot.product.slices[0],{stories:[],delivery:'planned'});
  input.snapshot.product.features[0].outcome='Players receive their treasure once.';
  const first=call();
  assert.deepEqual(first.cards.map(c=>[c.kind,c.starter]),[['skill',true],['agent',true]]);
  assert.match(draft(first,'agent').guide,/Players receive their treasure once/);
  assert.match(draft(first).guide,/measurable acceptance criterion/);
  configure(first,{checks:false});
  assert.equal(call().cards.length,0);
});

test('a completed builder is not a reviewer and the draft preserves numerical targets', t => {
  const {input,assign,call,draft} = fixture(t);
  assign('first','completed',{agent:'Builder'});
  input.snapshot.items[0].title='With gold >= 100 and cost < 50, subtract the exact price.';
  const view = call();
  assert.equal(view.cards[1].reuse,'');
  assert.match(draft(view).guide,/gold >= 100 and cost < 50/);
  assert.throws(()=>call('observeDecision',{id:view.cards[0].id,version:view.version,choice:'approve',signature:'wrong'}),/Draft changed/);
});

test('local checks require a matching digest, independent results stay separate and stale checks are ignored', t => {
  const {input,call,days} = fixture(t);
  input.lastRun = {at:Date.now(),items:[{id:'A1',state:'failed',digest:'stale'}]};
  assert.equal(call().stats.checks,0);
  input.lastRun.items[0].digest='v1';
  assert.equal(call().cards[0].confidence,'Early');
  input.snapshot.items[0].execution={status:'Passed'};
  assert.deepEqual(call().cards[0].checks.map(c=>c.source),['Local','Independent']);
  days(31);
  assert.equal(call().cards[0].checks.length,1);
  input.snapshot.items[0].execution.stale=true;
  assert.equal(call().stats.checks,0);
});

test('review gates, stale tabs, repo changes and safe portable product artifacts', t => {
  const {input,assign,call,decide,draft,folder} = fixture(t);
  assign();
  input.repo='owner/nightcap';
  input.snapshot.product.features[0].name='../../Treasure reward <script>';
  const view=call();
  const preview=draft(view);
  assert.equal(preview.patch,undefined);
  assert.equal(preview.pr,undefined);
  assert.match(preview.guide,/insufficient capacity/);
  assert.throws(()=>decide(view,'adopt'),/Review/);
  decide(view,'approve');
  assert.throws(()=>draft(view),/changed/);
  const approved=call();
  const skill=draft(approved);
  assert.match(skill.file,/^\.agents\/skills\/[a-z0-9-]+\/SKILL\.md$/);
  assert.match(skill.pr,/owner\/nightcap/);
  assert.match(skill.pr,/draft PR/);
  assert.doesNotMatch(skill.pr,/Private summary|Private details|<script>|Keep private/);
  assert.doesNotMatch(fs.readFileSync(path.join(folder,'intelligence.db'),'utf8'),/Private|Treasure|nightcap|Reviewer/);
  decide(approved,'approve','agent');
  const agent=draft(call(),'agent');
  assert.match(agent.file,/^docs\/agents\/[a-z0-9-]+\.md$/);
  assert.match(agent.guide,/read-only/);
  const cwd=makeProject({});
  t.after(()=>cleanup(cwd));
  execFileSync('git',['init','-q'],{cwd});
  for (const artifact of [skill,agent]) {
    for (const args of [['apply','--check','-'],['apply','-']]) execFileSync('git',args,{cwd,input:artifact.patch});
    assert.equal(fs.readFileSync(path.join(cwd,artifact.file),'utf8').replace(/\r\n/g,'\n'),artifact.guide);
  }
  const prev=call();
  input.repo='owner/other';
  assert.throws(()=>draft(prev),/changed/);
  assert.equal(draft(call()).pr,undefined);
  input.repo=undefined;
  input.snapshot.items[0].title='password=hiddenValue';
  assert.doesNotMatch(draft(call()).guide,/hiddenValue/);
  decide(call(),'approve');
  assert.equal(draft(call()).pr,'');
});

test('dismissal, snooze, project isolation, configurable scope and decision expiry survive reopening',t=>{
  const {input,call,create,assign,decide,configure,days,folder} = fixture(t);
  assign();
  const before=call();
  decide(before,'dismiss');
  assert.throws(()=>decide(before,'restore'),/changed/);
  assert.equal(create()({action:'observe'},()=>input).cards[0].status,'dismissed');
  assert.equal(fixture(t).call().history.length,0);
  decide(call(),'restore');
  decide(call(),'snooze');
  assert.equal(call().cards[0].status,'later');
  days(8);
  assert.equal(call().cards[0].status,'open');
  configure(call(),{release:'next',retention:7});
  assert.equal(call().cards.length,0);
  assert.equal(call().stats.assignments,0);
  assert.equal(inspect(folder,'SELECT * FROM decisions').length,0);
  configure(call(),{release:'',agents:false});
  assert.equal(call().stats.assignments,0);
  assert.throws(()=>configure(call(),{days:9999}));
  configure(call(),{enabled:false});
  const paused=create()({action:'observe'},()=>assert.fail('Paused Observer loaded product data'));
  assert.equal(paused.cards.length,0);
  assert.throws(()=>configure(before,{enabled:true}),/changed/);
});

test('adoption captures a baseline and compares only new finished work in the same scope',async t=>{
  const {call,assign,decide,record,folder}=fixture(t);
  assign();
  const running=assign('earlier','running');
  decide(call(),'approve','agent');
  decide(call(),'adopt','agent');
  await new Promise(resolve=>setTimeout(resolve,20));
  record({action:'report',id:running.id,seq:running.seq,state:'completed',detail:'Pre-existing task'});
  assign('later','completed');
  assign('unrelated','failed',{slice:undefined,title:'Unrelated'});
  const card=call().cards.find(c=>c.kind==='agent' && c.slice==='market');
  assert.equal(card.status,'adopted');
  assert.equal(card.impact.total,1);
  assert.equal(card.impact.failures,1);
  assert.equal(card.impact.subsequent,1);
  assert.equal(card.impact.failed,0);
  assert.equal(inspect(folder,'SELECT * FROM adoptions').length,1);
  assert.equal(inspect(folder,'SELECT * FROM impact_metrics WHERE subsequent = 1').length,1);
});

test('corrupt settings and journal errors block exports and do not overwrite history', t=>{
  const {call,folder,assign,decide,draft,configure}=fixture(t);
  assign();
  decide(call(),'approve');
  const previous=call();
  fs.writeFileSync(path.join(folder,'agent-head.json'),'{}');
  assert.throws(()=>draft(previous),/verified/);
  configure(previous,{agents:false},true);
  assert.equal(call().history.length,0);
  const file=path.join(folder,'intelligence.db');
  fs.writeFileSync(file,'invalid');
  assert.throws(()=>call(),/unavailable/);
  assert.equal(fs.readFileSync(file,'utf8'),'invalid');
});

test('legacy decisions and the last local run migrate exactly once, even across clear and restart',t=>{
  const {folder,call,input,create,configure} = fixture(t);
  const at = Date.now();
  const decision = {id:'a'.repeat(24),kind:'agent',signature:'b'.repeat(64),context:'c'.repeat(64),
    at,total:1,failures:0,action:'adopt'};
  const config = {...defaults,days:7};
  const file = path.join(folder,'intelligence.json');
  fs.writeFileSync(file,JSON.stringify({version:1,config,history:[decision]}));
  fs.writeFileSync(path.join(folder,'console.json'),JSON.stringify({plan:{url:'private endpoint'},
    lastRun:{at,items:[{id:'A1',digest:'d'.repeat(64),state:'passed'}]}}));
  const first=call();
  assert.deepEqual(first.history,[decision]);
  assert.deepEqual(first.config,config);
  assert.equal(first.validationHistory.runs,1);
  const exported=call('observeExport',{policy:first.policy});
  assert.equal(exported.check_results.length,1);
  assert.doesNotMatch(JSON.stringify(exported),/private endpoint|merchant|Treasure/);
  configure(first,{},true);
  assert.equal(call().validationHistory.runs,1);
  const view=call();
  call('observeSettings',{policy:view.policy,config:view.config,clearHistory:true});
  const again=create()({action:'observe'},()=>input);
  assert.deepEqual(again.history,[]);
  assert.equal(again.validationHistory.runs,0);
  assert.equal(inspect(folder,'PRAGMA integrity_check')[0].integrity_check,'ok');
});

test('bad legacy data, a linked DB and newer schema versions fail closed',t=>{
  const {call,folder}=fixture(t);
  const file=path.join(folder,'intelligence.json');
  fs.writeFileSync(file,'{bad');
  assert.throws(()=>call(),/unavailable/);
  assert.equal(fs.readFileSync(file,'utf8'),'{bad');
  fs.writeFileSync(file,JSON.stringify({version:1,config:defaults,history:[]}));
  call();
  const target=path.join(folder,'intelligence.db');
  const link=target+'.copy';
  let simulated;
  try { fs.linkSync(target,link); }
  catch (error) {
    if (!['EACCES','EPERM'].includes(error.code)) throw error;
    t.diagnostic('Host disallows hard links. Simulating the additional link in the database metadata.');
    const original=fs.lstatSync;
    simulated=t.mock.method(fs,'lstatSync',(name,...args)=>{
      const stat=original(name,...args);
      if (name === target) stat.nlink=2;
      return stat;
    });
  }
  assert.throws(()=>call(),/unavailable/);
  if (simulated) simulated.mock.restore();
  else fs.unlinkSync(link);
  const db=new DatabaseSync(target);
  try { db.exec('PRAGMA user_version=99'); } finally { db.close(); }
  assert.throws(()=>call(),/unavailable/);
  assert.equal(inspect(folder,'PRAGMA user_version')[0].user_version,99);
});

test('validation is atomic, versioned, scoped at run time, and subject to retention and pause',t=>{
  const {input,call,folder,configure,days}=fixture(t);
  const scope=input.snapshot.product.slices[0];
  input.snapshot.product.slices.push({...scope,id:'another'});
  const run = (id,items)=>withIntelligence(folder,Date.now(),store=>store.record(id,{at:Date.now(),items},input.snapshot));
  const check = {id:'A1',digest:'a'.repeat(64),state:'passed'};
  assert.throws(()=>run('invalid',[check,check]),/unavailable/);
  assert.equal(inspect(folder,'SELECT * FROM validation_runs').length,0);
  run('first',[check,{...check,id:'A2',state:'failed'}]);
  run('second',[{...check,digest:'b'.repeat(64),state:'review'}]);
  assert.equal(inspect(folder,"SELECT DISTINCT digest FROM check_results WHERE criterion='A1'").length,2);
  const view = call();
  assert.deepEqual({...view.validationHistory},{runs:2,passed:1,failed:1,review:1});
  configure(view,{release:'first'});
  assert.deepEqual({...call().validationHistory},{runs:2,passed:1,failed:0,review:1});
  configure(call(),{release:'next'});
  scope.release='next';
  assert.equal(call().validationHistory.runs,0);
  configure(call(),{enabled:false,release:''});
  run('paused',[check]);
  configure(call(),{enabled:true,checks:false});
  run('disabled',[check]);
  assert.equal(call().validationHistory,undefined);
  configure(call(),{checks:true,retention:7});
  assert.equal(call().validationHistory.runs,2);
  days(8);
  assert.equal(call().validationHistory.runs,0);
  assert.equal(inspect(folder,'SELECT * FROM check_scopes').length,0);
  assert.equal(inspect(folder,'SELECT * FROM check_results').length,0);
});

test('a closed project backup restores decisions and observation after corruption',t=>{
  const {call,folder,assign,decide,create,input}=fixture(t);
  assign();
  decide(call(),'approve');
  const approved=call();
  const db=path.join(folder,'intelligence.db');
  const backup=path.join(folder,'backup.db');
  fs.copyFileSync(db,backup);
  fs.writeFileSync(db,'broken');
  assert.throws(()=>call(),/unavailable/);
  assert.equal(fs.readFileSync(db,'utf8'),'broken');
  fs.copyFileSync(backup,db);
  const restored=create()({action:'observe'},()=>input);
  assert.equal(restored.policy,approved.policy);
  assert.equal(restored.cards[0].status,'approved');
  assert.deepEqual(inspect(folder,'PRAGMA foreign_key_check'),[]);
  decide(restored,'restore');
  assert.equal(call().cards[0].status,'open');
});

function requestReview(setup) {
  const {call} = setup;
  const first=call();
  const targets=first.cards.filter(c=>c.kind==='skill' && c.slice && !c.reviewId).map(c=>c.id);
  const request={version:first.version,targets,harness:'My harness',session:'alias'};
  const preview=call('previewReview',request);
  const result=call('queueReview',{...request,confirm:true,fingerprint:preview.fingerprint});
  const finding={reference:JSON.parse(result.prompt.split('\n').find(l=>l.startsWith('{"reference"'))).reference,
    kind:'skill',title:'Duplicate debit check',evidence:['E1'],reason:'Check repeated debit attempts.',trial:'Replay a debit twice. Verify a single charge.'};
  return {first,request,preview,...result,finding};
}

test('reviews need fresh authorization, retain an audit trail and never count their own activity',t=>{
  const setup=fixture(t);
  const {call,record,assign,input,decide,draft}=setup;
  assign('one','failed');
  const before=call();
  const details={version:before.version,targets:[before.cards[0].id],harness:'my tool'};
  assert.throws(()=>call('queueReview',details),/confirm/);
  assert.throws(()=>call('previewReview',{...details,targets:['bogus']}),/feature suggestion/);
  const {claim,preview,prompt,request,finding}=requestReview(setup);
  assert.doesNotMatch(prompt,/Private summary|Private details|Keep private|alias|Internal evidence/);
  assert.match(prompt,/merchant debits/);
  assert.equal(claim.fingerprint,preview.fingerprint);
  assert.equal(record().activities[0].state,'queued');
  assert.equal(call().stats.assignments,1);
  assert.throws(()=>call('queueReview',{...request,confirm:true,fingerprint:claim.fingerprint}),/changed/);
  const latest={...request,version:call().version};
  const fresh=call('previewReview',latest);
  assert.notEqual(fresh.fingerprint,claim.fingerprint);
  assert.throws(()=>call('queueReview',{...latest,confirm:true,fingerprint:fresh.fingerprint}),/already active/);
  assert.throws(()=>call('queueReview',{...latest,harness:'Other',confirm:true,fingerprint:fresh.fingerprint}),/confirm/);
  const {id,seq}=claim;
  assert.equal(call('readReview',{id,seq}).prompt,prompt);
  const finish=f=>record({action:'report',id,seq,state:'completed',finding:f});
  assert.throws(()=>finish({...finding,evidence:['E7']}),/evidence/);
  assert.throws(()=>finish({...finding,trial:'password=hiddenValue'}),/credentials/);
  assert.throws(()=>finish({...finding,reference:'wrong'}),/reference/);
  assert.throws(()=>finish({...finding,run:'install'}));
  assert.throws(()=>finish(undefined));
  const completed=finish(finding);
  assert.equal(completed.activities[0].finding.title,finding.title);
  assert.equal(call().stats.assignments,1);
  const report=call();
  assert.equal(report.cards[0].reviewId,id);
  assert.equal(inspect(setup.folder,'SELECT * FROM findings').length,1);
  assert.doesNotMatch(fs.readFileSync(path.join(setup.folder,'intelligence.db'),'utf8'),/Duplicate debit check|Replay a debit|merchant debits/);
  assert.equal(report.cards[0].status,'open');
  assert.equal(draft(report).patch,undefined);
  assert.match(draft(report).guide,/Replay a debit twice/);
  decide(report,'approve');
  assert.ok(draft(call()).patch);
  input.repo='other/project';
  assert.ok(!call().cards.some(c=>c.reviewId));
  assert.throws(()=>call('readReview',{id,seq}));
  record({action:'rollback',id,seq:completed.activities[0].seq,target:seq,reason:'Repeat review'});
  assert.equal(record().activities[0].finding,undefined);
  assert.equal(record().activities[0].events[1].finding.title,finding.title);
});

test('adapter reviews respect control acknowledgments, multiple scopes, source and immutable history', t=>{
  const setup=fixture(t);
  const {record,input,call,folder}=setup;
  const p=input.snapshot.product;
  p.features.push({id:'trade',name:'Player trade',outcome:'Each player receives one item.'});
  p.slices.push({...p.slices[0],id:'swap',feature:'trade'});
  const {claim,prompt,finding}=requestReview(setup);
  assert.match(prompt,/Player trade/);
  assert.throws(()=>record({...claim,harness:'wrong'},'adapter'));
  const a=record(claim,'adapter').activities[0];
  const {id}=a;
  const pause=record({action:'request',request:'pause',id,seq:a.seq}).activities[0];
  const reply={action:'report',id,seq:pause.seq,state:'completed',finding:{...finding,kind:'agent',evidence:['E1','E2']}};
  assert.throws(()=>record(reply,'adapter'),/controls/);
  const stopped=record({action:'report',id,seq:pause.seq,state:'paused',detail:'Paused'},'adapter').activities[0];
  const pending=record({action:'request',id,seq:stopped.seq,request:'resume'}).activities[0];
  const live=record({action:'report',id,seq:pending.seq,state:'running',detail:'Ready'},'adapter').activities[0];
  record({action:'seal',head:record().head});
  assert.throws(()=>record({...reply,seq:live.seq}),/source/);
  record({...reply,seq:live.seq},'adapter');
  assert.equal(call().cards[0].citations.length,2);
  assert.equal(call().cards[0].kind,'agent');
  assert.equal(fleet(folder)().activities[0].state,'completed');
  assert.ok(record().seal);
  assert.equal(call().stats.sessions,0);
});

test('an abstention stays in history and paused observation blocks new review packets',t=>{
  const setup=fixture(t);
  const {call,configure,record}=setup;
  const {claim:{id,seq},finding,request}=requestReview(setup);
  record({action:'report',id,seq,state:'completed',finding:{...finding,kind:'none'}});
  assert.equal(call().cards.filter(c=>c.reviewId).length,0);
  configure(call(),{agents:false});
  assert.throws(()=>call('previewReview',request),/Enable/);
  configure(call(),{enabled:false});
  assert.throws(()=>call('previewReview',request),/paused/);
});

test('a harness can claim the approved prompt and return a product observation through the CLI', t=>{
  const setup=fixture(t);
  const {call,root,record}=setup;
  const {claim,prompt,finding}=requestReview(setup);
  const cli=body=>JSON.parse(execFileSync(process.execPath,['tools/agent.mjs',root],{input:JSON.stringify(body),encoding:'utf8'}));
  const receipt=cli(claim);
  assert.equal(receipt.prompt,prompt);
  assert.equal(receipt.state,'running');
  const status=cli({action:'status',id:receipt.id});
  assert.equal(status.prompt,undefined);
  const answer=cli({action:'report',id:receipt.id,seq:receipt.seq,state:'completed',finding:{...finding,kind:'product'}});
  assert.equal(answer.state,'completed');
  const report=call(),c=report.cards[0];
  assert.equal(c.kind,'outcome');
  assert.equal(c.reviewId,receipt.id);
  assert.throws(()=>call('observeDraft',{id:c.id,version:report.version}));
  assert.equal(record().activities[0].events.length,3);
});
