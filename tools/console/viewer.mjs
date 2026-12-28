import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { attachConsole } from '../../skills/everspec/assets/serve.mjs';
import { InputError, github, repository } from './github.mjs';
import { planFor, validate } from './validate.mjs';
import { readProduct, saveProduct, demoProduct } from './product.mjs';

const demo = process.argv.includes('--demo');
const folder = path.resolve('..', '.everspec');
const file = path.join(folder, 'console.json');
const read = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8');
let busy = false, sample = {};

function settings() {
  if (demo) return sample;
  if (!fs.lstatSync(folder).isDirectory()) throw Error();
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return {};
  if (!stat.isFile() || stat.size > 1024 * 1024) throw Error();
  const { repo, plan, lastRun } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { repo: repo && repository(repo), plan, lastRun };
}

function save(change) {
  const next = { ...settings(), ...change };
  if (demo) { sample = next; return; }
  const data = JSON.stringify(next);
  if (Buffer.byteLength(data) > 1024 * 1024) throw new InputError('Shorten the plan to fit 1 MiB.');
  const tmp = file + '.' + randomUUID();
  fs.writeFileSync(tmp, data, { mode: 0o600, flag: 'wx' });
  try { fs.renameSync(tmp, file); } finally { fs.rmSync(tmp, { force: true }); }
}

async function handle(req, res, graph) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const send = (status, data) => res.writeHead(status).end(JSON.stringify(data));
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return send(405, {});
  try {
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1024 * 1024) return send(413, { error: 'Test plan too large.' });
    }
    let body;
    try { body = JSON.parse(raw); } catch { return send(400, {}); }
    const config = settings();
    const root = path.dirname(folder);
    const snapshot = ['product','saveProduct','validate','settings'].includes(body?.action)
      ? (demo ? demoProduct(graph) : readProduct(root,graph)) : null;
    const requirements = snapshot?.items || [];
    switch (body?.action) {
      case 'product':
        return send(200, { ...snapshot, lastRun:config.lastRun });
      case 'saveProduct':
        if (demo || busy) throw new InputError('Editing is unavailable in the demo or during validation.');
        return send(200, saveProduct(root, graph, body));
      case 'settings': {
        let plan;
        if (config.plan) {
          try { plan = planFor(config.plan, requirements); }
          catch { return send(200, { repo: config.repo, stale: true }); }
        }
        return send(200, { repo: config.repo, plan });
      }
      case 'link': {
        const repo = repository(body.repo);
        const history = await github(repo);
        if (settings().repo !== config.repo) throw new InputError('Repository changed. Refresh and retry.');
        save({ repo });
        return send(200, { repo, ...history });
      }
      case 'unlink':
      case 'history':
      case 'diff': {
        if (!config.repo || config.repo !== body.repo) throw new InputError('Repository changed. Refresh and retry.');
        if (body.action === 'unlink') { save({ repo: undefined }); return send(200, {}); }
        return send(200, await github(config.repo, body.action === 'diff' ? (body.sha ?? '') : undefined));
      }
      case 'validate': {
        if (busy) return send(409, { error: 'A validation is already running in this project.' });
        if (!requirements.length) throw new InputError('Add a feature with acceptance criteria first.');
        if (body.revision && body.revision !== snapshot.revision) throw new InputError('The product map changed. Refresh and review the checks.');
        const plan = demo ? null : planFor(body.plan, requirements);
        if (plan) save({ plan, lastRun:undefined });
        busy = true;
        const control = new AbortController();
        res.on('close', () => control.abort());
        let app;
        try {
          if (demo) app = await (await import('./demo.mjs')).openDemo(requirements);
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
          const results = new Map();
          const emit = event => {
            results.set(event.id,event.state);
            res.write(JSON.stringify(event) + '\n');
          };
          await validate(plan || app.plan, requirements, emit, control.signal);
          if (!demo && !control.signal.aborted) {
            const items = requirements.map(({ id, digest }) => ({ id, digest, state:results.get(id) }));
            save({ lastRun:{ at:Date.now(), items } });
          }
          res.end('{"complete":true}\n');
        } finally { app?.close(); busy = false; }
        return;
      }
      default: return send(400, { error: 'Unknown action.' });
    }
  } catch (error) {
    if (res.headersSent) return res.end();
    if (error instanceof InputError) return send(400, { error: error.message });
    send(500, { error: 'Could not open project settings or start the runner. Check .everspec/console.json and retry.' });
  }
}

attachConsole({ script: '(() => { const css = ' + JSON.stringify(read('console.css') + '\n' + read('product.css')) +
  ';\n' + read('console.js') + '\n' + read('product.js') + '\n})();', handle });
