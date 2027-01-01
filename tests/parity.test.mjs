import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { REPO } from './helpers.mjs';
import { operations, describe, parameters } from '../tools/console/commands.mjs';

const full=Number(process.versions.node.split('.')[0])>=24 ? test : test.skip;
const cli=path.join(REPO,'tools/everspec.mjs');
function run(root,name,body,exit=0,flags=[]) {
  const result=spawnSync(process.execPath,[cli,...name.split(' '),'--json','--headless',...flags,...(body?['--stdin']:[])],
    {cwd:root,encoding:'utf8',windowsHide:true,input:body && JSON.stringify(body),timeout:45000});
  assert.equal(result.status,exit,[name,result.stderr,result.stdout].join('\n').slice(0,1100));
  return JSON.parse(result.stdout);
}
function project(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'everspec-parity-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:10}));
  const flags=['--projects-dir',dir];
  const {root}=run(dir,'project.create',{name:'Books',spec:'Read books\n- Send one book\n- Receive one book'},0,flags);
  assert.equal(run(dir,'projects',null,0,flags).projects[0].root,root);
  return root;
}

test('each viewer operation has a headless equivalent or a named presentation exception',()=>{
  const dir=path.join(REPO,'tools/console');
  const scripts=fs.readdirSync(dir).filter(file=>file.endsWith('.js')).map(file=>fs.readFileSync(path.join(dir,file),'utf8')).join('\n');
  const actions=new Set([...scripts.matchAll(/\b(?:api|changeFleet)\(\s*['"](\w+)['"]/g)].map(match=>match[1]));
  for (const [,a,b] of scripts.matchAll(/changeFleet\(\w+\s*\?\s*'(\w+)'\s*:\s*'(\w+)'/g)) {
    actions.add(a);
    actions.add(b);
  }
  const service=fs.readFileSync(path.join(dir,'service.mjs'),'utf8');
  for (const [,action] of service.matchAll(/(?:case\s+|body\??\.action\s*===\s*)'(\w+)'/g)) actions.add(action);
  for (const [,group] of service.matchAll(/\[([^\[\]\n]+)\]\.includes\(body\??\.action\)/g))
    for (const [,action] of group.matchAll(/'(\w+)'/g)) actions.add(action);
  const uiOnly=new Set(['workspace','changes','updates','refreshViewer']);
  const mapped=new Set(Object.values(operations).map(([action])=>action));
  assert.ok(actions.size>=30);
  for (const action of actions) assert.ok(mapped.has(action)||uiOnly.has(action),'Missing CLI command for '+action);
  for (const action of uiOnly) assert.ok(actions.has(action),'Remove obsolete UI exception '+action);
  for (const name of Object.keys(operations)) {
    const info=describe(name);
    assert.ok(info.description && info.example.includes(name),name);
    const values=new Map([...info.example.matchAll(/--([\w-]+) (?!-)([^ ]+)/g)].map(([,k,v])=>[k,v]));
    parameters(name,values,info.stdin || {});
  }
});

full('machine help, discovery, scoped edits, shared reports and one journal across queue, claim and completion',t=>{
  const root=project(t);
  const {commands}=run(root,'--schema');
  assert.deepEqual(Object.keys(commands),run(root,'capabilities').app.commands);
  assert.equal(run(root,'agent revise --help').help.input.properties.seq.type,'integer');
  assert.equal(run(root,'help agent.revise').help.name,'agent.revise');
  assert.match(run(root,'agent revise',{},1).recovery.help,/agent.revise/);
  const call=(name,body,exit)=>run(root,name,body,exit).result;
  let {revision}=call('product');
  function edit(name,body) {
    const saved=call(name,{revision,...body});
    assert.notEqual(saved.revision,revision);
    revision=saved.revision;
    return saved.created;
  }
  const initial=revision;
  const {slice,feature}=edit('feature.add',{release:'first',name:'Books',audience:'Readers',outcome:'Read together',scope:'One book'});
  const {story}=edit('story.add',{slice,title:'Send a book'});
  edit('criterion.link',{slice,story,criterion:'AC-1'});
  edit('criterion.add',{slice,story,title:'Receive a gift',targets:['n:tests']});
  edit('feature.update',{slice,delivery:'blocked'});
  const conflict=run(root,'feature.update',{revision:initial,slice,delivery:'built'},1);
  assert.equal(conflict.code,'CONFLICT');
  const states=call('lifecycle',{release:'first'}).releases[0].states;
  assert.equal(states.Build,'blocked');
  assert.deepEqual(call('summary').releases[0].states,states);
  assert.equal(call('readiness').releases[0].readyForHumanReview,false);
  assert.equal(call('blockers').blockers[0].slice,slice);
  assert.equal(call('next').steps[0].phase,'Build');
  assert.ok(call('impact',{feature}).features[0].mapped.some(n=>n.id==='n:tests'));
  const second=edit('feature.add',{release:'first',name:'Shelf',audience:'Readers',outcome:'Organize',scope:'Sort',dependencies:[feature]});
  assert.equal(call('dependencies',{slice}).features[0].downstream[0].slice,second.slice);
  const {release}=edit('release.create',{name:'Upgrade'});
  edit('feature.add',{feature,release,scope:'Series'});
  assert.match(run(root,'impact',{feature},1).error,/spans releases/);
  const who={agent:'Builder',harness:'codex'};
  const draft=call('handoff.build',{slice,...who});
  assert.match(draft.prompt,/Receive a gift/);
  assert.match(call('handoff.qa',{slice,...who}).prompt,/QA review/);
  assert.ok(call('starter',{slice}).patch);
  const [queued]=call('agent.queue',draft.assignment).activities;
  assert.equal(queued.state,'queued');
  call('agent.queue',draft.assignment,1);
  who.harness=queued.harness;
  const ref={id:queued.id,seq:queued.seq};
  call('agent.claim',{...ref,...who},1);
  const claimed=call('agent.claim',{...ref,...who,fingerprint:draft.fingerprint});
  assert.equal(claimed.id,queued.id);
  assert.equal(call('agents').activities.length,1);
  const other=call('agent.assign',{slice,phase:'Build',agent:'Editor',harness:'Local',instruction:'Review changes',title:'Check scope'});
  assert.equal(call('agents conflicts').conflicts.length,2);
  assert.equal(call('agents.workload').agents.length,2);
  assert.equal(call('agents.attention',{slice}).alerts.length,2);
  for (const {id,seq} of [other,claimed]) call('agent.report',{id,seq,state:'completed',detail:'Reviewed'});
  assert.equal(call('agents.recommend',{slice}).candidates.length,2);
  assert.match(run(root,'feature.delete',{slice,revision},1).error,/history/);
  const manual=call('agent.queue',{...who,title:'Review shelf',instruction:'Check scope',outcome:'Review',revision,slice:second.slice}).activities[0];
  const revised=call('agent.revise',{id:manual.id,seq:manual.seq,agent:'Reviewer',instruction:'Check evidence',outcome:'Review'}).activities[0];
  const rolled=call('agent.rollback',{id:manual.id,seq:revised.seq,target:manual.seq,reason:'Use original'}).activities[0];
  assert.equal(rolled.agent,who.agent);
  const {head}=call('agent.update',{id:manual.id,seq:rolled.seq,state:'cancelled',detail:'No longer needed'});
  call('agent.seal',{head,confirm:false},1);
  assert.ok(call('agent.seal',{head,confirm:true}).seal);
});

full('validation runs can be watched, paused, resumed and cancelled across processes',async t=>{
  const root=project(t);
  const server=http.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let child;
  try {
    const {revision,items}=run(root,'product').result;
    const plan={url:'http://127.0.0.1:'+server.address().port,checks:items.map(({id,title})=>({id,title,kind:'http',path:'/',expect:'OK'}))};
    const next=once(server,'request',{signal:AbortSignal.timeout(20000)});
    child=spawn(process.execPath,[cli,'validate','--stream','--stdin'],{cwd:root,windowsHide:true});
    const exit=once(child,'exit');
    let output='';
    child.stdout.on('data',chunk=>{output+=chunk;});
    child.stdin.end(JSON.stringify({revision,plan}));
    const [,response]=await next;
    const watch=()=>run(root,'validation.watch').result;
    const control=(name,{id,seq},code)=>run(root,'validation.'+name,{id,seq},code);
    const start=watch();
    assert.equal(start.events[0].state,'running');
    control('pause',start);
    control('cancel',start,1);
    response.end('OK');
    let paused;
    for (let i=0;i<15;i++) {
      await delay(70);
      paused=watch();
      if (paused.state==='paused') break;
    }
    assert.equal(paused.state,'paused');
    const second=once(server,'request',{signal:AbortSignal.timeout(10000)});
    control('resume',paused);
    await second;
    control('cancel',watch());
    assert.equal((await exit)[0],2);
    assert.equal(watch().state,'cancelled');
    assert.equal(run(root,'agents').result.activities.length,1);
    assert.equal(run(root,'product').result.lastRun,undefined);
    assert.equal(fs.existsSync(path.join(root,'.everspec/product.lock')),false);
    assert.ok(output.trim().split('\n').map(line=>JSON.parse(line)).some(e=>e.event?.state==='passed'));
  } finally {
    server.closeAllConnections();
    server.close();
    if (child && child.exitCode===null && child.signalCode===null) {
      const exit=once(child,'exit');
      child.kill();
      await exit;
    }
  }
});

full('review approvals and current prompts share the journal with the CLI and viewer',t=>{
  const root=project(t);
  const call=(name,body,code)=>run(root,name,body,code).result;
  const {revision}=call('product');
  const saved=call('feature.add',{revision,release:'first',name:'Gifts',audience:'Readers',outcome:'Share books',scope:'One title'});
  const {slice}=saved.created;
  call('story.add',{slice,revision:saved.revision,title:'Share',checks:['AC-1']});
  const view=call('intelligence');
  const idea=view.cards.find(c=>c.kind==='skill' && c.slice===slice);
  assert.ok(idea);
  assert.ok(call('intelligence.draft',{id:idea.id,version:view.version}).guide);
  const review={version:view.version,targets:[idea.id],harness:'Local',session:'review-a'};
  const {stamp}=call('quality',{release:'first'}).rows[0];
  const quality={stamp,slice,harness:'Local',session:'quality-a'};
  for (const [name,preview,request] of [['intelligence','intelligence.review',review],['quality','quality.preview',quality]]) {
    const {fingerprint,prompt}=call(preview,request);
    const queue={...request,fingerprint,confirm:true};
    call(name+'.queue',{...queue,confirm:false},1);
    const {claim}=call(name+'.queue',queue);
    const {id,seq}=claim;
    assert.equal(call(name+'.read',{id,seq}).prompt,prompt);
    const receipt=call('agent.claim',claim);
    assert.equal(receipt.prompt,prompt);
    call('agent.report',{id,seq:receipt.seq,state:'cancelled',detail:'Finished rehearsal.'});
    call(name+'.read',{id,seq},1);
  }
  assert.equal(call('agents').activities.length,2);
  call('intelligence.decision',{id:idea.id,version:view.version,choice:'dismiss'},1);
  assert.equal(call('intelligence.settings',{config:{...view.config,enabled:false},policy:view.policy}).saved,true);
  assert.equal(call('intelligence').config.enabled,false);
});

full('repository history and diff use the same current link and reject stale unlink',async t=>{
  const root=project(t);
  const {projectService}=await import('../tools/console/service.mjs');
  const {projectGraph}=await import('../tools/console/repository.mjs');
  const service=projectService(root);
  const graph=projectGraph(root);
  const sha='a'.repeat(40);
  const repo='sample/books';
  const request=t.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.startsWith('https://api.github.com/repos/'+repo+'/commits'));
    return Response.json(url.endsWith(sha)?{sha,files:[{filename:'books.js',patch:'added'}]}:
      [{sha,commit:{message:'Add book',author:{name:'Sample'}}}]);
  });
  const call=(name,details={})=>service.dispatch({action:operations[name][0],repo,...details},graph);
  assert.equal((await call('github.link')).repo,repo);
  assert.equal(run(root,'validation').result.repo,repo);
  assert.equal((await call('github.history')).commits[0].subject,'Add book');
  assert.equal((await call('github.diff',{sha})).files[0].path,'books.js');
  assert.equal(request.mock.callCount(),3);
  run(root,'github.unlink',{repo:'sample/other'},1);
  run(root,'github.unlink',{repo});
  assert.equal((await service.dispatch({action:'settings'},graph)).repo,undefined);
});

full('an interrupted validation keeps its ID, releases its edit lease and never reports a pass',async t=>{
  const root=project(t);
  const {fleet}=await import('../tools/console/fleet.mjs');
  const folder=path.join(root,'.everspec');
  const journal=fleet(folder);
  const [runItem]=journal({action:'assign',agent:'Validation runner',harness:'Everspec',
    title:'Local validation',outcome:'Check requirements',instruction:'Run checks'},'runner').activities;
  const {pid}=spawnSync(process.execPath,['-e',''],{windowsHide:true});
  assert.ok(pid);
  const {id,seq}=runItem;
  fs.writeFileSync(path.join(folder,'agent-validation.json'),JSON.stringify({id,seq,pid,active:true,state:'running',events:[]}));
  fs.writeFileSync(path.join(folder,'product.lock'),String(pid));
  const runState=run(root,'validation.watch').result;
  assert.equal(runState.active,false);
  assert.equal(runState.state,'failed');
  const {revision,lastRun}=run(root,'product').result;
  assert.equal(lastRun,undefined);
  run(root,'release.update',{revision,release:'first',name:'Recovered'});
  const view=journal();
  assert.equal(view.count,2);
  assert.equal(view.activities[0].id,id);
  assert.equal(view.activities[0].state,'failed');
});
