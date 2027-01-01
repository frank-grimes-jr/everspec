// Checkout launcher. Only a deliberate action on the home page builds or opens a map.
import './console/launcher-runtime.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scriptJson, withPolicy } from '../skills/everspec/assets/page-safety.mjs';
import { maskSecrets } from '../skills/everspec/scripts/lib/health.mjs';
import { initialProduct, releaseTypes } from './console/product.mjs';
import { InputError } from './console/github.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const skill = path.join(repo, 'skills/everspec');
const demo = path.join(repo, 'examples/ai-dlc');
const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const projects = path.resolve(option('--projects-dir', path.join(repo, '.everspec-projects')));
const token = randomBytes(24).toString('hex');
const asset = file => fs.readFileSync(path.join(skill, 'assets', file)).toString('base64');
const home = withPolicy(fs.readFileSync(new URL('home.html', import.meta.url), 'utf8')
  .replace('__RELEASE_TYPES__', releaseTypes.map(t => '<option>' + t + '</option>').join(''))
  .replace('__FONT__', asset('vendor/fonts/inter-latin-wght-normal.woff2'))
  .replace('__ICON__', asset('favicon.png'))
  .replace('__CONFIG__', () => scriptJson({ token, projects })), 'local');

function directory(file) {
  try { return fs.lstatSync(file).isDirectory(); } catch { return false; }
}
function project(id) {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,48}-[a-f0-9]{16}$/.test(id) || !directory(projects)) return;
  const root = path.join(projects, id);
  const map = path.join(root, 'everspec');
  if (!directory(root) || !directory(map)) return;
  try {
    for (const file of ['spec.md', 'everspec/index.html', 'everspec/graph.json', 'everspec/architecture.json']) {
      if (!fs.lstatSync(path.join(root, file)).isFile()) return;
    }
    const arch = path.join(map, 'architecture.json');
    const { name } = JSON.parse(fs.readFileSync(arch, 'utf8')).project;
    if (typeof name === 'string') return { id, name, modified: Math.max(fs.statSync(arch).mtimeMs,
      fs.lstatSync(path.join(root,'.everspec/requirements.json'), { throwIfNoEntry:false })?.mtimeMs || 0) };
  } catch { /* A damaged or unfinished project must not block the other projects. */ }
}
function list() {
  if (!directory(projects)) return [];
  return fs.readdirSync(projects).map(project).filter(Boolean).sort((a, b) => b.modified - a.modified);
}
function run(script, root, ...flags) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(skill, 'scripts', script), root, ...flags],
      { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(Error(script + ' failed')));
  });
}

async function create({ name, spec, releaseName, releaseType, mvp }) {
  if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\x00-\x1f]/.test(name))
    throw new InputError('Enter a project name of up to 80 characters.');
  if (typeof spec !== 'string' || spec.length > 64000 || /[\0\u202a-\u202e\u2066-\u2069]/.test(spec + name))
    throw new InputError('Use plain text up to 64,000 characters without hidden direction or null characters.');
  name = name.trim();
  spec = spec.replace(/\r\n?/g, '\n');
  if (maskSecrets(spec) !== spec || maskSecrets(name) !== name)
    throw new InputError('Remove possible credentials from the name or specification before saving.');
  // Match the offline Build console. Keep the entire input in spec.md even for long criteria.
  const lines = spec.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  const bullets = lines.filter(s => /^(?:[-*+] |\d+[.)] |[A-Z]+-\d+\b)/.test(s));
  const criteria = bullets.length || releaseName !== undefined || releaseType !== undefined || mvp !== undefined ? bullets : lines;
  if (!lines.length) throw new InputError('Describe the outcome below the heading.');
  if (criteria.length > 500) throw new InputError('Use up to 500 requirements. Use bullets to separate them from background text.');
  const title = s => {
    const text = s.replace(/\s+/g, ' ');
    return text.length > 500 ? text.slice(0, 499).trimEnd() + '…' : text;
  };
  const requirements = criteria.map((s, i) => ({
    id: 'AC-' + (i + 1), title: title(s.replace(/^(?:[-*+] |\d+[.)] )\s*/, '')), targets: ['n:feature', 'n:tests'],
  }));
  const vision = lines.filter(line => !bullets.includes(line)).join(' ').slice(0,500);
  const legacy = mvp !== undefined && releaseName === undefined;
  const product = initialProduct(vision, legacy ? mvp : releaseName, legacy ? 'MVP' : releaseType);
  const manifest = JSON.stringify({ version: 1, requirements, product });
  if (Buffer.byteLength(manifest) > 256 * 1024)
    throw new InputError('Shorten the requirement list so it fits in Coverage.');
  const summary = title(lines[0]);
  const files = [
    { path: 'everspec-starter/feature.mjs', name, description: summary },
    { path: 'everspec-starter/acceptance.test.mjs', name: 'Acceptance tests',
      description: 'Check each requirement in spec.md.', uses: ['everspec-starter/feature.mjs'] },
  ];
  const arch = { project: { name, summary }, nodes: [
    { id: 'feature', label: name, kind: 'feature', summary, paths: [files[0].path] },
    { id: 'tests', label: 'Acceptance tests', kind: 'test', summary: criteria.length + ' planned ' +
      (criteria.length === 1 ? 'check' : 'checks') + '. Open Coverage to review the requirements.', paths: [files[1].path] },
  ] };
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-|-$/g, '') || 'project';
  const id = slug + '-' + randomBytes(8).toString('hex');
  fs.mkdirSync(projects, { recursive: true, mode: 0o700 });
  if (!directory(projects)) throw Error('Invalid projects directory');
  const root = path.join(projects, id);
  fs.mkdirSync(root, { mode: 0o700 });
  fs.mkdirSync(path.join(root, 'everspec'));
  fs.mkdirSync(path.join(root, '.everspec'));
  fs.writeFileSync(path.join(root, 'spec.md'), spec);
  fs.writeFileSync(path.join(root, '.everspec/requirements.json'), manifest);
  fs.writeFileSync(path.join(root, 'everspec/architecture.json'), JSON.stringify(arch, null, 2));
  fs.writeFileSync(path.join(root, 'everspec/plan.json'), JSON.stringify({ source: 'spec.md', files }, null, 2));
  await run('plan.mjs', root);
  await run('build.mjs', root, '--agent', 'none');
  return id;
}

// One independent viewer per open project. Always launch code from this checkout.
const running = new Map();
async function startViewer(id) {
  const sample = id === 'demo';
  const root = sample ? demo : path.join(projects, id);
  if (sample) await run('build.mjs', demo, '--workflow', '--arch', path.join(demo, 'architecture.json'), '--agent', 'none');
  let current;
  function launch(url,session) {
    return new Promise((resolve, reject) => {
      const consoleEntry = path.join(repo, 'tools/console/viewer.mjs');
      const viewer = fs.existsSync(consoleEntry) ? consoleEntry : path.join(skill, 'assets/serve.mjs');
      if (url && viewer!==consoleEntry) return reject(Error('Viewer missing'));
      const child = spawn(process.execPath, [viewer, '--engine', 'none', '--no-open',
        '--managed-viewer', '--port', url ? new URL(url).port : '0',
        ...(url ? ['--replace-viewer'] : []), '--idle-exit', '15', '--home-port', String(port), ...(sample ? ['--demo'] : [])],
        { cwd: path.join(root, 'everspec'), windowsHide: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
      const timeout = setTimeout(()=>child.kill(),15000);
      if (url) child.once('spawn',()=>child.send(session,()=>{}));
      child.once('error', reject);
      child.once('exit', () => {
        clearTimeout(timeout);
        if (child===current) running.delete(id);
        reject(Error('Viewer stopped before opening'));
      });
      child.once('message', address => {
        if (typeof address!=='string' || (url && address!==url)) return child.kill();
        clearTimeout(timeout);
        current = child;
        // Only the serving child can request its own replacement. The path and
        // port are fixed by the launcher and never come from a browser request.
        child.on('message', async message => {
          if (message?.type!=='replace-viewer' || child!==current) return;
          try {
            await launch(address,message.token);
            if (child.connected) child.send('replaced',()=>{});
          } catch {
            if (child.connected) child.send('retry',()=>{});
          }
        });
        resolve(address);
      });
    });
  }
  return launch();
}
async function handle(body) {
  if (body?.action === 'list') return { projects: list() };
  let id;
  if (body?.action === 'create') id = await create(body);
  else if (body?.action === 'demo') id = 'demo';
  else if (body?.action === 'open' && project(body.id)) id = body.id;
  else throw new InputError('Project unavailable. Refresh the project list and try again.');
  if (!running.has(id)) running.set(id, startViewer(id).catch(error => { running.delete(id); throw error; }));
  return { url: await running.get(id), id };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return res.writeHead(403).end();
  if (req.method === 'GET' && ['/', '/index.html'].includes(req.url)) {
    return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(home);
  }
  if (req.method !== 'POST' || req.url !== '/api/projects') return res.writeHead(404).end();
  if (req.headers['x-everspec-token'] !== token || req.headers['content-type'] !== 'application/json' ||
      (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)) return res.writeHead(403).end();
  res.setHeader('Content-Type', 'application/json');
  try {
    let input = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      input += chunk;
      if (input.length > 400000) throw new InputError('Specification too large.');
    }
    let body;
    try { body = JSON.parse(input); } catch { throw new InputError('Invalid request.'); }
    res.end(JSON.stringify(await handle(body)));
  } catch (error) {
    const invalid = error instanceof InputError;
    if (!invalid) console.error(error.message);
    res.writeHead(invalid ? 400 : 500).end(JSON.stringify({ error: invalid ? error.message :
      'Could not open the project. Check the terminal and your project folder, then retry.' }));
  }
});
const firstPort = Number(option('--port', 4378));
let port = firstPort;
server.on('error', error => {
  if (error.code !== 'EADDRINUSE' || port >= firstPort + 20) throw error;
  server.listen(++port, '127.0.0.1');
});
server.on('listening', () => {
  port = server.address().port;
  const u = 'http://127.0.0.1:' + port;
  console.log('Everspec: ' + u);
  if (args.includes('--no-open')) return;
  const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  spawn(opener[0], opener[1], { stdio: 'ignore', detached: true, windowsHide: true })
    .on('error', () => console.warn('Open Everspec using the URL above.')).unref();
});
server.listen(port, '127.0.0.1');
