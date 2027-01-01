import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { withBrowser } from './browser-evidence.mjs';
import { REPO, makeProject, readGraph } from './helpers.mjs';

// Run the delivered form script against the live launcher, with a minimal DOM for the controls.
async function submit(home, base, name, spec) {
  const fields = {};
  const element = id => fields[id] ||= { value: '', setCustomValidity() {} };
  const form = { reset() {} };
  let target;
  vm.runInNewContext(/<script>([\s\S]+?)<\/script>/.exec(home)[1], {
    document: { getElementById: element, querySelector: () => form, querySelectorAll: () => Object.values(fields) },
    window: { addEventListener() {} }, location: { assign(url) { target = url; } },
    TextDecoder, fetch: (url, options) => fetch(base + url, options),
  });
  const file = element('file');
  const bytes = Buffer.from(spec);
  file.files = [{ name: 'Bookstore.md', size: bytes.length, arrayBuffer: async () => bytes }];
  await file.onchange({ target: file });
  assert.equal(element('name').value, 'Bookstore');
  assert.equal(element('spec').value, spec);
  element('name').value = name;
  await form.onsubmit({ preventDefault() {} });
  assert.match(target, /^http:\/\/127\.0\.0\.1:\d+\/$/, element('status').textContent);
  return new URL(target).origin;
}

function checkBuild(page, server) {
  const controls = {};
  const dialog = {
    setAttribute() {}, addEventListener() {}, showModal() { this.open = true; },
    querySelector: key => controls[key] ||= { add() {}, value: 'starter' },
  };
  const source = page.split('/* ui/45-build.js */')[1].split('</script>')[0];
  const mount = { appendChild() {} };
  vm.runInNewContext(source, {
    window: { Everspec: { on() {}, addHeaderButton() {} }, EVERSPEC_SERVER: server },
    location: { search: '?build', pathname: '/', hash: '' }, history: { replaceState() {} },
    document: { createElement: tag => tag === 'dialog' ? dialog : {}, body: mount, head: mount },
    Option: function () {},
  });
  assert.equal(dialog.open, true);
  assert.equal(controls['#es-build-spec'].value, server.spec);
  assert.equal(controls['#es-build-accept'].disabled, false);
}

const launcher = Number(process.versions.node.split('.')[0]) >= 24;
if (!launcher) test('older Node versions get a launcher diagnostic before any project opens', () => {
  for (const entry of ['tools/start.mjs','tools/console/viewer.mjs']) {
    const run=spawnSync(process.execPath,[entry,'--no-open'],{timeout:5000,encoding:'utf8'});
    assert.equal(run.status,1);
    assert.match(run.stderr,/Node\.js 24/);
  }
});
if (launcher) test('startup keeps new work, reopened projects and the opt-in demo separate', {
  // The opt-in walkthrough also runs a nested browser check and downloads both a draft and a project history.
  timeout: process.env.EVERSPEC_TEST_BROWSER ? 240000 : 120000,
}, async t => {
  const root = makeProject({});
  if (process.env.EVERSPEC_TEST_BROWSER) {
    fs.cpSync(path.join(REPO, 'node_modules/playwright-core'), path.join(root, 'node_modules/playwright-core'), { recursive:true });
  }
  for (const file of ['tools/start.mjs', 'tools/home.html', 'tools/console', 'skills/everspec', 'examples/ai-dlc']) {
    fs.cpSync(path.join(REPO, file), path.join(root, file), { recursive: true,
      filter: src => src !== path.join(REPO, 'examples/ai-dlc/everspec') });
  }
  const child = spawn(process.execPath, ['tools/start.mjs', '--no-open', '--port', '0'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(async () => {
    if (child.exitCode === null && child.kill()) await once(child, 'exit');
    // The viewers exit on IPC disconnect and may still hold their working directories on Windows.
    await fs.promises.rm(root, { force:true, recursive:true, maxRetries:10, retryDelay:150 });
  });
  const base = await new Promise((resolve, reject) => {
    child.stdout.on('data', data => {
      const url = /Everspec: (http:\/\/127\.0\.0\.1:\d+)/.exec(data);
      if (url) resolve(url[1]);
    });
    child.on('exit', code => reject(Error('Launcher exited ' + code)));
  });
  const home = await (await fetch(base)).text();
  assert.match(home, /Content-Security-Policy/);
  assert.match(home, /Create project/);
  assert.match(home, /Explore demo/);
  assert.doesNotMatch(home, /DR-3|window\.EVERSPEC = /);
  const token = /"token":"([a-f0-9]+)"/.exec(home)[1];
  const post = (body, headers = {}) => fetch(base + '/api/projects', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-everspec-token': token, ...headers },
    body: JSON.stringify(body),
  });
  const call = async body => {
    const response = await post(body);
    const data = await response.json();
    assert.equal(response.status, 200, data.error);
    return data;
  };
  const list = () => call({ action: 'list' }).then(d => d.projects);
  assert.deepEqual(await list(), []);
  const name = '../Market </script>';
  const spec = '# Wishlist\n- Add a book\n- Escape </script> and $&';
  const create = { action: 'create', name, spec };
  assert.equal((await post(create, { origin: 'https://example.org' })).status, 403);
  assert.equal((await post(create, { 'x-everspec-token': '' })).status, 403);
  assert.equal((await post({ action: 'open', id: '../examples/ai-dlc' })).status, 400);
  assert.equal((await post({ ...create, releaseName:'Test', releaseType:'Unknown' })).status,400);
  for (const invalid of ['# Heading', ' ', 'a'.repeat(64001), 'test\0']) {
    assert.equal((await post({ ...create, spec: invalid })).status, 400);
  }
  assert.equal(fs.existsSync(path.join(root, '.everspec-projects')), false);
  const url = await submit(home, base, name, spec);
  const [{ id }] = await list();
  const dir = path.join(root, '.everspec-projects', id);
  assert.equal(path.dirname(dir), path.join(root, '.everspec-projects'));
  assert.equal(fs.readFileSync(path.join(dir, 'spec.md'), 'utf8'), spec);
  const graph = readGraph(dir);
  assert.equal(graph.project.name, name);
  assert.equal(graph.meta.blueprint.source, 'spec.md');
  assert.equal(graph.requirements.sample, false);
  assert.deepEqual(graph.requirements.items.map(r => [r.id, r.status]), [['AC-1','Planned'], ['AC-2','Planned']]);
  const page = await (await fetch(url)).text();
  assert.ok(!page.includes(name));
  const config = text => JSON.parse(/window.EVERSPEC_SERVER=(.+?);<\/script>/.exec(text)[1]);
  assert.equal(config(page).spec, spec);
  assert.equal(config(page).home, base);
  assert.equal(config(page).cli, false);
  checkBuild(page, config(page));
  assert.match(page, /btn-validate/);
  assert.match(page, /btn-github/);
  assert.match(page, /ec-palette/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'everspec/index.html'), 'utf8'), /btn-validate|ec-palette|pm-nav/);
  const consolePost = (base, token, body, origin = base) => fetch(base + '/api/console', {
    method: 'POST', headers: { 'Content-Type':'application/json', 'x-everspec-token':token, origin },
    body:JSON.stringify(body),
  });
  const local = body => consolePost(url, config(page).token, body);
  assert.equal((await consolePost(url,'wrong',{action:'updates'})).status,403);
  assert.equal((await consolePost(url,config(page).token,{action:'refreshViewer'},'https://example.org')).status,403);
  assert.equal((await consolePost(url, token, { action:'settings' })).status, 403);
  assert.equal((await consolePost(url, config(page).token, {}, 'https://example.org')).status, 403);
  assert.equal((await local({ action:'link', repo:'https://example.org/owner/repo' })).status, 400);
  const { id:criterion, title } = graph.requirements.items[0];
  const plan = { url:base, checks:[{ id:criterion, title, kind:'http', path:'/', expect:'Create project' }] };
  const run = async response => (await response.text()).trim().split('\n').map(line => JSON.parse(line));
  const events = await run(await local({ action:'validate', plan }));
  assert.deepEqual(events.map(e => e.state || e.complete), ['running','passed','review',true]);
  assert.deepEqual((await (await local({ action:'settings' })).json()).plan, plan);
  const monitor = async () => (await local({action:'fleet'})).json();
  const first = await monitor();
  assert.equal(first.activities[0].state,'review');
  assert.ok(!JSON.stringify(first).includes('Create project'));
  const exported = await fetch(url + '/api/export',{ method:'POST',headers:{
    'Content-Type':'application/json','x-everspec-token':config(page).token },body:'{}' });
  assert.equal(exported.status,200);
  const shared = await exported.text();
  assert.ok(!shared.includes(first.activities[0].id));
  assert.doesNotMatch(shared,/ec-refresh-viewer|refreshViewer|af-workspace|agent-head\.json|Agent Command Center|oi-root|intelligence\.(json|db)/);
  assert.equal((await consolePost(url,'wrong',{action:'observe'})).status,403);
  const observed = await (await local({action:'observe'})).json();
  assert.equal(observed.stats.runs,1);
  assert.deepEqual(observed.validationHistory,{runs:1,passed:1,failed:0,review:1});
  assert.ok(fs.existsSync(path.join(dir,'.everspec/intelligence.db')));
  assert.equal(observed.stats.assignments,0);
  assert.equal(fs.existsSync(path.join(dir,'.everspec/intelligence.json')),false);
  assert.equal((await consolePost(url,'wrong',{action:'fleet'})).status,403);
  const unauthorized = {action:'seal',head:first.head};
  assert.equal((await consolePost(url,token,unauthorized)).status,403);
  assert.equal((await consolePost(url,config(page).token,unauthorized,'https://example.org')).status,403);
  assert.equal((await local({action:'report',id:first.activities[0].id,seq:first.activities[0].seq,
    state:'completed',source:'runner',detail:'Manual override'})).status,400);
  assert.equal((await local({action:'seal',head:null})).status,400);
  assert.equal((await monitor()).head,first.head);
  const slow = createServer();
  slow.listen(0,'127.0.0.1');
  await once(slow,'listening');
  slow.unref();
  t.after(() => { slow.closeAllConnections(); slow.close(); });
  const slowPlan = {...plan,url:'http://127.0.0.1:' + slow.address().port};
  const next = once(slow,'request');
  const validation = local({action:'validate',plan:slowPlan});
  const [,pending] = await next;
  assert.equal((await (await local({action:'updates'})).json()).busy,true);
  assert.equal((await local({action:'refreshViewer'})).status,409);
  const command = async request => {
    const {runner:id,activities:[{seq}]} = await monitor();
    const response = await local({action:'runner',id,seq,request});
    assert.equal(response.status,200);
  };
  await command('pause');
  pending.end('Create project');
  for (let i=0; i<50 && (await monitor()).activities[0].state !== 'paused'; i++)
    await new Promise(resolve => setTimeout(resolve,20));
  assert.equal((await monitor()).activities[0].state,'paused');
  await command('resume');
  assert.equal((await run(await validation)).at(-1).complete,true);
  const stop = once(slow,'request');
  const cancelled = local({action:'validate',plan:slowPlan});
  await stop;
  await command('cancel');
  await (await cancelled).text();
  slow.closeAllConnections();
  assert.equal((await monitor()).activities[0].state,'cancelled');
  const afterCancel=await (await local({action:'observe'})).json();
  assert.deepEqual(afterCancel.validationHistory,{runs:2,passed:2,failed:0,review:2});
  const history=await (await local({action:'observeExport',policy:afterCancel.policy})).json();
  assert.equal(history.check_results.length,4);
  assert.equal(history.validation_runs.length,2);
  assert.ok(!JSON.stringify(history).includes('Create project'));
  assert.equal((await call({ action: 'open', id })).url, url);
  assert.equal(fs.existsSync(path.join(root, 'examples/ai-dlc/everspec')), false);
  const demo = await call({ action: 'demo' });
  assert.notEqual(demo.url, url);
  const sample = config(await (await fetch(demo.url)).text());
  assert.equal((await consolePost(url,sample.token,{action:'fleet'})).status,403);
  assert.equal(sample.demo, true);
  assert.equal(sample.spec, undefined);
  const demoEvents = await run(await consolePost(demo.url, sample.token, { action:'validate' }));
  assert.deepEqual(demoEvents.map(e => e.state || e.complete), ['running','passed','running','failed','review',true]);
  assert.deepEqual(await (await consolePost(demo.url, sample.token, { action:'settings' })).json(), {});
  assert.equal(fs.existsSync(path.join(root,'examples/ai-dlc/.everspec/intelligence.db')),false);
  assert.deepEqual((await list()).map(p => p.id), [id]);
  const other = await call({ ...create, spec: 'Buy a book.' });
  assert.notEqual(other.id, id);
  assert.equal((await list()).length, 2);
  assert.equal(fs.readFileSync(path.join(dir, 'spec.md'), 'utf8'), spec);
  if (process.env.EVERSPEC_TEST_BROWSER) await checkConsole(demo.url, url, base, root);

  // Only edit the temporary checkout. A bad interface or service must leave the
  // last working viewer reachable on the original URL with the same token.
  const source = name => path.join(root,'tools','console',name);
  const status = async ()=>(await local({action:'updates'})).json();
  const restart = async () => local({action:'refreshViewer',service:(await status()).version.service});
  const instance = ()=>JSON.parse(fs.readFileSync(path.join(dir,'everspec','.cache','server.json'),'utf8')).pid;
  const before = instance(), head = (await monitor()).head;
  const ui = fs.readFileSync(source('navigation.js'),'utf8');
  fs.appendFileSync(source('navigation.js'),'\nconst invalid = ;');
  assert.equal((await local({action:'updates'})).status,503);
  assert.ok(!(await (await fetch(url)).text()).includes('const invalid = ;'));
  fs.writeFileSync(source('navigation.js'),ui);
  const backend = fs.readFileSync(source('viewer.mjs'),'utf8');
  fs.appendFileSync(source('viewer.mjs'),'\nprocess.exit(1);\n');
  assert.ok((await status()).restart);
  assert.equal((await restart()).status,503);
  assert.equal(instance(),before);
  assert.equal((await monitor()).head,head);
  fs.writeFileSync(source('viewer.mjs'),backend+'\n// service change\n');
  assert.equal((await restart()).status,200);
  assert.notEqual(instance(),before);
  assert.equal((await call({action:'open',id})).url,url);
  assert.equal((await status()).restart,false);
  assert.equal((await monitor()).head,head);
  assert.equal((await call({action:'demo'})).url,demo.url);
});

async function checkMapViews(page) {
  const desktop = page.viewportSize();
  const positions = () => page.locator('#rm-root .rm-title h1, #rm-root .ws-modes, #rm-root .rm-meta')
    .evaluateAll(nodes => nodes.map(node => {
      const {x,y,width,height} = node.getBoundingClientRect();
      return [x,y,width,height];
    }));
  for (const size of [desktop,{width:320,height:800}]) {
    await page.setViewportSize(size);
    await page.locator('[data-rm=List]').click({trial:true});
    const initial = await positions();
    assert.equal(initial.length,3);
    for (const mode of ['List','Tree','Map']) {
      const button = page.locator('[data-rm='+mode+']');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      assert.equal(await page.innerText('#rm-root h1'),'Product map');
      assert.equal(await page.getAttribute('#pm-nav [aria-current=page]','id'),'pm-overview');
      assert.deepEqual(await positions(),initial,mode+' header at '+size.width);
      assert.ok(await page.locator('#product-map').evaluate(p=>p.scrollWidth<=p.clientWidth));
      if (mode==='Tree') await page.locator('.pm-tree .pm-card').first().waitFor();
      else assert.equal(await page.inputValue('#rm-query'),'No such feature');
    }
  }
  await page.setViewportSize(desktop);
  await page.goBack();
  await page.locator('[data-rm=Tree][aria-pressed=true]').waitFor();
  await page.goForward();
  await page.locator('[data-rm=Map][aria-pressed=true]').waitFor();
}

async function checkNavigation(page, shot) {
  const nav = page.locator('#pm-nav');
  const toggle = page.locator('#ec-toggle');
  const active = () => nav.locator('[aria-current=page]').getAttribute('id');
  assert.equal(await nav.isVisible(), true, 'Architecture keeps project navigation');
  assert.equal(await active(), 'pm-architecture');
  assert.deepEqual(await page.locator('#sd-track button b').allTextContents(), ['Plan','Design','Build','Validate','Release','Observe']);
  await page.click('#sd-track [data-phase=Build]');
  await page.locator('#sd-detail[open] [data-slice]').first().waitFor();
  await page.keyboard.press('Escape');
  await page.click('#pm-overview');
  await page.locator('.rm-release').first().waitFor();
  await page.fill('#rm-query','No such feature');
  assert.equal(await page.locator('.rm-item').count(),0);
  await checkMapViews(page);
  await page.fill('#rm-query','');
  const switcher = page.locator('#rm-root .ws-modes');
  const before = await switcher.boundingBox();
  await page.locator('.rm-item').first().click();
  await page.locator('#rm-inspector .pm-detail').waitFor();
  assert.deepEqual(await switcher.boundingBox(),before);
  await page.keyboard.press('Escape');
  await page.locator('#rm-inspector').waitFor({state:'detached'});
  await page.locator('#ec-count').filter({hasText:/[1-9]/}).waitFor();
  await shot('sidebar');
  await toggle.click();
  assert.ok((await nav.boundingBox()).width < 80);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  await nav.getByRole('button',{name:'Releases'}).click();
  assert.equal(await active(), 'pm-releases');
  await page.keyboard.press('Control+k');
  const search = page.locator('#ec-query');
  await search.fill('reliable drafts');
  await page.keyboard.press('Enter');
  assert.equal(await active(), 'pm-features');
  assert.ok(await page.inputValue('#pm-filter'));
  await page.click('#ec-search');
  await search.fill('conflicting edits');
  await page.keyboard.press('Enter');
  await page.locator('.pm-detail').waitFor();
  assert.equal(await active(), 'pm-features');
  await page.click('#ec-search');
  await search.fill('quality engineer');
  await page.keyboard.press('Enter');
  await page.locator('#qe-detail').waitFor();
  assert.equal(await active(), 'pm-intelligence');
  await toggle.click();
  await page.click('#pm-architecture');
  await page.locator('.ax-node').first().waitFor();
  await page.selectOption('#ax-feature','DR-1');
  await page.locator('.ax-node.near').first().waitFor();
  await page.locator('.ax-node.mapped').first().click();
  await page.click('[data-ax-tab=Quality]');
  await page.locator('#ax-quality [data-act=quality]').first().waitFor();
  await shot('architecture');
  await page.click('[data-view=Infrastructure]');
  await page.locator('.ax-node.mapped').first().waitFor();
  assert.match(await page.innerText('#ax-root'),/cannot confirm running resources/);
  await page.click('[data-view=Impact]');
  await page.locator('.ax-matrix [data-node]').first().click();
  await page.locator('#ax-inspector').waitFor();
  await page.keyboard.press('/');
  await page.locator('#palette.open #search').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#palette.open').waitFor({state:'hidden'});
  await page.keyboard.press('Control+k');
  await search.fill('not-a-real-action');
  assert.equal(await page.locator('#ec-options [role=option]').count(),0);
  await search.fill('');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#ec-options [aria-selected=true] span').innerText(),'Releases');
  await search.fill('validate');
  await page.keyboard.press('Enter');
  await page.locator('#es-console[open]').waitFor();
  await page.click('#ec-close');
  await page.keyboard.press('Control+k');
  await search.fill('overview');
  await page.keyboard.press('Enter');
  for (const width of [1024,768,390,320]) {
    await page.setViewportSize({width,height:800});
    assert.ok(await page.locator('header').evaluate(h=>h.scrollWidth<=h.clientWidth && h.querySelector('#ec-bar').offsetHeight<=64), 'Project bar at '+width);
    assert.ok(await page.locator('#sd-track').evaluate(h=>h.offsetHeight && h.scrollWidth<=h.clientWidth), 'Lifecycle at '+width);
    assert.ok(await page.locator('#product-map').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  assert.equal(await nav.isVisible(),false);
  await toggle.click();
  await page.locator('#ec-drawer[open] #pm-nav').waitFor();
  await shot('drawer');
  await page.keyboard.press('Escape');
  await page.locator('#ec-toggle:focus').waitFor();
  await toggle.click();
  await page.click('#pm-intelligence');
  await page.locator('#oi-root').waitFor();
  assert.equal(await nav.isVisible(),false);
  await page.setViewportSize({width:1366,height:800});
  await nav.waitFor();
}

async function checkLiveUpdates(page, project, root) {
  const change = (file,text)=>fs.appendFileSync(path.join(root,'tools','console',file),'\n'+text+'\n');
  const refresh = async ()=>{
    await page.click('#btn-more');
    await page.click('#ec-refresh-viewer');
  };
  await page.goto(project);
  await page.locator('#rm-query').waitFor();
  await page.click('[data-rm=List]');
  await page.fill('#rm-query','treasure');
  await page.click('#btn-build');
  await page.selectOption('#pm-editor [name=release]',{label:'Player economy'});
  await page.click('#pm-editor .pm-primary');
  await page.fill('#es-build-spec','A private draft');
  change('workspace.css','body { --live-update-test: applied; }');
  await page.waitForFunction(()=>getComputedStyle(document.body).getPropertyValue('--live-update-test').trim()==='applied',null,{timeout:12000});
  assert.equal(await page.inputValue('#es-build-spec'),'A private draft');
  await page.click('#es-build-close');
  change('navigation.js','window.testUiVersion = 2;');
  await page.locator('#ec-update').waitFor({timeout:12000});
  assert.equal(await page.evaluate(()=>window.testUiVersion),undefined);
  await page.click('#ec-later');
  const cancelled = new Promise(resolve=>page.once('dialog',async dialog=>{
    await dialog.dismiss();
    resolve(dialog.message());
  }));
  await refresh();
  assert.match(await cancelled,/discard unsaved work/);
  assert.equal(await page.inputValue('#es-build-spec'),'A private draft');
  assert.ok(await page.locator('#ec-update').isHidden());
  page.once('dialog',dialog=>dialog.accept());
  await Promise.all([page.waitForEvent('load'),refresh()]);
  await page.locator('[data-rm=List][aria-pressed=true]').waitFor();
  assert.equal(await page.inputValue('#rm-query'),'treasure');
  assert.equal(await page.evaluate(()=>window.testUiVersion),2);
  assert.equal(await page.evaluate(()=>history.state?.esResume),undefined);
  await page.click('#pm-agents');
  await page.locator('#af-range').waitFor();
  await page.selectOption('#af-range','all');
  await page.locator('.af-row').first().click();
  await page.click('[data-section=Timeline]');
  const selected=await page.innerText('#af-inspector h2');
  change('navigation.js','window.testUiVersion = 3;');
  await page.locator('#ec-update').waitFor({timeout:12000});
  await Promise.all([page.waitForEvent('load'),page.click('#ec-apply')]);
  await page.locator('[data-section=Timeline][aria-pressed=true]').waitFor();
  assert.equal(await page.innerText('#af-inspector h2'),selected);
  assert.equal(await page.inputValue('#af-range'),'all');
  assert.equal(await page.evaluate(()=>window.testUiVersion),3);
}

async function checkConsole(demo, project, base, root) {
  await withBrowser('startup',async browser=>{
    const context = await browser.newContext({ viewport:{ width:1366, height:800 } });
    context.setDefaultTimeout(6000);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const shot = async name => {
      if (process.env.EVERSPEC_TEST_SHOTS) await page.screenshot({
        path:path.join(process.env.EVERSPEC_TEST_SHOTS, name + '.png'), animations:'disabled',
      });
    };
    await page.goto(demo);
    await page.click('#pm-overview');
    await page.locator('.rm-idea').first().waitFor();
    // The API walkthrough above has already validated this demo, including manual review.
    assert.equal(await page.innerText('[data-rm=attention] b'),'2');
    await page.click('#pm-releases');
    assert.match(await page.innerText('.pm-release-summary'),/2 need attention/);
    await page.click('[data-act=attention]');
    assert.equal(await page.locator('.rm-item').count(),2);
    assert.match(await page.innerText('.rm-list'),/Resolve conflicting edits/);
    assert.match(await page.innerText('.rm-list'),/Manual recovery/);
    await page.goto(demo);
    await page.locator('#btn-validate').click();
    await page.locator('#ec-run').click();
    await page.locator('#ec-summary').getByText(/1 passed · 1 failed · 1 needs review/).waitFor();
    await shot('demo-results');
    await page.locator('#ec-close').click();
    await checkNavigation(page, shot);
    await page.locator('#pm-agents').click();
    await page.locator('#af-list .af-row').first().waitFor();
    assert.equal(await page.locator('[data-mode=release]').getAttribute('aria-pressed'),'true');
    await page.selectOption('#af-range','all');
    assert.equal(await page.locator('#af-list .af-row').count(),6);
    await shot('agents');
    await page.click('#af-attention');
    assert.ok(await page.locator('#af-list .af-row').count()>=3);
    await page.click('#af-attention');
    await page.click('[data-mode=agent]');
    await page.locator('[data-group]').first().waitFor();
    await page.click('[data-mode=board]');
    assert.equal(await page.locator('.af-board section').count(),4);
    await page.click('#af-filter-toggle');
    await page.selectOption('#af-state','failed');
    assert.equal(await page.locator('#af-list .af-row').count(),3);
    await page.selectOption('#af-state','');
    await page.click('[data-mode=events]');
    await page.selectOption('#af-harness','Codex');
    assert.equal(await page.locator('#af-list .af-row').count(),4);
    for (const width of [1024,768,390,320]) {
      await page.setViewportSize({ width,height:800 });
      assert.ok(await page.locator('#product-map').evaluate(el => el.scrollWidth <= el.clientWidth));
      if (width === 390) await shot('agents-phone');
    }
    await page.setViewportSize({ width:1366,height:800 });
    await page.click('#pm-intelligence');
    await page.locator('#oi-detail').waitFor();
    await shot('intelligence');
    for (const width of [1250,1024,768,390,320]) {
      await page.setViewportSize({width,height:840});
      for (const target of ['#product-map','header'])
        assert.ok(await page.locator(target).evaluate(el => el.scrollWidth <= el.clientWidth),target+' overflow at '+width);
      if (width === 390) await shot('intelligence-phone');
    }
    await page.setViewportSize({width:1366,height:800});
    await page.selectOption('#oi-kind','skill');
    await page.click('[data-oi=draft]');
    assert.match(await page.inputValue('.oi-preview'),/Acceptance targets/);
    await shot('intelligence-draft');
    assert.equal(await page.locator('[data-get=patch]').count(),0);
    await page.check('#pm-editor [type=checkbox]');
    await page.click('#pm-editor .pm-primary');
    await page.locator('[data-get=patch]').waitFor();
    assert.equal(await page.locator('[data-get=pr]').count(),0);
    const download = page.waitForEvent('download');
    await page.click('[data-get=patch]');
    assert.equal((await download).suggestedFilename(),'proposal.patch');
    await page.click('#pm-editor .pm-primary');
    await page.click('[data-oi=adopt]');
    await page.check('#pm-editor [type=checkbox]');
    await page.click('#pm-editor .pm-primary');
    await page.locator('#oi-detail h3').filter({hasText:'Impact since'}).waitFor();
    await page.click('[data-tab=review]');
    await page.selectOption('#oi-kind','agent');
    await page.click('[data-oi=dismiss]');
    await page.click('[data-tab=saved]');
    await page.click('[data-oi=restore]');
    await page.click('#pm-agents');
    await page.click('#af-tools');
    await page.click('#af-review');
    await page.fill('#pm-editor input[name=harness]','Team harness');
    await page.click('#pm-editor .pm-primary');
    const preview = await page.inputValue('[aria-label="Evidence preview"]');
    assert.match(preview,/No tools, writes or external actions/);
    await page.check('#pm-editor [type=checkbox]');
    await page.click('#pm-editor .pm-primary');
    const request = await page.inputValue('[aria-label="Harness request"]');
    assert.equal(request,preview);
    const sample = JSON.parse(request.split('\n').find(s=>s.startsWith('{"reference"')));
    await page.click('#pm-editor [data-act=cancel]');
    await page.locator('#af-inspector').getByText(/Team harness/).first().waitFor();
    await shot('intelligence-agent');
    await page.click('[data-op=finding]');
    await page.fill('#pm-editor textarea[name=finding]',JSON.stringify({...sample,title:'Check a second save',
      reason:'Two saves may overwrite a revision.',trial:'Repeat the save with an outdated revision.'}));
    await page.check('#pm-editor [type=checkbox]');
    await page.click('#pm-editor .pm-primary');
    await page.locator('#oi-detail h2').getByText('Check a second save').waitFor();
    await shot('intelligence-result');
    await page.click('[data-oi=draft]');
    assert.match(await page.inputValue('.oi-preview'),/Repeat the save/);
    assert.equal(await page.locator('[data-get=patch]').count(),0);
    await page.click('#pm-editor [data-act=cancel]');
    await page.click('[data-oi=settings]');
    await page.uncheck('#pm-editor [name=enabled]');
    await page.click('#pm-editor .pm-primary');
    await page.getByText('Observation paused',{exact:true}).waitFor();
    await page.click('#oi-root [data-act=quality]');
    await page.locator('#qe-detail').waitFor();
    assert.match(await page.innerText('#qe-root'),/Blocked/);
    await page.goto(project);
    await page.locator('#btn-validate').click();
    await page.locator('#ec-edit').click();
    await page.locator('#ec-url').fill(base);
    await page.locator('#ec-fields select').first().selectOption('browser');
    await page.locator('#ec-fields input[name=expect]').first().fill('Create project');
    await shot('setup');
    await page.locator('#ec-run').click();
    await page.locator('#ec-summary').getByText(/1 passed · 0 failed · 1 needs review/).waitFor({ timeout:30000 });
    // The last result streams before the browser closes and the run commits.
    await page.locator('#ec-run').filter({hasText:'Validate again'}).waitFor({timeout:30000});
    assert.doesNotMatch(await page.innerText('#ec-summary'),/Incomplete/);
    await page.locator('#ec-close').click();
    await page.route('**/api/console', route => {
      const { action } = route.request().postDataJSON();
      if (action === 'link') return route.fulfill({ json:{ repo:'org/app', commits:[
        { sha:'a'.repeat(40), subject:'Save the draft', date:'2026-12-27', author:'Team' },
      ] } });
      if (action === 'diff') return route.fulfill({ json:{ files:[
        { path:'app.js', status:'modified', added:1, removed:1, patch:'@@ -1 +1 @@\n-old\n+<img src=x>' },
      ] } });
      return route.continue();
    });
    await page.locator('#btn-github').click();
    await page.locator('#ec-repo').fill('org/app');
    await page.locator('#ec-link button').click();
    await page.locator('#ec-list button').click();
    assert.equal((await page.locator('#ec-diff .added').innerText()).trim(), '+<img src=x>');
    assert.equal(await page.locator('#ec-diff img').count(), 0);
    await shot('repository');
    await page.locator('#ec-close').click();
    await page.click('#pm-intelligence');
    await page.click('[data-tab=observer]');
    await page.locator('#oi-root h2').filter({hasText:'Observer activity'}).waitFor();
    assert.match(await page.innerText('#oi-root'),/3 completed runs · 3 passed · 0 failed · 3 need review/);
    await page.click('[data-oi=settings]');
    const exporting = page.waitForEvent('download');
    await page.click('#pm-editor [data-export-history]');
    const downloadHistory = await exporting;
    assert.equal(downloadHistory.suggestedFilename(),'everspec-intelligence-history.json');
    assert.equal(JSON.parse(fs.readFileSync(await downloadHistory.path(),'utf8')).validation_runs.length,3);
    await page.check('#pm-editor [name=clearHistory]');
    await page.click('#pm-editor .pm-primary');
    await page.click('[data-tab=observer]');
    await page.getByText('0 completed runs',{exact:false}).waitFor();
    await page.locator('#pm-architecture').click();
    await page.click('[data-view=Graph]');
    for (const width of [1550,1280,1024,768,390,320]) {
      await page.setViewportSize({ width, height:800 });
      if (width <= 480) await page.locator('#ec-menu #filters-btn').waitFor({state:'attached'});
      const { x, y, width:w } = await page.locator('#btn-panel').boundingBox();
      assert.ok(x + w <= width, 'Header exceeds ' + width + 'px');
      const validate = await page.locator('#btn-validate').boundingBox();
      assert.ok(y >= validate.y + validate.height, 'Map controls belong below global actions');
      assert.ok(await page.locator('header').evaluate(el => el.scrollWidth <= el.clientWidth), 'Map toolbar overflow at ' + width);
      assert.ok(await page.locator('#stage').evaluate(el => el.offsetLeft >= document.querySelector('#pm-nav').getBoundingClientRect().right));
      if ([1280,390].includes(width)) await shot('map-' + width);
    }
    await page.locator('#btn-more').click();
    await page.locator('#ec-menu #filters-btn').click();
    await page.locator('#legend.open').waitFor();
    await page.locator('#btn-validate').click();
    await shot('phone');
    assert.equal(await page.locator('#es-console').evaluate(d => d.scrollWidth <= d.clientWidth), true);
    await page.setViewportSize({ width:1366, height:800 });
    const populated = await checkProduct(page, base, shot, root);
    await checkLargeRoadmap(page,demo,shot);
    const live = await context.newPage();
    live.on('pageerror', e=>errors.push(e.message));
    await checkLiveUpdates(live,populated,root);
    await live.close();
    assert.deepEqual(errors, []);
  });
}

async function checkLargeRoadmap(page,demo,shot) {
  const {productFor} = await import('../tools/console/product.mjs');
  const data = {vision:'Support writers',releases:[],features:[],slices:[]};
  for (let i=1;i<=12;i++) {
    const release = 'r'+i;
    data.releases.push({id:release,name:'Milestone '+i,goal:'',type:'Enhancement'});
    for (let j=1;j<=10;j++) {
      const id = release+'f'+j;
      data.features.push({id,name:'Feature '+i+'.'+j,audience:'Writers',outcome:'Retain changes'});
      data.slices.push({id,release,feature:id,scope:'Restore edits',stories:[],result:'unknown',metric:'',evidence:'',deferred:'',
        priority:j===3?'High':'Normal',delivery:j===5?'blocked':'planned',dependencies:i>1?['r'+(i-1)+'f'+j]:[]});
    }
  }
  const product = productFor(data,[]);
  await page.route('**/api/console',async route=>{
    if (route.request().postDataJSON()?.action!=='product') return route.fallback();
    const response = await route.fetch();
    await route.fulfill({response,json:{...await response.json(),product}});
  });
  await page.setViewportSize({width:1366,height:800});
  await page.goto(demo);
  await page.click('#pm-overview');
  await page.locator('[data-expand=r12]').waitFor();
  assert.equal(await page.locator('.rm-release').count(),12);
  assert.equal(await page.locator('.rm-item:visible').count(),10);
  await page.click('[data-rm=attention]');
  assert.equal(await page.locator('.rm-item:visible').count(),12);
  await page.click('[data-rm=List]');
  assert.equal(await page.locator('.rm-item').count(),12);
  await page.selectOption('#rm-sort','name');
  await page.click('[data-rm=save]');
  await page.fill('#pm-editor [name=name]','Review across releases');
  await page.click('#pm-editor .pm-primary');
  await page.locator('#pm-editor').waitFor({state:'hidden'});
  await page.click('[data-rm=reset]');
  assert.equal(await page.locator('.rm-item').count(),120);
  await page.selectOption('#rm-views',{label:'Review across releases'});
  assert.equal(await page.locator('.rm-item').count(),12);
  await page.click('[data-rm=Map]');
  await page.click('[data-expand=r12]');
  assert.equal(await page.locator('.rm-item:visible').count(),11);
  await page.click('[data-rm=reset]');
  await page.click('[data-expand=r11]');
  await page.click('[data-inspect=r11f8]');
  await page.click('[data-rm=trace]');
  assert.equal(await page.locator('.rm-related [data-inspect]').count(),2);
  await shot('dependencies');
  await page.click('#rm-inspector [data-act=feature]');
  await page.locator('.pm-wrap > .pm-detail').waitFor();
  await page.goBack();
  await page.locator('#rm-inspector').waitFor();
  assert.ok(await page.locator('#product-map').evaluate(el=>el.scrollTop>0));
  await page.goForward();
  await page.locator('.pm-wrap > .pm-detail').waitFor();
  await page.click('#pm-overview');
  await page.keyboard.press('Escape');
  await page.selectOption('#sd-track select','r11');
  await page.locator('#sd-track [data-phase=Build][data-state=blocked]').waitFor();
  await page.click('#pm-agents');
  assert.equal(await page.inputValue('#sd-track select'),'r11');
  await page.reload();
  await page.click('#pm-overview');
  await page.locator('#rm-views').waitFor();
  assert.equal(await page.inputValue('#sd-track select'),'r11');
  assert.equal(await page.getAttribute('[data-expand=r11]','aria-expanded'),'true');
  for (const width of [1440,1024,390,320]) {
    await page.setViewportSize({width,height:800});
    for (const selector of ['#sd-track','#product-map']) {
      assert.ok(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth),selector+' at '+width);
    }
  }
  await checkAgentScale(page,demo,shot);
}

async function checkAgentScale(page,demo,shot) {
  const {fleet}=await import('../tools/console/fleet.mjs');
  const journal=fleet(null);
  const assigned=[];
  for (let i=0;i<50;i++) {
    const slice='r'+(Math.floor(i/5)+1)+'f'+(i%5+1);
    const [item]=journal({action:'assign',agent:'Builder '+i,harness:'Test adapter',title:'Restore edit '+i,
      phase:'Build',slice,instruction:'Restore edits',outcome:'Keep changes'},'adapter').activities;
    assigned.push(item);
  }
  const [done]=journal({action:'assign',agent:'Editor',harness:'Other tool',title:'Earlier edit',
    phase:'Build',slice:'r1f1',instruction:'Retain data',outcome:'Keep changes'},'adapter').activities;
  const report=(a,state)=>journal({action:'report',state,id:a.id,seq:a.seq,detail:'Confirmed update'},'adapter');
  report(done,'completed');
  await page.route('**/api/console',route=>{
    const body=route.request().postDataJSON();
    if (body.action==='fleet' || body.action==='request') return route.fulfill({json:journal(body)});
    return route.fallback();
  });
  await page.setViewportSize({width:1440,height:850});
  await page.goto(demo);
  await page.click('#pm-agents');
  await page.locator('[data-group="release-r10"]').waitFor();
  assert.equal(await page.locator('#af-list > .af-group').count(),10);
  assert.equal(await page.innerText('#af-attention b'),'10');
  await shot('agents-scale');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'af-search');
  await page.keyboard.press('Escape');
  await page.click('[data-mode=agent]');
  assert.equal(await page.locator('[data-group]').count(),50);
  await page.click('[data-mode=release]');
  await page.selectOption('#af-release','r1');
  assert.equal(await page.locator('.af-row').count(),5);
  await page.locator('.af-row').first().click();
  await page.keyboard.press('ArrowDown');
  assert.match(await page.innerText('#af-inspector h2'),/Restore edit 3/);
  await page.click('[data-section=Instructions]');
  report(assigned[1],'running');
  await page.locator('.af-row').first().filter({hasText:'Restore edit 1'}).waitFor({timeout:12000});
  assert.match(await page.innerText('#af-inspector h2'),/Restore edit 3/);
  assert.equal(await page.getAttribute('[data-section=Instructions]','aria-pressed'),'true');
  await page.click('#af-filter-toggle');
  await page.selectOption('#af-phase','Build');
  await page.click('[data-do=save]');
  await page.fill('#pm-editor [name=name]','Release one builders');
  await page.click('#pm-editor .pm-primary');
  await page.locator('#pm-editor').waitFor({state:'hidden'});
  await page.click('[data-do=clear]');
  await page.selectOption('#af-views',{label:'Release one builders'});
  assert.equal(await page.inputValue('#af-release'),'r1');
  await page.click('#af-add');
  assert.equal(await page.inputValue('#pm-editor [name=release]'),'r1');
  assert.equal(await page.inputValue('#pm-editor [name=phase]'),'Build');
  assert.equal(await page.inputValue('#pm-editor [name=slice]'),'');
  await page.click('#af-match button');
  assert.equal(await page.inputValue('#pm-editor [name=agent]'),'Editor');
  await page.click('#pm-editor [data-act=cancel]');
  await page.click('[data-do=select]');
  await page.locator('[data-pick]').nth(0).check();
  await page.locator('[data-pick]').nth(1).check();
  await page.selectOption('#af-command','pause');
  await page.click('[data-do=bulk]');
  assert.ok(journal().activities.every(a=>!a.request));
  report(assigned[4],'running');
  await page.check('#pm-editor [type=checkbox]');
  await page.click('#pm-editor .pm-primary');
  await page.locator('#pm-editor [role=alert]').filter({hasText:'Activity changed'}).waitFor();
  assert.ok(journal().activities.every(a=>!a.request));
  await page.click('#pm-editor [data-act=cancel]');
  const changed=page.locator('[data-pick="'+assigned[4].id+'"]');
  await changed.uncheck();
  await changed.check();
  await page.selectOption('#af-command','pause');
  await page.click('[data-do=bulk]');
  await page.check('#pm-editor [type=checkbox]');
  await page.click('#pm-editor .pm-primary');
  await page.locator('#pm-editor').waitFor({state:'hidden'});
  assert.equal(journal().activities.filter(a=>a.request==='pause' && a.state==='running').length,2);
  await page.click('#af-attention');
  assert.equal(await page.locator('.af-row').count(),2);
  await page.click('#af-inspector [data-go=Timeline]');
  assert.equal(await page.getAttribute('[data-section=Timeline]','aria-pressed'),'true');
  await page.selectOption('#af-range','finished');
  await page.click('[data-do=archive]');
  await page.locator('.af-row').waitFor({state:'detached'});
  await page.selectOption('#af-range','archived');
  assert.match(await page.innerText('#af-list'),/Earlier edit/);
  await page.click('[data-do=archive]');
  await page.locator('.af-row').waitFor({state:'detached'});
  await page.selectOption('#sd-track select','r1');
  await page.click('#sd-track [data-phase=Build]');
  await page.click('#sd-detail [data-action=agents]');
  assert.equal(await page.inputValue('#af-phase'),'Build');
  assert.equal(await page.inputValue('#af-release'),'r1');
  for (const width of [768,390,320]) {
    await page.setViewportSize({width,height:800});
    await page.locator('.af-row').first().click();
    await page.locator('#af-inspector').waitFor();
    assert.ok(await page.locator('#product-map').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await page.click('#af-inspector [data-do=close]');
    await page.locator('#af-list').waitFor();
  }
}

async function checkProduct(page, base, shot, root) {
  const click = selector => page.locator(selector).first().click();
  const field = key => page.locator('#pm-editor [name=' + key + ']');
  const save = async () => {
    await click('#pm-editor .pm-primary');
    await page.locator('#pm-editor').waitFor({ state:'hidden' });
  };
  await page.goto(base);
  await page.fill('#name','Nightcap');
  await page.fill('#spec','Let returning players make progress in short sessions.');
  await page.fill('#release-name','Player economy');
  assert.equal(await page.inputValue('#release-type'),'General');
  await page.selectOption('#release-type','Enhancement');
  await click('#create');
  await page.locator('.pm-root').waitFor({ timeout:30000 });
  assert.match(await page.innerText('.pm-release'), /Enhancement/i);
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.evaluate(() => window.Everspec.graph.requirements.items.length),0);
  const url = page.url();
  await page.keyboard.press('Control+k');
  await page.fill('#ec-query','add feature');
  await page.keyboard.press('Enter');
  await field('name').waitFor();
  await click('#pm-editor [data-act=cancel]');
  await click('[data-act=add]');
  assert.ok(await field('scope').inputValue(),'first draft keeps the vision');
  await field('name').fill('Treasure hunting');
  await field('outcome').fill('Give players a reason to spend platinum.');
  await field('audience').fill('Returning players');
  await field('scope').fill('Buy a map from one merchant.');
  await click('#pm-editor .pm-primary');
  await field('criteria').fill('The merchant offers a treasure map.');
  await field('paths').locator('..').locator('..').locator('summary').click();
  await field('paths').fill('src/merchant');
  await save();
  await click('.pm-card');
  await click('[data-act=quality]');
  await page.locator('#qe-detail').waitFor();
  assert.match(await page.innerText('#qe-detail'),/Without AI/i);
  await click('[data-qe=configure]');
  await field('mode').selectOption('ai');
  await field('scenario').fill('Summarize a map costing 45 platinum.');
  await field('expected').fill('Report the exact price and no extra rewards.');
  await field('exact').check();
  await save();
  await page.locator('#qe-detail').getByText('Grounding',{exact:true}).waitFor();
  for (const width of [320,390,768,1366]) {
    await page.setViewportSize({width,height:840});
    assert.ok(await page.locator('#product-map').evaluate(el=>el.scrollWidth<=el.clientWidth),'Quality overflow at '+width);
  }
  await shot('quality-plan');
  await click('[data-qe=evaluate]');
  await field('harness').fill('Independent harness');
  await field('session').fill('synthetic-review');
  await click('#pm-editor .pm-primary');
  await page.locator('[aria-label="Quality preview"], #pm-editor [role=alert]:not(:empty)').first().waitFor();
  assert.equal(await page.locator('#pm-editor [role=alert]').textContent(), '');
  const preview=await page.inputValue('[aria-label="Quality preview"]');
  await page.check('#pm-editor [type=checkbox]');
  await click('#pm-editor .pm-primary');
  assert.equal(await page.inputValue('[aria-label="Quality request"]'),preview);
  const result=JSON.parse(preview.split('\n').find(line=>line.startsWith('{"reference"')));
  for (const r of result.results) {
    r.scores?.fill(2);
    r.observations?.fill('Report the exact price and no extra rewards.');
    r.evidence='Synthetic reference matched.';
  }
  result.results.find(r=>r.id==='grounding').scores[1]=0;
  await click('#pm-editor [data-act=cancel]');
  await click('[data-op=evaluation]');
  await field('evaluation').fill(JSON.stringify(result));
  await page.check('#pm-editor [type=checkbox]');
  await save();
  await page.locator('#qe-detail').getByText('Blocked',{exact:true}).waitFor();
  await click('#qe-detail [data-act=feature]');
  await click('#btn-build');
  assert.match(await page.inputValue('#es-build-spec'),/The merchant offers a treasure map/);
  await click('#es-build-close');
  await click('[data-act=handoff]');
  await page.fill('#es-build-agent','Builder');
  const request = await page.inputValue('#es-build-request');
  assert.match(request,/Release: Player economy \(Enhancement\)/);
  assert.match(request,/src\/merchant/);
  assert.match(request,/The merchant offers a treasure map/);
  await click('#af-track');
  assert.equal(await field('outcome').inputValue(),'Give players a reason to spend platinum.');
  await save();
  await click('#es-build-back');
  await click('[data-act=agents]');
  await page.locator('#af-inspector').getByText(/Builder/).first().waitFor();
  const secondTab = await page.context().newPage();
  await secondTab.goto(url);
  await secondTab.click('#pm-agents');
  await secondTab.click('[data-op=report]');
  await secondTab.fill('#pm-editor textarea','A superseded operator report.');
  await click('[data-op=report]');
  await field('state').selectOption('running');
  await field('detail').fill('Reviewing <b>map</b> requirements.');
  await save();
  assert.ok((await page.innerText('#af-inspector')).includes('Reviewing <b>map</b> requirements.'));
  assert.equal(await page.locator('#af-inspector p b').count(),0);
  await secondTab.click('#pm-editor .pm-primary');
  await secondTab.locator('#pm-editor [role=alert]').filter({hasText:/Activity changed/}).waitFor();
  await secondTab.close();
  await click('#af-tools');
  await click('#af-audit');
  await page.check('#pm-editor [type=checkbox]');
  await save();
  await page.reload();
  await click('#pm-agents');
  await click('#af-tools');
  await page.getByText('Immutable history',{exact:true}).waitFor();
  await click('[data-section=Timeline]');
  const queuedBuild = await page.locator('[data-restore]').first().getAttribute('data-restore');
  assert.equal(queuedBuild,'3'); // The quality assignment and its evaluation occupy the first two events.
  await click('[data-restore]');
  await field('reason').fill('Incorrect status.');
  await save();
  await click('[data-section=Timeline]');
  assert.ok((await page.innerText('#af-inspector')).includes('Rolled back to #'+queuedBuild));
  await click('[data-section=Overview]');
  await click('#af-inspector [data-act=feature]');
  await click('[data-act=criterion]');
  assert.match(await page.innerText('#rq-read'),/The merchant offers a treasure map/);
  await page.keyboard.press('Escape');
  await click('[data-act=status]');
  await field('delivery').selectOption('built');
  await save();
  await click('[data-act=validate]');
  await page.fill('#ec-url',base);
  await page.selectOption('#ec-fields select','json');
  await page.locator('#ec-fields input[name=pointer]').waitFor();
  await page.locator('#ec-fields input[name=expect]').fill('{"id":"new","owner":"Support"}');
  await page.selectOption('#ec-fields select','http');
  await page.fill('#ec-fields input[name=expect]','absent-text');
  await click('#ec-run');
  await page.locator('#ec-cards [data-state=failed]').waitFor();
  // The result streams before the launcher finishes saving console.json.
  await page.locator('#ec-run').filter({hasText:'Validate again'}).waitFor();
  assert.doesNotMatch(await page.innerText('#ec-summary'),/Incomplete/);
  await click('#ec-watch');
  await page.locator('.pm-card.red').waitFor();
  // Supply a local link fixture without contacting GitHub or requiring a credential.
  const projects = path.join(root,'.everspec-projects');
  const nightcap = fs.readdirSync(projects).find(id => id.startsWith('nightcap-'));
  const configFile = path.join(projects,nightcap,'.everspec','console.json');
  const previous = fs.readFileSync(configFile,'utf8');
  fs.writeFileSync(configFile,JSON.stringify({...JSON.parse(previous),repo:'org/nightcap'}));
  await click('#pm-intelligence');
  await click('#oi-root [data-tab=review]');
  await page.selectOption('#oi-kind','agent');
  await page.locator('#oi-detail').getByText(/org\/nightcap/).waitFor();
  await click('[data-oi=draft]');
  assert.match(await page.inputValue('.oi-preview'),/Inventory and rewards reviewer/);
  await page.check('#pm-editor [type=checkbox]');
  await click('#pm-editor .pm-primary');
  await click('[data-get=pr]');
  const handoff = await page.inputValue('[aria-label="PR handoff"]');
  assert.match(handoff,/org\/nightcap only/);
  assert.match(handoff,/docs\/agents\/treasure-hunting-reviewer-/);
  assert.doesNotMatch(handoff,/Private|Reviewing <b>|src\/merchant/);
  await shot('intelligence-pr');
  await click('#pm-editor [data-act=cancel]');
  fs.writeFileSync(configFile,previous);
  await click('#pm-overview');
  await click('#btn-validate');
  await click('#ec-edit');
  await page.fill('#ec-fields input[name=expect]','Create project');
  await click('#ec-run');
  await page.locator('#ec-cards [data-state=passed]').waitFor();
  await page.locator('#ec-run').filter({hasText:'Validate again'}).waitFor();
  assert.doesNotMatch(await page.innerText('#ec-summary'),/Incomplete/);
  await click('#ec-watch');
  await page.reload();
  await page.locator('.pm-card.blue').waitFor();
  await page.locator('#sd-track [data-phase=Validate][data-state=complete]').waitFor();
  await page.locator('#sd-track [data-phase=Release][data-state=review]').waitFor();
  await click('#sd-track [data-phase=Release]');
  await click('#sd-detail [data-action=record]');
  await field('evidence').fill('Version 1 shipped to playtest on 28 December.');
  await save();
  await page.locator('#sd-track [data-phase=Release][data-state=complete]').waitFor();
  await page.locator('#sd-track [data-phase=Observe][data-state=pending]').waitFor();
  assert.match(await page.innerText('.pm-card'),/Passed/);
  assert.match(await page.innerText('.pm-card'),/Unmeasured/);
  await click('.pm-card');
  await click('[data-act=status]');
  await field('result').selectOption('met');
  await field('metric').fill('Ten players return this week.');
  await field('evidence').fill('Playtest recorded 12 returning players.');
  await save();
  await page.locator('#sd-track [data-phase=Observe][data-state=complete]').waitFor();
  await click('[data-act=target]');
  await page.getByText('Product impact',{exact:true}).waitFor();
  await click('[data-pm]');
  await click('#pm-overview');
  await page.locator('.pm-card.green').waitFor();
  await click('#pm-releases');
  await click('[data-act=release]');
  await field('name').fill('Group play');
  await field('type').selectOption('MVP');
  await field('goal').fill('Let friends play together.');
  await save();
  await page.locator('.pm-releases article').last().getByText('Edit',{exact:true}).click();
  assert.equal(await field('type').inputValue(),'MVP');
  await field('type').selectOption('Modernization');
  await save();
  await page.locator('.pm-releases article').last().getByText('View features').click();
  assert.match(await page.innerText('.pm-entry'),/Modernization/i);
  await click('#pm-overview');
  await page.locator('.pm-branch').last().locator('[data-act=add]').click();
  await field('reuse').selectOption({ label:'Treasure hunting' });
  await field('scope').fill('Share the hunt with your group.');
  await click('#pm-editor .pm-primary');
  await save();
  await page.goto(url);
  await page.locator('.pm-card.gray').waitFor();
  assert.equal(await page.locator('.pm-card.green').count(),1);
  assert.equal(await page.locator('.pm-card').count(),2);
  await click('#btn-build');
  await field('release').selectOption({ label:'Group play' });
  await save();
  assert.match(await page.inputValue('#es-build-spec'),/Share the hunt/);
  assert.match(await page.inputValue('#es-build-spec'),/Group play \(Modernization\)/);
  assert.match(await page.inputValue('#es-build-spec'),/Release goal: Let friends play together/);
  assert.doesNotMatch(await page.inputValue('#es-build-spec'),/Buy a map/);
  await click('#es-build-close');
  await page.route('**/api/console', route => {
    const { action } = route.request().postDataJSON();
    if (action === 'link') return route.fulfill({ json:{ repo:'org/app', commits:[
      { sha:'a'.repeat(40), subject:'Update shop', date:'2026-12-27', author:'Team' },
    ] } });
    if (action === 'diff') return route.fulfill({ json:{ files:[
      { path:'src/merchant/shop.js', status:'modified', added:1, removed:0, patch:'+map' },
    ] } });
    return route.fallback();
  });
  await click('#btn-github');
  await page.fill('#ec-repo','org/app');
  await click('#ec-link button');
  await click('#ec-list button');
  await click('#ec-diff button');
  assert.match(await page.innerText('.pm-detail'),/Buy a map/);
  await click('#pm-overview');
  await shot('product');
  for (const width of [1024,768,390,320]) {
    await page.setViewportSize({ width,height:800 });
    assert.ok(await page.locator('#product-map').evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.ok(await page.locator('header').evaluate(el => el.scrollWidth <= el.clientWidth));
  }
  return url;
}
