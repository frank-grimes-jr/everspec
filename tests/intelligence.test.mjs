import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeProject, cleanup } from './helpers.mjs';
import { fleet } from '../tools/console/fleet.mjs';
import { observer } from '../tools/console/observer.mjs';
import { day } from '../tools/console/intelligence.mjs';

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

test('the Observer is a read-only projection and counts sessions, not status events', t => {
  const {input,record,folder,call,assign} = fixture(t);
  const initial = call();
  assert.deepEqual(initial.cards.map(c=>[c.kind,c.starter]),[['skill',true],['agent',true],['outcome',false]]);
  assert.deepEqual(fs.readdirSync(folder),['requirements.json']);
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
  assert.doesNotMatch(fs.readFileSync(path.join(folder,'intelligence.json'),'utf8'),/Private|Treasure|nightcap|Reviewer/);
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
  assert.equal(JSON.parse(fs.readFileSync(path.join(folder,'intelligence.json'))).history.length,0);
  configure(call(),{release:'',agents:false});
  assert.equal(call().stats.assignments,0);
  assert.throws(()=>configure(call(),{days:9999}));
  configure(call(),{enabled:false});
  const paused=create()({action:'observe'},()=>assert.fail('Paused Observer loaded product data'));
  assert.equal(paused.cards.length,0);
  assert.throws(()=>configure(before,{enabled:true}),/changed/);
});

test('adoption captures a baseline and compares only new finished work in the same scope',async t=>{
  const {call,assign,decide,record}=fixture(t);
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
  const file=path.join(folder,'intelligence.json');
  fs.writeFileSync(file,'invalid');
  assert.throws(()=>call(),/unavailable/);
  assert.equal(fs.readFileSync(file,'utf8'),'invalid');
});
