import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { makeProject, cleanup, scanAndBuild, writeJson } from './helpers.mjs';
import { fleet } from '../tools/console/fleet.mjs';
import { protectRuntime } from '../tools/console/privacy.mjs';
import { mergeWorkspace } from '../tools/console/product.mjs';
import { withBrowser } from './browser-evidence.mjs';
import agents from '../tools/console/agent-index.js';
import delivery from '../tools/console/delivery.js';

const task={action:'assign',agent:'Builder',harness:'Test',title:'Verify',instruction:'Check',outcome:'Pass'};
function fixture(t) {
  const root=makeProject({'.everspec/requirements.json':'{}','app.js':'const value = 1','test.txt':'Result one'});
  t.after(()=>cleanup(root));
  return root;
}

test('a file-only change invalidates a pass, and live passes remain provisional until commit',
  {skip:Number(process.versions.node.split('.')[0])<24},async t=>{
  const {projectService}=await import('../tools/console/service.mjs');
  const root=fixture(t);
  const graph={project:{name:'Desk'},files:[],nodes:[{id:'app',label:'Desk'}]};
  const criterion={id:'C1',targets:['n:app'],title:'Confirm',implementation:{by:'Team',files:['app.js']},
    checks:[{name:'Inspect',result:'passed',evidence:'test.txt'}]};
  const scope={id:'s',feature:'f',release:'r',scope:'Confirm',priority:'Normal',dependencies:[],
    delivery:'built',result:'unknown',metric:'',evidence:'',deferred:'',stories:[{id:'one',title:'Confirm',checks:['C1']}]};
  const data={version:1,requirements:[criterion,{id:'C2',title:'Other',targets:['n:app']}],
    product:{vision:'Desk',features:[{id:'f',name:'Book',audience:'Members',outcome:'Book a room'}],
      releases:[{id:'r',name:'Launch',goal:'',type:'General'}],slices:[scope]}};
  const save=()=>writeJson(path.join(root,'.everspec/requirements.json'),data);
  save();
  const service=projectService(root);
  const run=(action,args={},opts)=>service.dispatch({action,...args},graph,opts);
  const ready=async()=> (await run('readiness')).releases[0];
  const app=createServer((req,res)=>res.end('ok')).listen(0,'127.0.0.1');
  t.after(()=>app.close());
  await once(app,'listening');
  const plan={url:'http://127.0.0.1:'+app.address().port,checks:data.requirements.map(({id,title})=>
    ({id,title,kind:'http',path:'/',expect:'ok'}))};
  const control=new AbortController();
  let interim;
  const stopped=await run('validate',{plan},{control,onEvent:e=>{
    if (e.id==='C1' && e.state==='passed') { interim=ready(); control.abort(); }
  }});
  assert.equal(stopped.complete,false);
  assert.equal((await interim).states.Validate,'active');
  assert.equal((await interim).readyForHumanReview,false);
  assert.equal((await ready()).readyForHumanReview,false);
  await run('validate',{plan});
  assert.equal((await ready()).readyForHumanReview,true);
  for (const file of ['app.js','test.txt']) {
    const old=await run('product'), name=path.join(root,file), original=fs.readFileSync(name);
    assert.ok((await run('changes',{stamp:old.stamp})).unchanged);
    fs.appendFileSync(name,' changed');
    assert.ok(!(await run('changes',{stamp:old.stamp})).unchanged);
    assert.equal((await ready()).readyForHumanReview,false);
    const changed=await run('product');
    fs.unlinkSync(name);
    assert.ok(!(await run('changes',{stamp:changed.stamp})).unchanged);
    assert.equal((await ready()).readyForHumanReview,false);
    fs.writeFileSync(name,original);
    assert.equal((await ready()).readyForHumanReview,true);
  }
  Object.assign(scope,{result:'missed',metric:'10 bookings',evidence:'Only 3'});
  save();
  const result=await ready();
  assert.equal(result.quality,'Blocked');
  assert.equal(result.readyForHumanReview,false);
  assert.match(result.nextAction,/missed/);
  assert.ok(!result.steps.some(s=>s.phase==='Release'));
  assert.equal((await run('lifecycle')).releases[0].states.Release,'blocked');
  assert.deepEqual(result.attentionSlices,['s']);
});

test('a blocked prerequisite in another release prevents a review invitation',()=>{
  const built={id:'a',feature:'f',release:'r',delivery:'built',stories:[{checks:['C']}],dependencies:['dep'],result:'unknown'};
  const blocked={...built,id:'b',release:'older',feature:'dep',delivery:'blocked',dependencies:[]};
  const product={releases:[{id:'r'}],features:[{id:'dep',name:'Identity'}],slices:[built,blocked]};
  const model=delivery.deliveryModel({nodes:[]},()=>product,[{id:'C',targets:['n:x']}],new Map([['C','passed']]));
  assert.equal(model.lifecycle('r').ready,false);
  assert.match(model.lifecycle('r').objection,/Identity/);
  product.slices.push({...blocked,id:'c',release:'r',delivery:'built'});
  assert.equal(model.lifecycle('r').ready,true);
});

test('recover the committed prefix after publication fails, without accepting an unknown tail',t=>{
  const dir=path.join(fixture(t),'.everspec');
  const log=fleet(dir);
  const first=log(task);
  const rename=fs.renameSync;
  const stub=t.mock.method(fs,'renameSync',(a,b)=>{
    if (b.endsWith('agent-head.json')) throw Error('interrupted');
    return rename(a,b);
  });
  assert.throws(()=>log(task),/verified/);
  stub.mock.restore();
  assert.deepEqual(fleet(dir)(),first);
  assert.ok(fs.readdirSync(dir).some(n=>n.startsWith('agent-interrupted-')));
  assert.equal(log(task).count,2);
  fs.writeFileSync(path.join(dir,'agent-events','0000000003.json'),'{}');
  assert.throws(()=>fleet(dir)(),/verified/);
});

test('large viewer reads yield, recheck concurrent appends and bound outstanding requests',async t=>{
  const dir=path.join(fixture(t),'.everspec');
  const source=fleet(null);
  const events=path.join(dir,'agent-events');
  fs.mkdirSync(events);
  let head;
  for (let i=1;i<=128;i++) {
    const view=source(task);
    head=view.head;
    fs.writeFileSync(path.join(events,String(i).padStart(10,'0')+'.json'),JSON.stringify(view.activities[0].events[0]));
  }
  fs.writeFileSync(path.join(dir,'agent-head.json'),JSON.stringify({count:128,digest:head}));
  const journal=fleet(dir);
  const reads=Array.from({length:4},()=>journal.responsive(()=>journal()));
  await assert.rejects(journal.responsive(()=>journal()),/busy/);
  const latest=fleet(dir)(task);
  for (const view of await Promise.all(reads)) assert.equal(view.head,latest.head);
  assert.equal(latest.count,129);
});

test('setup extends existing local rules and refuses already tracked runtime data',t=>{
  const root=fixture(t), folder=path.join(root,'.everspec');
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'});
  git('init','-q');
  const ignore=path.join(folder,'.gitignore');
  fs.writeFileSync(ignore,'custom.tmp');
  assert.throws(()=>protectRuntime(root),/private/i);
  protectRuntime(root,true);
  const rules=fs.readFileSync(ignore,'utf8');
  assert.match(rules,/^custom\.tmp\n/);
  protectRuntime(root,true);
  assert.equal(fs.readFileSync(ignore,'utf8'),rules);
  for (const file of ['agent-head.json','agent-pending.json','console.json','intelligence.db-wal','agent-events.lock'])
    fs.writeFileSync(path.join(folder,file),'fixture');
  assert.deepEqual(git('ls-files','-o','--exclude-standard','--','.everspec').trim().split('\n'),
    ['.everspec/.gitignore','.everspec/requirements.json']);
  git('add','-f','.everspec/console.json');
  assert.throws(()=>protectRuntime(root,true),/tracks private/);
});

test('stale preferences preserve unrelated views and conflict on competing edits',()=>{
  const base={release:'r',views:[],expanded:[]};
  const view={name:'Mine',query:'',release:'r',attention:false,status:'',sort:'name',reverse:false,mode:'list'};
  const first=mergeWorkspace(null,base,{...base,views:[view]});
  const next=mergeWorkspace(first,base,{...base,expanded:[{id:'r',open:true}]});
  assert.deepEqual(next.views,[view]);
  assert.deepEqual(mergeWorkspace(next,undefined,base).views,[view]);
  const edit=query=>({...next,views:[{...view,query}]});
  assert.throws(()=>mergeWorkspace(edit('first'),next,edit('second')),/another window/);
  assert.deepEqual(mergeWorkspace(next,next,{...next,views:[]}).views,[]);
  const local={...next,agents:{minutes:30,archived:[],views:[]}};
  const archived={...local,agents:{...local.agents,archived:[11]}};
  assert.deepEqual(mergeWorkspace(next,local,archived),archived);
});

test('overlap previews stay bounded, page every peer and exclude the same worker',()=>{
  const scopes=[{id:'s',name:'Book',paths:['src/app'],targets:[]},{id:'t',name:'Calendar',paths:['src/app/view.js'],targets:[]}];
  const rows=Array.from({length:500},(_,i)=>({...task,phase:'Build',slice:i%2?'s':'t',
    agent:'Agent '+Math.floor(i/2),id:String(i),state:'running'}));
  const view=agents.fleetModel(rows,scopes,{archived:[],minutes:0});
  const row=view.rows[0];
  assert.equal(row.overlapCount,498);
  assert.equal(row.overlaps.length,10);
  const ids=new Set();
  for (let i=0;i<row.overlapCount;i+=10) for (const peer of view.overlapPage(row,i)) ids.add(peer.id);
  assert.equal(ids.size,498);
  assert.ok(!ids.has('0') && !ids.has('1'));
  assert.deepEqual(['built','failed','blocked','review','planned'].filter(delivery.needsAttention),['failed','blocked','review']);
});

test('phone users can select a card at reading size and return to it from the sheet',
  {skip:!process.env.EVERSPEC_TEST_BROWSER},async t=>{
  const root=makeProject({'app/index.js':'export const book = true;'},{
    arch:{project:{name:'Bookings',summary:'Find rooms.'},nodes:[{id:'app',label:'Booking',kind:'service',paths:['app/**'],summary:'Reserve a room.'}]}});
  t.after(()=>cleanup(root));
  scanAndBuild(root);
  await withBrowser('phone',async browser=>{
    const p=await browser.newPage({viewport:{width:320,height:740}});
    await p.goto(pathToFileURL(path.join(root,'everspec/index.html')).href);
    const picker=p.locator('#card-picker');
    await picker.waitFor({timeout:8000});
    assert.ok((await picker.boundingBox()).height>=44);
    await picker.focus();
    await p.keyboard.press('ArrowDown');
    await p.locator('body:not(.no-panel) #panel').waitFor({timeout:4000});
    assert.equal(await picker.inputValue(),'n:app');
    await p.keyboard.press('Escape');
    assert.ok(await p.evaluate(()=>document.activeElement.id==='card-picker'));
    await p.setViewportSize({width:390,height:740});
    await p.reload();
    await picker.selectOption('');
    await picker.selectOption('n:app');
    await p.locator('body:not(.no-panel) #panel').waitFor();
    await p.keyboard.press('Escape');
    assert.ok(await p.evaluate(()=>document.activeElement.id==='card-picker'));
  });
});

test('an assertion before the first checkpoint saves the failing page before teardown',
  {skip:!process.env.EVERSPEC_TEST_BROWSER},async t=>{
  const dir=fixture(t);
  await assert.rejects(withBrowser('early',async browser=>{
    const page=await browser.newPage();
    await page.setContent('<h1>Unexpected state</h1>');
    assert.fail('Intentional early failure');
  },dir),/Intentional early failure/);
  assert.match(fs.readFileSync(path.join(dir,'early-failure.txt'),'utf8'),/Intentional early failure/);
  assert.equal(fs.readFileSync(path.join(dir,'early-failure-1.png')).subarray(1,4).toString(),'PNG');
});
