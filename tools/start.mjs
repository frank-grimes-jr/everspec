// Checkout launcher. Only a deliberate action on the home page builds or opens a map.
import './console/launcher-runtime.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scriptJson, withPolicy } from '../skills/everspec/assets/page-safety.mjs';
import { projectLibrary } from './console/projects.mjs';
import { protectRuntime } from './console/privacy.mjs';
import { releaseTypes } from './console/product.mjs';
import { InputError } from './console/github.mjs';
import { run, initialize, projectGraph } from './console/repository.mjs';
import { findRoot, inspectProject, runningViewer } from '../skills/everspec/scripts/lib/discovery.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const skill = path.join(repo, 'skills/everspec');
const demo = path.join(repo, 'examples/ai-dlc');
const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const projects = path.resolve(option('--projects-dir', path.join(repo, '.everspec-projects')));
const setup = option('--setup',undefined);
const token = randomBytes(24).toString('hex');
const asset = file => fs.readFileSync(path.join(skill, 'assets', file)).toString('base64');
const home = withPolicy(fs.readFileSync(new URL('home.html', import.meta.url), 'utf8')
  .replace('__RELEASE_TYPES__', releaseTypes.map(t => '<option>' + t + '</option>').join(''))
  .replace('__FONT__', asset('vendor/fonts/inter-latin-wght-normal.woff2'))
  .replace('__ICON__', asset('favicon.png'))
  .replace('__CONFIG__', () => scriptJson({ token, projects, setup })), 'local');

const {project,list,create}=projectLibrary(projects);

// One independent viewer per open project. Always launch code from this checkout.
const running = new Map();
async function startViewer(id, repository) {
  const sample = id === 'demo';
  const root = repository || (sample ? demo : path.join(projects, id));
  if (repository) {
    const existing = await runningViewer(root,true);
    if (existing) {
      running.delete(id);
      return existing.url;
    }
    projectGraph(root);
  }
  if (sample) await run('build.mjs', demo, '--workflow', '--arch', path.join(demo, 'architecture.json'), '--agent', 'none');
  let current;
  function launch(url,session) {
    return new Promise((resolve, reject) => {
      const viewer = path.join(repo, 'tools/console/viewer.mjs');
      const child = spawn(process.execPath, [viewer, '--engine', 'none', '--no-open',
        ...(repository ? ['--repository'] : []),
        '--managed-viewer', '--port', url ? new URL(url).port : '0',
        ...(url ? ['--replace-viewer'] : []), '--idle-exit', '15', '--home-port', String(port), ...(sample ? ['--demo'] : [])],
        { cwd: path.join(root, 'everspec'), windowsHide: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
      const timeout = setTimeout(()=>child.kill(),15000);
      if (url) child.once('spawn',()=>child.send(session,()=>{}));
      child.once('error', reject);
      child.once('exit', () => {
        clearTimeout(timeout);
        if (child===current) {
          running.delete(id);
          if (args.includes('--background') && !running.size) server.close();
        }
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
  let id, repository;
  if (body?.action === 'repository' || body?.action === 'inspect') {
    if (typeof body.root!=='string' || !path.isAbsolute(body.root))
      throw new InputError('Enter the full local path to the repository.');
    try {
      repository = findRoot(body.root);
      const info = inspectProject(repository);
      if (body.action === 'inspect') return info;
      if (body.initialize === true) await initialize(repository);
      else if (info.state!=='ready') throw new InputError(info.canInitialize ?
        'Set up this repository first with everspec init.' : info.next);
      protectRuntime(repository);
    } catch (error) {
      if (error instanceof InputError) throw error;
      throw new InputError('Check the folder path, access and local Everspec files. Linked files are unsupported.');
    }
    id = repository;
  }
  else if (body?.action === 'create') id = await create(body);
  else if (body?.action === 'demo') id = 'demo';
  else if (body?.action === 'open' && project(body.id)) id = body.id;
  else throw new InputError('Project unavailable. Refresh the project list and try again.');
  if (!running.has(id)) running.set(id, startViewer(id,repository).catch(error => { running.delete(id); throw error; }));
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
  if (error.code==='EACCES' && port && !args.includes('--port')) {
    port=0;
    server.listen(port,'127.0.0.1');
    return;
  }
  if (error.code !== 'EADDRINUSE' || port >= firstPort + 20) throw error;
  server.listen(++port, '127.0.0.1');
});
server.on('listening', async () => {
  port = server.address().port;
  let u = 'http://127.0.0.1:' + port;
  if (setup && process.send) {
    process.send({url:u});
    setTimeout(()=>{ if (!running.size) server.close(); },15*60*1000).unref();
  }
  if (args.includes('--repository')) {
    try {
      const result = await handle({action:'repository',root:path.resolve(option('--repository'))});
      u = result.url;
      if (process.send) process.send({url:u});
      if (!running.size) server.close();
    } catch (error) {
      console.error(error.message);
      if (process.send) process.send({error:error.message});
      process.exitCode = 1;
      server.close();
      return;
    }
  }
  console.log('Everspec: ' + u);
  if (args.includes('--no-open')) return;
  const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  spawn(opener[0], opener[1], { stdio: 'ignore', detached: true, windowsHide: true })
    .on('error', () => console.warn('Open Everspec using the URL above.')).unref();
});
server.listen(port, '127.0.0.1');
