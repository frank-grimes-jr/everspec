import './launcher-runtime.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { attachConsole } from '../../skills/everspec/assets/serve.mjs';
import { InputError, github, repository } from './github.mjs';
import { planFor, validate } from './validate.mjs';
import { readProduct, saveProduct, demoProduct, workspaceFor } from './product.mjs';
import { observer } from './observer.mjs';
import { withIntelligence } from './intelligence-store.mjs';
import { fleet } from './fleet.mjs';
import { qualityDesk } from './quality.mjs';
import { viewerSources } from './live.mjs';

const demo = process.argv.includes('--demo');
const folder = path.resolve('..', '.everspec');
const file = path.join(folder, 'console.json');
const sources = viewerSources();
let replacing = false, requests = 0;
let busy = false, sample = {};
const journal = fleet(demo ? null : folder);
const intelligence = observer(demo ? null : folder,journal);
let runner;

if (demo) {
  for (const [harness,agent,title,slice,state,instruction,detail] of [
    ['Codex','Storage builder','Save a draft','DR-1','completed','Persist the latest draft on this device.','Reload restored the last saved draft.'],
    ['Claude Code','Recovery reviewer','Review recovery options','DR-4','paused','Check the recovery steps with a writer.','Waiting for a sample recovery decision.'],
    ['Copilot','Conflict tester','Replay concurrent saves','DR-3','failed','Save conflicting versions from two tabs.','The older tab overwrote the latest version.'],
    ['Codex','Storage builder','Protect newer edits','DR-3','running','Check the revision before each save.','Adding a revision guard to the save path.'],
  ]) {
    const phase = agent==='Conflict tester'?'Validate':agent==='Recovery reviewer'?'Design':'Build';
    const [item] = journal({ action:'assign', agent, harness, title, slice, phase, instruction, session:agent,
      outcome:slice === 'DR-1' ? 'Restore saved work after reloading.' : 'Keep both edits when drafts conflict.' }).activities;
    journal({ action:'report', id:item.id, seq:item.seq, state, detail });
  }
}

function fleetView(view = journal()) {
  return { ...view, runner:runner?.id };
}

// Pause at check boundaries. Cancellation also interrupts the active check.
function trackValidation(count, control) {
  const [run] = journal({ action:'assign', title:'Application validation', agent:'Validation runner',
    harness:'Everspec', instruction:'Evaluate ' + count + ' acceptance criteria against the local app.',
    outcome:'Confirm expected behavior and identify checks that need review.' },'runner').activities;
  let seq = run.seq, wake, pending = false;
  function report(state, detail) {
    seq = journal({ action:'report', id:run.id, seq, state, detail },'runner').activities[0].seq;
  }
  control.signal.addEventListener('abort', () => wake?.(), { once:true });
  return {
    id:run.id,
    command(body) {
      if (body.id !== run.id || body.seq !== seq || control.signal.aborted) throw new InputError('Refresh the active run.');
      if (body.request === 'cancel') {
        report(wake ? 'paused' : 'running','Stopping validation.');
        control.abort();
      } else if (body.request === 'pause' && !pending) {
        report('running','Pause requested after the current check.');
        pending = true;
      } else if (body.request === 'resume' && pending) {
        report('running','Validation resumed.');
        pending = false;
        wake?.();
        wake = undefined;
      } else throw new InputError('Refresh the active run.');
    },
    beforeCheck() {
      if (!pending) return;
      report('paused','Validation paused before the next check.');
      return new Promise(resolve => { wake = resolve; });
    },
    finish(results) {
      if (control.signal.aborted) return report('cancelled','Validation stopped before all checks finished.');
      if (!results) return report('failed','The local runner could not finish validation.');
      const total = state => [...results.values()].filter(s => s === state).length;
      report(total('failed') ? 'failed' : total('review') ? 'review' : 'completed',
        total('passed') + ' passed, ' + total('failed') + ' failed, ' + total('review') + ' need review.');
    },
  };
}

function settings() {
  if (demo) return sample;
  if (!fs.lstatSync(folder).isDirectory()) throw Error();
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return {};
  if (!stat.isFile() || stat.size > 1024 * 1024) throw Error();
  const { repo, plan, lastRun, workspace } = JSON.parse(fs.readFileSync(file, 'utf8'));
  let preferences;
  try { if (workspace) preferences = workspaceFor(workspace); } catch { /* Ignore obsolete UI settings. */ }
  return { repo: repo && repository(repo), plan, lastRun, workspace:preferences };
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
  if (replacing) return send(409,{error:'Refreshing this viewer. Try again shortly.'});
  requests++;
  try {
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1024 * 1024) return send(413, { error: 'Test plan too large.' });
    }
    let body;
    try { body = JSON.parse(raw); } catch { return send(400, {}); }
    if (body?.action==='updates' || body?.action==='refreshViewer') {
      const apply = body.action==='refreshViewer';
      if (apply && (busy || requests>1)) return send(409,{error:busy ?
        'Wait for validation to finish before refreshing.' : 'Another request is finishing. Try again in a moment.'});
      let next;
      try { next = sources.check(apply,viewer.refresh); }
      catch { return send(503,{error:'The update could not be loaded. The current viewer is still available. Retry after the files are ready.'}); }
      if (!apply) return send(200,{version:next.version,restart:next.restart,busy,
        css:!next.restart && body.style!==next.version.style ? next.css : undefined});
      if (next.restart) {
        if (body.service!==next.version.service) return send(409,{error:'The viewer changed again. Review the update and retry.'});
        // A client must open a fresh socket on the next request. A pooled
        // connection to the retiring process cannot follow the port handoff.
        res.setHeader('Connection','close');
        replacing = true;
        if (!await viewer.restart()) {
          replacing = false;
          return send(503,{error:'Could not restart this project viewer. The previous version is still running.'});
        }
        // The replacement owns the same URL. Flush this request before dropping
        // the old event streams, which reconnect with the existing session.
        res.once('close',()=>setImmediate(()=>process.exit(0)));
        setTimeout(()=>process.exit(0),1500).unref();
      }
      return send(200,{refreshed:true});
    }
    const root = path.dirname(folder);
    if (['quality','previewQuality','queueQuality','readQuality'].includes(body?.action)) {
      if (busy) throw new InputError('Wait for validation to finish, then refresh Quality.');
      return send(200,qualityDesk(body,demo?demoProduct(graph):readProduct(root,graph),journal,settings().lastRun));
    }
    if (['previewReview','queueReview','readReview','observe','observeSettings','observeDecision','observeDraft','observeExport'].includes(body?.action)) {
      return send(200,intelligence(body,() => {
        const { repo,lastRun } = settings();
        return { snapshot:demo ? demoProduct(graph) : readProduct(root,graph),repo,lastRun,
          registry:graph.requirements?.skillUpdates };
      }));
    }
    if (body?.action === 'fleet') {
      const view = fleetView(body.runner === runner?.id ? journal(body) : journal());
      if (view.unchanged || (body.head === view.head && body.runner === view.runner)) return send(200,{unchanged:true});
      if (body.summary) return send(200,{head:view.head, runner:view.runner, activities:view.activities.map(
        ({id,seq,state,agent,harness,slice,release,source,at,phase,request,review,quality,evaluation,detail})=>({
          id,seq,state,agent,harness,slice,release,source,at,phase,request,review:!!review,quality:!!quality,
          evaluation:!!evaluation,detail:evaluation ? detail : undefined
        }))});
      return send(200,view);
    }
    if (body?.action === 'runner') {
      if (!runner) throw new InputError('This viewer has no active validation.');
      runner.command(body);
      return send(200, fleetView());
    }
    if (['assign','revise','report','rollback','seal','request'].includes(body?.action)) {
      if (body.action === 'assign' && (body.slice || body.release)) {
        const { product, revision } = demo ? demoProduct(graph) : readProduct(root,graph);
        const scope = product.slices.find(s => s.id === body.slice);
        if (revision!==body.revision || (body.slice ? !scope : !product.releases.some(r=>r.id===body.release)))
          throw new InputError('The feature or release changed. Reload before assigning work.');
        if (scope) body.outcome = product.features.find(f => f.id === scope.feature).outcome;
      }
      return send(200, fleetView(journal(body)));
    }
    const config = settings();
    const snapshot = ['product','saveProduct','validate','settings'].includes(body?.action)
      ? (demo ? demoProduct(graph) : readProduct(root,graph)) : null;
    const requirements = snapshot?.items || [];
    switch (body?.action) {
      case 'product':
        return send(200, { ...snapshot, lastRun:config.lastRun, workspace:config.workspace });
      case 'workspace':
        save({workspace:workspaceFor(body.workspace)});
        return send(200, {});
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
        // Import the previous summary before changing the plan, even when Intelligence has never opened.
        const archive = !demo && withIntelligence(folder,Date.now(),({state:{config}})=>config.enabled && config.checks);
        const control = new AbortController();
        res.on('close', () => control.abort());
        runner = trackValidation(requirements.length,control);
        busy = true;
        let app, finished;
        try {
          if (plan) save({ plan, lastRun:undefined });
          if (demo) app = await (await import('./demo.mjs')).openDemo(requirements);
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
          const results = new Map();
          const emit = event => {
            results.set(event.id,event.state);
            res.write(JSON.stringify(event) + '\n');
          };
          await validate(plan || app.plan, requirements, emit, control.signal, undefined, runner.beforeCheck);
          if (!control.signal.aborted) {
            const items = requirements.map(({ id, digest }) => ({ id, digest, state:results.get(id) }));
            const lastRun = {at:Date.now(),items};
            if (archive) withIntelligence(folder,lastRun.at,store=>{
              store.record(runner.id,lastRun,snapshot);
              save({lastRun});
            });
            else save({lastRun});
          }
          finished = results;
        } finally {
          const current = runner;
          runner = undefined;
          busy = false;
          app?.close();
          current.finish(finished);
        }
        res.end(control.signal.aborted ? '' : '{"complete":true}\n');
        return;
      }
      default: return send(400, { error: 'Unknown action.' });
    }
  } catch (error) {
    if (res.headersSent) return res.end();
    if (error instanceof InputError) return send(400, { error: error.message });
    send(500, { error: 'Could not open project settings or start the runner. Check .everspec/console.json and retry.' });
  } finally { requests--; }
}

const viewer = attachConsole({get script() { return sources.script; }, handle});
