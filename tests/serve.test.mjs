// The map's local server: it listens only on this machine, and its API answers only the map page it
// served (a per-start token, from the same origin), so other websites can't use it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { shopApp, scanAndBuild, cleanup } from './helpers.mjs';

let root, server, base, token;
before(async () => {
  root = shopApp();
  scanAndBuild(root);
  const port = 20000 + Math.floor(Math.random() * 20000);
  // No engine is requested. These are the default launch settings.
  server = spawn(process.execPath, [path.join(root, 'everspec', 'serve.mjs'), '--port', String(port), '--no-open'], {
    cwd: root, env: { ...process.env, EVERSPEC_ENGINE: '' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  base = await new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`server didn't start: ${out}`)), 20000);
    server.stdout.on('data', (d) => { out += d; const m = /Everspec: (http:\/\/\S+)/.exec(out); if (m) { clearTimeout(timer); resolve(m[1]); } });
    server.on('exit', (code) => reject(new Error(`server exited (${code}): ${out}`)));
  });
  token = /"token":"([0-9a-f]+)"/.exec(await (await fetch(base + '/')).text())?.[1];
});
after(async () => {
  // wait for the server to exit first: on Windows its working folder can't be removed while it runs
  if (server && server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
  cleanup(root);
});

const api = (p, { headers = {}, ...opts } = {}) => fetch(base + p, { ...opts, headers: { 'content-type': 'application/json', ...headers } });

test('failure history requires the local token and rejects foreign, stale or fabricated decisions', async () => {
  const headers = { 'x-everspec-token': token };
  const post = (url, body, h = headers) => api(url, { method: 'POST', headers: h, body: JSON.stringify(body) });
  assert.equal((await api('/api/improvements')).status, 403);
  assert.equal((await post('/api/improvements', {}, { ...headers, origin:'https://example.org' })).status, 403);
  assert.equal((await post('/api/build-outcome', { mode: 'verifier', ok:true })).status, 400);
  const response = await post('/api/build-outcome', { mode:'starter', ok:false, spec:'OMIT_PRIVATE_DATA' });
  assert.equal(response.status, 201);
  const history = await response.json();
  assert.doesNotMatch(JSON.stringify(history), /OMIT_PRIVATE_DATA/);
  const item = history.items.find(i => i.kind === 'starter');
  assert.equal(item.route, 'Build lead');
  const d = { key:item.key, version:item.version, by:'Build', cause:'Empty body', change:'Require a criterion',
    why:'The starter needs an assertion', prevent:'Check drafts for content' };
  assert.equal((await post('/api/improvements', { ...d, phase:'Improved' })).status, 409);
  assert.equal((await post('/api/improvements', d)).status, 201);
  assert.equal((await post('/api/improvements', d)).status, 409);
  await post('/api/build-outcome', {mode:'starter',ok:true});
  const h = await (await post('/api/build-outcome', {mode:'starter',ok:true})).json();
  assert.equal(h.restored, 1);
  assert.equal(h.improved, 0);
});

test('it listens on 127.0.0.1 only', () => {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
});

test('the page it serves carries a fresh token', () => {
  assert.match(token || '', /^[0-9a-f]{32}$/);
});

test('API calls without the token are refused', async () => {
  assert.equal((await api('/api/flows')).status, 403);
  assert.equal((await api('/api/ask', { method: 'POST', body: '{"question":"hi"}' })).status, 403);
  assert.equal((await api('/api/flows', { headers: { 'x-everspec-token': 'wrong' } })).status, 403);
});

test('API calls with the token from another website are refused', async () => {
  const r = await api('/api/flows', { headers: { 'x-everspec-token': token, origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
});

/** A request to the server under another host name, as a site that rebinds its domain to 127.0.0.1 would send. */
const asHost = (host, p) => new Promise((resolve, reject) => {
  const u = new URL(base + p);
  http.get({ hostname: u.hostname, port: u.port, path: u.pathname, headers: { host, 'x-everspec-token': token } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject);
});

test('requests under any other host name are refused, page included (DNS rebinding)', async () => {
  const port = new URL(base).port;
  assert.equal(await asHost(`evil.example:${port}`, '/'), 403);
  assert.equal(await asHost(`evil.example:${port}`, '/api/flows'), 403);
  assert.equal(await asHost('127.0.0.1:1', '/'), 403);
  assert.equal(await asHost(`localhost:${port}`, '/'), 200);
  assert.equal(await asHost(`127.0.0.1:${port}`, '/api/flows'), 200);
});

test('API calls with the token from the map itself work', async () => {
  const r = await api('/api/flows', { headers: { 'x-everspec-token': token } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { flows: [] });
});

test('local viewing exposes neither signup nor agent actions, even with a valid token', async () => {
  const headers = { 'x-everspec-token': token };
  const status = await (await api('/api/status', { headers })).json();
  assert.equal(status.want, 'none');
  for (const p of ['cloud/prompt', 'cloud/claude-email', 'cloud/join', 'cloud/dismiss', 'ask', 'plan/undo']) {
    const method = p === 'cloud/prompt' ? 'GET' : 'POST';
    assert.equal((await api('/api/' + p, { method, headers })).status, 404, p);
  }
});

test('files outside the map folder are never served', async () => {
  // including a neighbouring folder whose name starts with "everspec"
  fs.mkdirSync(path.join(root, 'everspec-old'));
  fs.writeFileSync(path.join(root, 'everspec-old', 'notes.txt'), 'private notes');
  for (const p of ['/../shop-api/config.js', '/%2e%2e/shop-api/config.js', '/..%2fshop-api%2fconfig.js', '/..%2feverspec-old%2fnotes.txt']) {
    const r = await fetch(base + p);
    const body = await r.text();
    assert.ok(!body.includes('DB_PASSWORD') && !body.includes('private notes'), `${p} -> ${r.status}`);
  }
});

test('a malformed address gets an error, and the server keeps running', async () => {
  assert.equal((await fetch(base + '/%E0%A4%A')).status, 400);
  assert.equal((await fetch(base + '/')).status, 200);
});
