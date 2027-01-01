import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { github, repository } from '../tools/console/github.mjs';
import { planFor, validate } from '../tools/console/validate.mjs';
import { withBrowser } from './browser-evidence.mjs';

test('links only GitHub repositories and retrieves bounded read-only commit data', async () => {
  for (const input of ['org/product','https://github.com/org/product.git/','git@github.com:org/product.git'])
    assert.equal(repository(input), 'org/product');
  for (const bad of ['org/..','owner/.git','https://me@github.com/org/repo','org/a?b','org/a/b','//localhost/org/repo'])
    assert.throws(() => repository(bad));
  const sha = 'a'.repeat(40);
  const data = await github('org/product', undefined, async (url, opts) => {
    assert.equal(url, 'https://api.github.com/repos/org/product/commits?per_page=20');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.method, undefined);
    return Response.json([{ sha, commit: { message:'Title\nBody', author:{name:'Dev',date:'2026-01-01'} } }]);
  });
  assert.deepEqual(data.commits, [{ sha, subject:'Title', author:'Dev', date:'2026-01-01' }]);
  await assert.rejects(github('org/product', '../other'), /Select a commit/);
  const diff = await github('org/product', sha, async url => {
    assert.equal(url, 'https://api.github.com/repos/org/product/commits/' + sha);
    return Response.json({ sha, files:[
      { filename:'<img>', patch:'-old\n+new\n' + 'x'.repeat(70000) }, { filename:'binary' },
    ] }, { headers:{link:'next'} });
  });
  assert.ok(diff.partial && diff.files[0].clipped);
  assert.match(diff.files[0].patch, /^-old\n\+new/);
  assert.equal(diff.files[1].patch, '');
  await assert.rejects(github('org/product', undefined, async () => new Response(null,{ status:404 })), /access/);
});

const reqs = ['Load','Mismatch','Bad status','Redirect','Manual','Browser'].map((title,i) => ({ id:'AC-'+i, title }));
const check = { ...reqs[0], kind:'http', path:'/app', expect:'Saved' };
test('rejects remote hosts, cross-origin paths, stale titles and empty assertions', () => {
  const url = 'http://localhost:3000';
  for (const host of ['http://example.org:3000', 'http://me@localhost:3000', url+'/path', 'file:///app'])
    assert.throws(() => planFor({ url:host, checks:[check] }, reqs));
  for (const change of [{ path:'//other' },{ path:'/\\other' },{ title:'Old' },{ expect:' ' },{ kind:'shell' },
    {expect:'Authorization: Bearer fixture-only'},{kind:'browser',label:'Field',value:'password=sample-synthetic'}])
    assert.throws(() => planFor({ url, checks:[{ ...check, ...change }] }, reqs));
  assert.throws(() => planFor({ url, checks:[check,check] }, reqs));
});

async function fixture(t) {
  const app = http.createServer((req,res) => {
    if (req.url === '/redirect') return res.writeHead(302,{ Location:'/app' }).end();
    if (req.url === '/error') return res.writeHead(503).end('Saved');
    res.writeHead(200, { 'Content-Type':'text/html' });
    res.end('<label>Title<input></label><button onclick="document.querySelector(\'output\').textContent=document.querySelector(\'input\').value">Save</button><output></output><!-- Saved -->');
  });
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(() => app.close());
  return 'http://127.0.0.1:' + app.address().port;
}
test('streams real HTTP outcomes and marks untested and unavailable checks for review', async t => {
  const url = await fixture(t);
  const checks = [check, { ...check,...reqs[1],expect:'absent' }, { ...check,...reqs[2],path:'/error' },
    { ...check,...reqs[3],path:'/redirect' }, { ...check,...reqs[5],kind:'browser' }];
  const events = [];
  await validate(planFor({ url,checks }, reqs), reqs, event => events.push(event), new AbortController().signal, async () => { throw Error(); });
  assert.deepEqual(events.map(e => e.state), ['running','passed','running','failed','running','failed','running','review','review','running','review']);
  assert.match(events[5].detail,/503/);
  assert.match(events.at(-1).detail,/Browser unavailable/);
  const stop = new AbortController(), aborted = [];
  await validate({ url, checks }, reqs, event => { aborted.push(event); stop.abort(); }, stop.signal);
  assert.equal(aborted.length, 1);
});

test('browser journey fills, submits and checks visible text', { skip: !process.env.EVERSPEC_TEST_BROWSER }, async t => {
  const url = await fixture(t);
  const checks = [{ ...check, kind:'browser', label:'Title', value:'New book', click:'Save', expect:'New book' }];
  await withBrowser('validation',async (browser,remember)=>{
    const events = [];
    const create=browser.newContext.bind(browser);
    t.mock.method(browser,'newContext',async options=>{
      const context=await create(options);
      const close=context.close.bind(context);
      t.mock.method(context,'close',async()=>{ await remember(context.pages()[0]); await close(); });
      return context;
    });
    await validate(planFor({ url, checks }, reqs), reqs.slice(0,1), e => events.push(e), new AbortController().signal, async () => browser);
    assert.equal(events.at(-1).state, 'passed', events.at(-1).detail);
  });
});
