import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fleet} from '../tools/console/fleet.mjs';
import {workspaceFor} from '../tools/console/product.mjs';

const task = {action:'assign',title:'Save edits',instruction:'Implement',outcome:'Recover edits',
  agent:'Builder',harness:'Tool',slice:'save',phase:'Build'};
test('phase is explicit, optional and preserved through claim and history',()=>{
  const journal=fleet(null);
  assert.throws(()=>journal({...task,phase:'Something else'}),/phase/);
  const [item]=journal(task).activities;
  const {id,seq,harness,agent}=item;
  const [claimed]=journal({action:'claim',id,seq,harness,agent},'adapter').activities;
  assert.equal(claimed.phase,'Build');
  assert.equal(claimed.events[0].assignment.phase,'Build');
  assert.equal(journal({...task,phase:''}).activities[0].phase,undefined);
  assert.throws(()=>journal({...task,release:'one'}));
  const [wide]=journal({...task,slice:'',release:'one'}).activities;
  assert.equal(wide.release,'one');
  assert.equal(wide.slice,undefined);
});

test('saved agent filters have a bounded schema separate from product views',()=>{
  const view={name:'Check builds',mode:'agent',release:'one',scope:'save',phase:'Build',state:'failed',
    harness:'Tool',query:'edit',attention:true,range:'current'};
  const prefs={views:[],release:'one',expanded:[],agents:{views:[view],archived:[4,8],minutes:30}};
  assert.deepEqual(workspaceFor(prefs),prefs);
  for (const patch of [{minutes:-1},{archived:[-1]},{views:[{...view,query:'a'.repeat(101)}]},{views:[{...view,mode:'bad'}]}])
    assert.throws(()=>workspaceFor({...prefs,agents:{...prefs.agents,...patch}}));
});
const model=()=>vm.runInNewContext(fs.readFileSync(new URL('../tools/console/agent-index.js',import.meta.url),'utf8')+'; fleetModel');
const now=3600000;
const scope=(id,release,paths=[],targets=[])=>({id,release,feature:id,name:id,releaseName:release,paths,targets,dependencies:[]});
const item=(id,changes={})=>({...task,seq:id,id:String(id),source:'adapter',state:'running',at:now,...changes});

test('attention counts assignments once, explains shared work and separates roles and releases',()=>{
  const scopes=[scope('save','one',['src/app']),scope('restore','two',['src/app/edit.js']),scope('qa','one')];
  const index=model()([item(1,{at:0}),item(2,{slice:'restore',harness:'Other',request:'pause'}),
    item(3,{quality:'approved',phase:'',agent:'QA'}),item(4,{slice:'qa',state:'failed'}),
    item(5,{slice:'old',phase:undefined,state:'completed'})],scopes,{minutes:30,archived:[4]},now);
  assert.equal(index.alerts.length,2);
  assert.equal(index.rows[0].overlaps[0].id,'2');
  assert.equal(index.rows[0].stale,true);
  assert.equal(index.rows[1].issues[0].label,'Waiting for pause');
  assert.equal(index.rows[2].phase,'Validate');
  assert.equal(index.rows[2].overlaps.length,0);
  assert.equal(index.rows[3].archived,true);
  assert.equal(index.rows[4].phase,'');
  assert.equal(index.rows[4].scope,undefined);
  assert.equal(index.agents.size,3);
});

test('an unfinished prerequisite stays informational until the feature or prerequisite is marked blocked',()=>{
  const upstream={...scope('restore','one'),delivery:'planned'};
  const work={...scope('save','one'),delivery:'planned',upstream:[upstream]};
  const alerts=()=>model()([item(1)],[work,upstream],{minutes:30,archived:[]},now).alerts;
  assert.equal(alerts().length,0);
  upstream.delivery='blocked';
  assert.equal(alerts()[0].issues[0].label,'Dependency blocked');
  work.delivery='blocked';
  assert.equal(alerts()[0].issues.length,1);
  assert.equal(alerts()[0].issues[0].label,'Feature blocked');
});

test('suggestions favor relevant completed work, avoid busy candidates with alerts and require genuine history',()=>{
  const scopes=[scope('save','one'),scope('restore','two')];
  const index=model()([item(1,{state:'completed'}),item(2,{agent:'Other',state:'failed'}),
    item(3,{agent:'Other',state:'completed'}),item(4,{agent:'Runner',source:'runner',state:'completed'})],scopes,{minutes:30,archived:[]},now);
  assert.equal(index.suggest('save','Build')[0].agent,'Builder');
  assert.equal(index.suggest('save','Build').length,1);
  assert.equal(index.suggest('save','Validate').length,0);
  assert.equal(index.suggest('save','').length,0);
});

test('a matching Intelligence recommendation resolves equal workloads without displacing a lighter candidate',()=>{
  const scopes=[scope('save','one')];
  const history=[item(1,{state:'completed',phase:'Validate',agent:'Ada'}),
    item(2,{state:'completed',phase:'Validate',agent:'Reviewer'})];
  const suggest=rows=>model()(rows,scopes,{minutes:30,archived:[]},now)
    .suggest('save','Validate','Reviewer · Tool')[0];
  assert.equal(suggest(history).agent,'Reviewer');
  assert.equal(suggest([...history,item(3,{agent:'Reviewer'})]).agent,'Ada');
});
