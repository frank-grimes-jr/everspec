#!/usr/bin/env node
// Show the map to the user after a build or refresh. Reuses this map's server if it's running (open tabs
// have already reloaded themselves), restarts it if serve.mjs changed, otherwise starts it in the
// background and opens a browser tab. Prints the URL and how to stop it.
// usage: node open.mjs [root] [--no-open] [--port N] [--engine none|claude|codex] [--model M] [--claude PATH] [--codex PATH]
//                      [--editor NAME|LINK]   (the editor "Open in editor" opens, e.g. cursor or "zed://file/{path}:{line}")
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { parseArgs, mapDir, unattendedMode, readJsonFile, printJson } from './lib/common.mjs';
import { editorTemplate } from '../assets/page-safety.mjs';
import { AGENTS, cliLabel } from './lib/agent.mjs';
import { installation, inspectProject, findRoot, headless, discover } from './lib/discovery.mjs';

const args = parseArgs(process.argv.slice(2));
const root = findRoot(args._[0]);
const editor = args.editor === undefined ? null : editorTemplate(args.editor === true ? '' : String(args.editor));
if (editor?.error) { console.error(`✗ --editor ${editor.error}`); process.exit(1); }
unattendedMode({unattended:args.unattended || args.headless});
// unattended: nobody is there to look, so start nothing and open nothing
if (headless()) {
  if (args.json) {
    const status = await discover(root,await installation());
    await printJson({mode:'headless',opened:false,root,...status},0);
  }
  console.log('Unattended mode: not starting the map\'s server or opening a browser.');
  process.exit(0);
}
// Explicit map-only options retain the standalone server and its optional Ask engine.
const app = await installation();
if (!args.standalone && app.available && !args.port && !args.editor && !args.model && !args.codex &&
    !args.claude && (args.engine || process.env.EVERSPEC_ENGINE || 'none')==='none') {
  const project = inspectProject(root);
  if (project.state==='ready' || project.canInitialize) {
    const child = spawn(process.execPath,[app.cli,'open',root,...(args.json?['--json']:[]),
      ...(args['no-open']?['--no-open']:[])],{windowsHide:true,stdio:'inherit'});
    process.exit(await new Promise(resolve=>{
      child.once('error',()=>resolve(1));
      child.once('close',code=>resolve(code ?? 1));
    }));
  }
  if (!args.json && !project.portable) console.error(project.next);
}
const dir = mapDir(root);
const serveFile = path.join(dir, 'serve.mjs');
const stateFile = path.join(dir, '.cache', 'server.json');
const rel = path.relative(process.cwd(), dir).replace(/\\/g, '/') || '.';
const IDLE_MINUTES = 120;
const want = args.engine ?? (process.env.EVERSPEC_ENGINE || 'none');
if (!AGENTS.includes(want)) { console.error('✗ Unknown --engine or EVERSPEC_ENGINE.'); process.exit(1); }

if (!fs.existsSync(path.join(dir, 'index.html')) || !fs.existsSync(serveFile)) {
  console.error('✗ No built map here yet. Run build.mjs first.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readState = () => {
  try {
    const s = readJsonFile(stateFile);
    if (Number.isInteger(s.pid) && s.pid > 0 && Number.isInteger(s.port) && s.port > 0 && s.port <= 65535 && s.url === `http://127.0.0.1:${s.port}`) return s;
  } catch {}
  return null;
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
async function api(s, p) {
  try {
    const r = await fetch(s.url + p, { headers: { 'x-everspec-token': s.token }, redirect: 'error', signal: AbortSignal.timeout(3000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
function openBrowser(u) {
  const [cmd, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  return new Promise((resolve) => {
    const child = spawn(cmd, a, { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', () => resolve(false));
    child.once('spawn', () => { child.unref(); resolve(true); });
  });
}
const hash = crypto.createHash('sha1').update(fs.readFileSync(serveFile)).digest('hex').slice(0, 12);

let s = readState();
let status = s?.pid && alive(s.pid) ? await api(s, '/api/status') : null;
if (status && (status.pid !== s.pid || status.root !== root)) status = null;
if (status?.console) {
  console.error('A full Everspec viewer owns this session. Use the full app or the offline index.html.');
  process.exit(1);
}
let restarted = false;
const hadTabs = status?.tabs > 0;

// Never reuse an agent-enabled server for a local launch, or vice versa.
if (status && (status.hash !== hash || status.want !== want || (editor?.template && status.editor !== editor.template))) {
  try { process.kill(s.pid); } catch {}
  for (let i = 0; i < 20 && alive(s.pid); i++) await sleep(150);
  status = null;
  restarted = true;
}

if (!status) {
  const pass = ['port', 'engine', 'model', 'claude', 'codex', 'editor'].flatMap((k) => (args[k] ? ['--' + k, String(args[k])] : []));
  if (!args.port && s?.port) pass.push('--port', String(s.port)); // keep the address people have open
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  const log = fs.openSync(path.join(dir, '.cache', 'server.log'), 'w');
  const prev = s?.pid;
  spawn(process.execPath, [serveFile, '--no-open', '--idle-exit', String(IDLE_MINUTES), ...pass], {
    cwd: root, detached: true, stdio: ['ignore', log, log], windowsHide: true,
  }).unref();
  // Allow time for an explicitly requested CLI to start.
  for (let i = 0; i < 100; i++) {
    await sleep(200);
    const n = readState();
    if (n?.pid && n.pid !== prev && alive(n.pid)) { s = n; status = await api(s, '/api/status'); if (status) break; }
  }
  if (!status) {
    console.error(`✗ The map server didn't start. Its log is in ${rel}/.cache/server.log. The map still opens as a file: ${rel}/index.html`);
    process.exit(1);
  }
  // tabs from before a restart come back on their own within a few seconds
  if (restarted && hadTabs) for (let i = 0; i < 50 && !(status?.tabs > 0); i++) { await sleep(200); status = await api(s, '/api/status'); }
}

let shown;
if (status.tabs > 0) shown = `already open in ${status.tabs === 1 ? 'a browser tab' : status.tabs + ' browser tabs'}, which reloaded with the latest map`;
else if (args['no-open']) shown = 'not opened in a browser (--no-open): open the URL yourself';
else shown = await openBrowser(s.url) ? 'opened in the browser' : 'could not open a browser: open the URL yourself';

if (args.json) await printJson({url:s.url,opened:shown==='opened in the browser',reused:!!hadTabs},0);
console.log(`EVERSPEC  ${s.url}  (${shown})`);
if (want !== 'none') {
  const health = await api(s, '/api/health');
  console.log(health?.cli ? `ASK  ${cliLabel(health.engine, health.version)}` : 'ASK  Requested engine unavailable.');
}
console.log(`SERVER  runs in the background, updates open tabs when the map is rebuilt, and stops ${IDLE_MINUTES / 60} hours after the last tab closes. Stop it now: node ${rel}/serve.mjs --stop`);
