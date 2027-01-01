// Read-only, including in CI. Resolve software relative to the installation, never to a project.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readJsonFile, isUnattended } from './common.mjs';
import { capabilities } from './version.mjs';

const stat = file => fs.lstatSync(file, {throwIfNoEntry:false});
export const headless = () => isUnattended() || /^(1|yes|on|true)$/i.test(process.env.CI || '');
export const installedHere = fileURLToPath(new URL('../../../../', import.meta.url));

export async function installation(base = process.env.EVERSPEC_HOME || installedHere) {
  if (!path.isAbsolute(base)) throw Error('Use an absolute trusted Everspec installation path for EVERSPEC_HOME.');
  const home = path.resolve(base);
  const cli = path.join(home,'tools/everspec.mjs');
  const core = path.join(home,'tools/console/capabilities.json');
  const bundled = [cli,core,'tools/start.mjs','tools/home.html','tools/console/viewer.mjs','tools/console/service.mjs',
    'skills/everspec/scripts/build.mjs'].every(file => stat(path.resolve(home,file))?.isFile());
  const node = process.versions.node;
  let available = bundled && Number(node.split('.')[0]) >= 24;
  let reason = !bundled ? 'Full app missing. Set EVERSPEC_HOME to a trusted Everspec checkout.' :
    !available ? 'The full app requires Node.js 24+. Standalone mapping supports Node.js 18+.' : null;
  let version = null;
  try { version = readJsonFile(path.join(home,'.codex-plugin/plugin.json')).version; } catch {}
  let support = {};
  if (available) {
    try { support = capabilities(new URL('./',pathToFileURL(core))); }
    catch {
      available = false;
      reason = 'The full app installation is incomplete. Check the checkout or update the plugin.';
    }
  }
  return {home, cli:bundled ? cli : null, version, node, available, reason,
    features:['standalone-map'], commands:['status','capabilities','open'], ...support};
}

// An explicit root always wins. From a subdirectory, stop at the closest project or worktree.
export function findRoot(input) {
  let dir = fs.realpathSync(input || '.');
  if (!stat(dir)?.isDirectory()) throw Error('Choose a project folder.');
  if (input) return dir;
  const start = dir;
  while (true) {
    if (['.git','.everspec','everspec/graph.json','everspec/architecture.json','everspec/plan.json']
        .some(f => stat(path.join(dir,f)))) return dir;
    if (path.dirname(dir) === dir) return start;
    dir = path.dirname(dir);
  }
}

export function inspectProject(root) {
  function inspect(name, directory = false) {
    const entry = stat(path.join(root,name));
    if (!entry) return false;
    if (directory ? !entry.isDirectory() : !entry.isFile() || entry.nlink > 1)
      throw Error('Expected a regular local ' + (directory ? 'directory' : 'file') + ' at ' + name + '.');
    return true;
  }
  const folder = inspect('everspec',true);
  const metadata = inspect('.everspec',true);
  const manifest = metadata && inspect('.everspec/requirements.json');
  const architecture = folder && inspect('everspec/architecture.json');
  const plan = folder && inspect('everspec/plan.json');
  const graph = folder && inspect('everspec/graph.json');
  const portable = graph && inspect('everspec/index.html') && inspect('everspec/serve.mjs');
  const git = !!stat(path.join(root,'.git'));
  const cache = folder && inspect('everspec/.cache',true);
  if (cache) for (const file of ['server.json','console-server.json']) inspect('everspec/.cache/'+file);
  if (folder) for (const file of ['custom-flows.json','health-dismissed.json','improvements.json']) inspect('everspec/'+file);
  const state = graph ? (manifest ? 'ready' : 'mapped') : plan ? 'blueprint-started' : architecture ? 'unbuilt' :
    cache && inspect('everspec/.cache/scan.json') ? 'scanned' :
    folder && fs.readdirSync(path.join(root,'everspec')).length ? 'conflict' : manifest ? 'product' : 'unmapped';
  const canInitialize = !['conflict','blueprint-started','unbuilt','ready','scanned'].includes(state) && (git || manifest || graph);
  const next = state==='ready' ? 'open' : canInitialize ? 'init' : state==='conflict' ?
    'The everspec folder contains other files. Leave them in place.' : (architecture || plan || state==='scanned') ?
    'Finish the existing map with the mapping tools before opening it.' : 'Select a repository root or build a map first.';
  return {root, git, state, graph, portable, architecture, plan, manifest, canInitialize, next};
}

// Cache records are hints only. Probe a single loopback origin, never follow a redirect
// and never include credentials in a discovery response.
export async function runningViewer(root, full) {
  for (const name of (full ? ['console-server','server'] : ['server'])) {
    try {
      const file = path.join(root,'everspec/.cache',name+'.json');
      const info = stat(file);
      if (!info?.isFile() || info.size > 4096) continue;
      const s = readJsonFile(file);
      if (!Number.isInteger(s.pid) || s.pid < 1 || !Number.isInteger(s.port) || s.port<1 || s.port>65535 ||
          s.url !== `http://127.0.0.1:${s.port}` || !/^[a-f0-9]{32}$/.test(s.token)) continue;
      const response = await fetch(s.url + '/api/status', {redirect:'error',signal:AbortSignal.timeout(1200),
        headers:{'x-everspec-token':s.token}});
      if (!response.ok) continue;
      const live = await response.json();
      if (live.pid !== s.pid || !path.isAbsolute(live.root) || path.relative(root,live.root)!=='' || !!live.console !== full ||
          (full && !/^[a-f0-9]{20}$/.test(live.console.build)) ||
          live.hash !== s.hash || !Number.isSafeInteger(live.tabs)) continue;
      return {url:s.url, mode:full?'full':'standalone', tabs:live.tabs,
        ...(full ? {build:live.console.build, busy:!!live.console.busy} : {})};
    } catch { /* Stale discovery data is never a reason to kill a process. */ }
  }
  return null;
}

export async function discover(root, app) {
  const project = inspectProject(root);
  const viewer = project.graph ? await runningViewer(root,true) || await runningViewer(root,false) : null;
  if (viewer?.mode==='full' && app.build) viewer.updateAvailable = viewer.build !== app.build;
  return {project, app, viewer, headless:headless()};
}
