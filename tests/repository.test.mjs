import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { REPO, SKILL, makeProject, readJson, writeJson, scanAndBuild } from './helpers.mjs';
import { withBrowser } from './browser-evidence.mjs';

const cli=path.join(REPO,'tools/everspec.mjs');
const full=Number(process.versions.node.split('.')[0])>=24;
const projectTest=full ? test : test.skip;
const script=name=>path.join(SKILL,'scripts',name+'.mjs');
function run(cwd,args,{body,exit=0,file=cli,env={}}={}) {
  const child=spawnSync(process.execPath,[file,...args,'--json',...(body?['--stdin']:[])],{
    cwd,encoding:'utf8',windowsHide:true,input:body && JSON.stringify(body),timeout:45000,
    env:{...process.env,CI:'',EVERSPEC_UNATTENDED:'',EVERSPEC_HOME:'',EVERSPEC_ENGINE:'none',...env}
  });
  assert.equal(child.status,exit,[child.error,child.stderr,child.stdout].join('\n').slice(0,1500));
  return JSON.parse(child.stdout);
}
function repo(t) {
  const root=makeProject({'src/app.js':'export const welcome = true;', 'spec.md':'An unrelated private spec.'},{repos:['.']});
  t.after(async ()=>{
    for (const file of ['console-server','server']) {
      const record=path.join(root,'everspec/.cache',file+'.json');
      if (fs.existsSync(record)) {
        const {pid}=readJson(record);
        if (pid && pid!==process.pid) try {process.kill(pid);} catch {}
      }
    }
    await fs.promises.rm(root,{force:true,recursive:true,maxRetries:10,retryDelay:100});
  });
  return root;
}

test('discovery follows worktrees, distinguishes the installation and never initializes during headless open', t=>{
  const root=repo(t);
  const before=fs.readdirSync(root);
  const {app,project,viewer}=run(path.join(root,'src'),['status']);
  assert.equal(project.root,fs.realpathSync(root));
  assert.equal(project.state,'unmapped');
  assert.equal(viewer,null);
  assert.equal(app.cli,cli);
  assert.equal(app.features.includes('agent-command-center'),full);
  assert.equal(app.commands.includes('agent.report'),full);
  assert.equal(run(root,['open','--headless','--init']).mode,'headless');
  const plugin=run(root,['--headless'],{file:script('open')});
  assert.equal(plugin.headless,true);
  assert.deepEqual(plugin.app.commands,app.commands);
  assert.equal(run(root,['--headless'],{file:script('status')}).discovery.headless,true);
  assert.equal(run(root,['open'],{env:{CI:'true'}}).opened,false);
  assert.equal(run(root,['product'],{exit:1}).ok,false);
  assert.equal(run(root,[],{file:script('status')}).discovery.app.build,app.build);
  assert.deepEqual(fs.readdirSync(root),before);
  const copy=path.join(root,'copy','skills','everspec');
  fs.cpSync(SKILL,copy,{recursive:true});
  const file=path.join(copy,'scripts/status.mjs');
  assert.equal(run(root,[],{file}).discovery.app.available,false);
  assert.equal(run(root,[],{file,env:{EVERSPEC_HOME:REPO}}).discovery.app.build,app.build);
});

projectTest('headless product, agent, validation and Intelligence work without any viewer or provider', t=>{
  const root=repo(t);
  const call=(name,body,exit=0)=>run(root,[name,'--headless'],{body,exit});
  assert.equal(call('init').project.state,'ready');
  const file=path.join(root,'.everspec/requirements.json');
  const snapshot=call('product').result;
  const {product,revision,targets}=snapshot;
  assert.ok(targets.length);
  const id='P-'+randomUUID();
  product.releases.push({id:'next',type:'Enhancement',name:'Next',goal:'Ship it'});
  product.features.push({id:'gift',name:'Gift',audience:'Readers',outcome:'Send gifts'});
  product.slices.push({id:'gift-v1',feature:'gift',release:'next',scope:'One book',priority:'Normal',
    delivery:'building',metric:'',evidence:'',deferred:'',dependencies:[],result:'unknown',
    stories:[{id:'give',title:'Send',checks:[id]}]});
  const body={product,revision,additions:[{id,title:'Send a book',targets:[targets[0].id]}]};
  const lock=path.join(root,'.everspec/product.lock');
  fs.writeFileSync(lock,String(process.pid));
  assert.match(call('product.save',body,1).error,/already running/);
  fs.unlinkSync(lock);
  const saved=call('product.save',body).result;
  assert.equal(call('product.save',body,1).ok,false);
  assert.equal(call('features').slices[0].delivery,'building');
  assert.equal(call('releases').releases[1].id,'next');
  const receipt=call('agent.assign',{agent:'Reader',harness:'Any CLI',title:'Check gifts',
    instruction:'Read the implementation',slice:'gift-v1',phase:'Build'}).result;
  assert.equal(receipt.state,'running');
  assert.equal(call('agents').result.activities[0].outcome,'Send gifts');
  const report={id:receipt.id,seq:receipt.seq,state:'completed',detail:'Inspected the handler.'};
  call('agent.report',report);
  assert.equal(call('agent.report',report,1).ok,false);
  assert.equal(call('agent.status',{id:receipt.id}).result.state,'completed');
  assert.ok(call('quality',{release:'next'}).result.rows.length);
  const validation=call('validate',{revision:saved.revision,plan:{url:'http://127.0.0.1:1',
    checks:[{id,title:'Send a book',kind:'http',path:'/',expect:'Books'}]}},2);
  assert.equal(validation.passed,false);
  assert.equal(call('validation').result.plan.url,'http://127.0.0.1:1');
  const {policy}=call('intelligence').result;
  assert.ok(policy);
  assert.ok(call('intelligence.export',{policy}).result);
  const prior=fs.readFileSync(file,'utf8');
  call('init');
  assert.equal(fs.readFileSync(file,'utf8'),prior);
  assert.equal(fs.readFileSync(path.join(root,'spec.md'),'utf8'),'An unrelated private spec.');
  assert.equal(call('status').viewer,null);
  assert.equal(fs.existsSync(path.join(root,'CLAUDE.local.md')),false);
});

projectTest('interactive setup presents the selected path before creating any files',async t=>{
  const root=repo(t);
  const {url,mode}=run(root,['open','--no-open']);
  assert.equal(mode,'setup');
  const home=await (await fetch(url)).text();
  const token=/"token":"([a-f0-9]+)"/.exec(home)[1];
  const api=body=>fetch(url+'/api/projects',{method:'POST',body:JSON.stringify(body),
    headers:{'content-type':'application/json','x-everspec-token':token}});
  assert.equal((await api({action:'inspect',root:'../'})).status,400);
  assert.equal((await api({action:'repository',root})).status,400);
  assert.equal(fs.existsSync(path.join(root,'everspec')),false);
  if (process.env.EVERSPEC_TEST_BROWSER) {
    await withBrowser('repository',async browser=>{
      const page=await browser.newPage({viewport:{width:390,height:840}});
      await page.goto(url);
      await page.getByRole('button',{name:'Set up and open'}).waitFor();
      assert.equal(await page.inputValue('#repository'),fs.realpathSync(root));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(fs.existsSync(path.join(root,'.everspec')),false);
      await page.locator('#open-repository').click();
      await page.locator('#sd-track').waitFor();
      await page.locator('#ec-toggle').click();
      await page.locator('#pm-agents').click();
      await page.locator('#af-workspace').waitFor();
      await page.setViewportSize({width:1360,height:900});
      page.setDefaultTimeout(9000);
      await page.locator('#pm-releases').click();
      await page.locator('.pm-releases article').first().getByText('Edit',{exact:true}).click();
      const draft=page.locator('#pm-editor [name=name]');
      await draft.fill('My unsaved draft');
      const {revision}=run(root,['product']).result;
      const {result}=run(root,['feature','add'],{body:{revision,release:'first',name:'Book delivery',
        audience:'Readers',outcome:'Send a book',scope:'One title'}});
      const {slice}=result.created;
      const response=await page.waitForResponse(async r=>r.url().endsWith('/api/console') &&
        r.request().postDataJSON().action==='changes' && (await r.json()).stamp);
      assert.ok(response.ok());
      await page.locator('#pm-editor #ec-freshness').waitFor();
      assert.equal(await draft.inputValue(),'My unsaved draft');
      await page.locator('#pm-editor .pm-primary').click();
      await page.locator('#pm-editor [role=alert]').getByText(/changed/).waitFor();
      await page.locator('#pm-editor [data-act=cancel]').click();
      await page.locator('#sd-track [data-phase=Plan][data-state=active]').waitFor();
      await page.locator('#pm-overview').click();
      await page.getByText('Book delivery',{exact:true}).first().waitFor();
      run(root,['feature.update','--slice',slice,'--revision',result.revision,'--delivery','blocked']);
      await page.locator('#sd-track [data-phase=Build][data-state=blocked]').waitFor();
      const states=run(root,['lifecycle','--release','first']).result.releases[0].states;
      assert.deepEqual(await page.locator('#sd-track [data-phase]').evaluateAll(nodes=>
        Object.fromEntries(nodes.map(n=>[n.dataset.phase,n.dataset.state]))),states);
      const task=run(root,['agent.assign'],{body:{agent:'Book helper',harness:'Local',slice,
        title:'Inspect delivery',phase:'Build',instruction:'Review the local files'}}).result;
      await page.locator('#sd-track [data-phase=Build] .sd-agents').waitFor();
      await page.locator('#pm-agents').click();
      await page.getByText('Inspect delivery',{exact:true}).first().waitFor();
      run(root,['agent.report'],{body:{id:task.id,seq:task.seq,state:'completed',detail:'Reviewed'}});
      await page.locator('#sd-track [data-phase=Build] .sd-agents').waitFor({state:'detached'});
      assert.equal(run(root,['agents']).result.activities.length,1);
      const add=(name,body)=>run(root,[name],{body}).result;
      const story=add('story.add',{revision:run(root,['product']).result.revision,slice,title:'Read the page'});
      const target=run(root,['product']).result.targets[0].id;
      const saved=add('criterion.add',{revision:story.revision,slice,story:story.created.story,
        title:'Show the home page',targets:[target]});
      const check={id:saved.created.criterion,title:'Show the home page',kind:'http',path:'/',expect:'Everspec'};
      const checked=run(root,['validate'],{body:{revision:saved.revision,plan:{url,checks:[check]}}});
      assert.equal(checked.passed,true);
      assert.equal(run(root,['lifecycle']).result.releases[0].states.Validate,'complete');
      await page.locator('#sd-track [data-phase=Validate][data-state=complete]').waitFor();
      // A failed poll must retract an old pass even if the next successful
      // poll returns the same stamp. The warning must actually be visible.
      const outage=route=>route.request().postDataJSON().action==='changes'
        ? route.fulfill({status:503,json:{error:'Temporary outage'}}) : route.continue();
      await page.route('**/api/console',outage);
      await page.locator('#ec-freshness').filter({hasText:/Unable to refresh/}).waitFor();
      await page.locator('#sd-track [data-phase=Validate][data-state=pending]').waitFor();
      await page.locator('#sd-track [data-phase=Release][data-state=blocked]').waitFor();
      assert.doesNotMatch(await page.innerText('#product-map'),/\bPassed\b/);
      await page.unroute('**/api/console',outage);
      await page.locator('#sd-track [data-phase=Validate][data-state=complete]').waitFor();
      assert.ok(await page.locator('#ec-freshness').isHidden());
      await page.locator('#btn-validate').click();
      await page.locator('#ec-summary').getByText(/1 passed · 0 failed/).waitFor();
      assert.equal(await page.locator('#ec-cards [data-state=passed]').count(),1);
      const unmapped=add('criterion.add',{revision:saved.revision,slice,story:story.created.story,title:'Unmapped'});
      const extra={...check,id:unmapped.created.criterion,title:'Unmapped'};
      run(root,['validate'],{body:{revision:unmapped.revision,plan:{url,checks:[check,extra]}}});
      assert.equal(run(root,['lifecycle']).result.releases[0].states.Validate,'review');
      await page.locator('#ec-cards [data-state=review]').waitFor();
      await page.locator('#sd-track [data-phase=Validate][data-state=review]').waitFor();
      // Retrying a failed save must persist only the last submitted draft.
      await page.locator('#ec-close').click();
      await page.locator('#pm-releases').click();
      await page.locator('[data-act=release]').first().click();
      const releases=()=>run(root,['product']).result.product.releases;
      const before=releases();
      await draft.fill('Initial draft');
      const offline=route=>route.request().postDataJSON().action==='saveProduct'
        ? route.fulfill({status:503,json:{error:'Save unavailable'}}) : route.continue();
      await page.route('**/api/console',offline);
      await page.locator('#pm-editor .pm-primary').click();
      await page.locator('#pm-editor [role=alert]').filter({hasText:'Save unavailable'}).waitFor();
      assert.deepEqual(releases(),before);
      assert.equal(await draft.inputValue(),'Initial draft');
      await page.unroute('**/api/console',offline);
      await draft.fill('Final draft');
      await page.locator('#pm-editor .pm-primary').click();
      await page.locator('#pm-editor').waitFor({state:'hidden'});
      const after=releases();
      assert.deepEqual(after.slice(0,-1),before);
      assert.equal(after.at(-1).name,'Final draft');
    });
  } else {
    const res=await api({action:'repository',root,initialize:true});
    assert.equal(res.status,200);
    assert.ok((await res.json()).url);
  }
  assert.equal(run(root,['status']).project.state,'ready');
});

projectTest('a mapped repository opens the current full UI using its graph, with no project code or secret in discovery', async t=>{
  const root=repo(t);
  writeJson(path.join(root,'everspec/architecture.json'),{project:{name:'Reader'},nodes:[
    {id:'app',label:'Application',kind:'service',summary:'Read books',paths:['**']}]});
  scanAndBuild(root);
  const dir=path.join(root,'everspec');
  fs.writeFileSync(path.join(dir,'index.html'),'<script>UNTRUSTED_APP()</script>');
  fs.writeFileSync(path.join(dir,'serve.mjs'),'throw Error("Never run me");');
  const state=path.join(dir,'.cache','console-server.json');
  const graph=fs.readFileSync(path.join(dir,'graph.json'),'utf8');
  assert.equal(run(root,['status']).project.state,'mapped');
  run(root,['init']);
  assert.equal(fs.readFileSync(path.join(dir,'graph.json'),'utf8'),graph);
  fs.unlinkSync(path.join(root,'spec.md'));
  const first=run(root,['--no-open'],{file:script('open')});
  assert.equal(first.mode,'full');
  const {token}=readJson(state);
  const html=await (await fetch(first.url)).text();
  assert.match(html,/Agent Command Center/);
  assert.match(html,/Refresh Everspec/);
  assert.doesNotMatch(html,/UNTRUSTED_APP/);
  assert.equal((await fetch(first.url+'/.cache/console-server.json')).status,404);
  const status=run(root,['status']);
  assert.equal(status.viewer.url,first.url);
  assert.equal(status.viewer.updateAvailable,false);
  assert.ok(!JSON.stringify(status).includes(token));
  // A different installed build can have the same release number. Detect a
  // local UI change without refreshing the active viewer or inspecting its DOM.
  const copy=path.join(root,'alternate');
  for (const file of ['skills/everspec','tools/console','tools/start.mjs','tools/everspec.mjs',
    'tools/home.html','.codex-plugin/plugin.json']) {
    fs.cpSync(path.join(REPO,file),path.join(copy,file),{recursive:true});
  }
  fs.appendFileSync(path.join(copy,'tools/console/agent-center.js'),'\n// new build');
  const found=run(root,[],{file:script('status'),env:{EVERSPEC_HOME:copy}}).discovery;
  assert.equal(found.app.version,status.app.version);
  assert.notEqual(found.app.build,status.app.build);
  assert.equal(found.viewer.updateAvailable,true);
  assert.equal(found.viewer.url,first.url);
  const second=run(root,['open','--no-open']);
  assert.equal(second.reused,true);
  assert.equal(second.url,first.url);
  assert.equal(run(root,['open','--headless']).opened,false);
  const activity=run(root,['agent.assign'],{body:{agent:'Codex reader',harness:'Codex',title:'Explore',
    release:'first',phase:'Design',instruction:'Trace startup',outcome:'Find the entry point'}}).result;
  const viewer=async (action,body={})=>{
    const response=await fetch(first.url+'/api/console',{method:'POST',headers:{
      'content-type':'application/json','x-everspec-token':token},body:JSON.stringify({action,...body})});
    assert.equal(response.status,200);
    return response.json();
  };
  const fleet=await viewer('fleet');
  assert.equal(fleet.activities[0].id,activity.id);
  const {id,seq}=activity;
  await viewer('request',{id,seq,request:'pause'});
  const pending=run(root,['agent.status'],{body:{id}}).result;
  assert.equal(pending.request,'pause');
  run(root,['agent.report'],{body:{id,seq:pending.seq,state:'paused',detail:'Paused as requested.'}});
  assert.deepEqual(await viewer('fleet'),run(root,['agents']).result);
  const before=await viewer('product');
  const {result}=run(root,['release.update'],{body:{release:'first',name:'Revised',revision:before.revision}});
  assert.ok((await viewer('changes',{stamp:before.stamp})).stamp);
  const latest=await viewer('product');
  assert.deepEqual(latest.product,result.product);
  latest.product.releases[0].goal='A shared outcome';
  const saved=await viewer('saveProduct',{revision:latest.revision,product:latest.product});
  assert.deepEqual(run(root,['product']).result.product,saved.product);
  for (const action of ['summary','readiness','lifecycle','impact','quality']) {
    assert.deepEqual(await viewer(action),run(root,[action]).result,action);
  }
});

projectTest('conflicts, symlinked metadata and bogus viewer hints do not become trusted projects', t=>{
  const root=repo(t);
  const dir=path.join(root,'everspec');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir,'index.html'),'keep');
  assert.equal(run(root,['status']).project.state,'conflict');
  assert.equal(run(root,['init'],{exit:1}).ok,false);
  assert.equal(fs.readFileSync(path.join(dir,'index.html'),'utf8'),'keep');
  const other=repo(t);
  fs.symlinkSync(other,path.join(root,'.everspec'),'junction');
  assert.equal(run(root,['init'],{exit:1}).ok,false);
  assert.equal(fs.existsSync(path.join(other,'requirements.json')),false);
  run(other,['init']);
  writeJson(path.join(other,'everspec/.cache/server.json'),{pid:process.pid,token:'a'.repeat(32),port:88,url:'https://example.com'});
  assert.equal(run(other,['status']).viewer,null);
});

test('explicit standalone launch retains portable maps and never creates a product', async t=>{
  const root=repo(t);
  writeJson(path.join(root,'everspec/architecture.json'),{project:{name:'Standalone'},nodes:[
    {id:'app',label:'Application',kind:'service',summary:'Read books',paths:['**']}]});
  scanAndBuild(root);
  const info=run(root,['open','--no-open',...(full?['--standalone']:[])]);
  assert.equal(info.mode,'standalone');
  assert.equal(run(root,['status']).viewer.mode,'standalone');
  assert.doesNotMatch(await (await fetch(info.url)).text(),/Agent Command Center/);
  assert.equal(fs.existsSync(path.join(root,'.everspec')),false);
});
