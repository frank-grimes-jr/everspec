// Shared project operations for the local viewer and noninteractive clients.
import fs from 'node:fs';
import path from 'node:path';
import { acquire, leaseActive, validationChannel } from './coordination.mjs';
import { projectReport, reportActions } from './reports.mjs';
import { editProduct, editActions, protectLinks } from './mutations.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { InputError, github, repository } from './github.mjs';
import { planFor, validate } from './validate.mjs';
import { readProduct, saveProduct, demoProduct, workspaceFor, mergeWorkspace } from './product.mjs';
import { observer } from './observer.mjs';
import { withIntelligence } from './intelligence-store.mjs';
import { fleet } from './fleet.mjs';
import { qualityDesk } from './quality.mjs';
import { projectReader } from '../../skills/everspec/scripts/lib/documentation.mjs';
import { protectRuntime } from './privacy.mjs';

export function projectService(root, demo = false) {
  if (!demo) protectRuntime(root);
  const folder = path.join(root, '.everspec');
  const file = path.join(folder, 'console.json');
  let busy = false, sample = {};
  const journal = fleet(demo ? null : folder);
  const intelligence = observer(demo ? null : folder,journal);
  let runner;
  const channel=demo ? null : validationChannel(folder,journal);
  const live=()=>demo ? runner?.status() : channel.current();
  const activeId=()=>{ const run=live(); return run?.active ? run.id : undefined; };
  const snapshotFor=graph=>demo ? demoProduct(graph) : readProduct(root,graph);
  let qualityView;
  function qualityByRelease(snapshot,lastRun) {
    // Only the passive tracker may reuse the normal short journal poll cache.
    // Explicit quality reports and recommendations always verify history.
    try {
      const view=journal({action:'fleet',head:qualityView?.head});
      if (!view.unchanged) qualityView={head:view.head,activities:view.activities.filter(a=>a.quality)};
    } catch {
      qualityView=undefined;
      return Object.fromEntries(snapshot.product.releases.map(r=>[r.id,'Unavailable']));
    }
    return Object.fromEntries(snapshot.product.releases.map(r=>[r.id,
      qualityDesk({action:'quality',release:r.id},snapshot,()=>qualityView,lastRun).status]));
  }
  function stamp() {
    if (demo) return;
    const reader=projectReader(root,'.everspec/requirements.json');
    const files=new Set(['.everspec/requirements.json','.everspec/agent-validation.json']);
    for (const r of reader.manifest().requirements) {
      for (const file of r.implementation?.files || []) files.add(file);
      for (const check of r.checks || []) if (check.evidence) files.add(check.evidence);
    }
    const {plan,repo,lastRun}=settings();
    return createHash('sha256').update(JSON.stringify([plan,repo,lastRun?.at])).update(JSON.stringify([...files].map(name=>{
      try { return reader.fileVersion(name); } catch { return null; }
    }))).digest('hex');
  }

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
    return { ...view, runner:activeId() };
  }

  // Pause at check boundaries. Cancellation also interrupts the active check.
  function trackValidation(requirements, control) {
    const count=requirements.length;
    const [run] = journal({ action:'assign', title:'Application validation', agent:'Validation runner',
      harness:'Everspec', instruction:'Evaluate ' + count + ' acceptance criteria against the local app.',
      outcome:'Confirm expected behavior and identify checks that need review.' },'runner').activities;
    let seq = run.seq, wake, pending = false;
    let state=run.state, monitor, accepted;
    function report(next, detail) {
      state=next;
      seq = journal({ action:'report', id:run.id, seq, state, detail },'runner').activities[0].seq;
      monitor?.publish();
    }
    control.signal.addEventListener('abort', () => wake?.(), { once:true });
    const owner={
      id:run.id,
      status:()=>({id:run.id,seq,state,pending,accepted,active:true}),
      event:e=>monitor?.event(e),
      command(body) {
        if (body.id !== run.id || body.seq !== seq || control.signal.aborted) throw new InputError('Refresh the active run.');
        if (!['cancel',pending?'resume':'pause'].includes(body.request)) throw new InputError('Refresh the active run.');
        accepted=seq;
        if (body.request === 'cancel') {
          report(wake ? 'paused' : 'running','Stopping validation.');
          control.abort();
        } else if (body.request === 'pause' && !pending) {
          pending = true;
          report('running','Pause requested after the current check.');
        } else if (body.request === 'resume' && pending) {
          pending = false;
          report('running','Validation resumed.');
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
        try { finishRun(results); } finally { monitor?.close(); }
      }
    };
    function finishRun(results) {
      if (control.signal.aborted) return report('cancelled','Validation stopped before all checks finished.');
      if (!results) return report('failed','The local runner could not finish validation.');
      const total = state => [...results.values()].filter(s => s === state).length;
      report(total('failed') ? 'failed' : total('review') ? 'review' : 'completed',
        total('passed') + ' passed, ' + total('failed') + ' failed, ' + total('review') + ' need review.');
    }
    try { monitor=channel?.monitor(owner,requirements.map(r=>r.id)); }
    catch (error) { owner.finish(); throw error; }
    return owner;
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

  function save(change,expected) {
    const release=!demo && acquire(folder,'settings');
    try {
      if (expected && settings().repo!==expected.repo) throw new InputError('Repository changed. Refresh and retry.');
      const update=typeof change==='function' ? change(settings()) : change;
      saveLocked(update);
      return update;
    } finally { if (release) release(); }
  }
  function saveLocked(change) {
    const next = { ...settings(), ...change };
    if (demo) { sample = next; return; }
    const data = JSON.stringify(next);
    if (Buffer.byteLength(data) > 1024 * 1024) throw new InputError('Shorten the plan to fit 1 MiB.');
    const tmp = file + '.' + randomUUID();
    fs.writeFileSync(tmp, data, { mode: 0o600, flag: 'wx' });
    try { fs.renameSync(tmp, file); } finally { fs.rmSync(tmp, { force: true }); }
  }

  async function dispatch(body, graph, {control = new AbortController(), onEvent = () => {}} = {}) {
    if (body?.action==='watch') return live();
    if (body?.action==='changes') {
      const current=stamp();
      if (current===body.stamp && !(body.runner && !activeId())) return {unchanged:true};
      return {stamp:current};
    }
    if (reportActions.includes(body?.action)) {
      const insights=body.action==='recommend' && body.phase==='Validate' && (body.feature || body.slice)
        ? await dispatch({action:'observe'},graph) : undefined;
      return projectReport(body,graph,snapshotFor(graph),settings(),journal,live(),insights);
    }
    if (['quality','previewQuality','queueQuality','readQuality'].includes(body?.action)) {
      if (busy || activeId()) throw new InputError('Wait for validation to finish, then refresh Quality.');
      return qualityDesk(body,demo?demoProduct(graph):readProduct(root,graph),journal,settings().lastRun);
    }
    if (['previewReview','queueReview','readReview','observe','observeSettings','observeDecision','observeDraft','observeExport'].includes(body?.action)) {
      return intelligence(body,() => {
        const { repo,lastRun } = settings();
        return { snapshot:demo ? demoProduct(graph) : readProduct(root,graph),repo,lastRun,
          registry:graph.requirements?.skillUpdates };
      });
    }
    if (body?.action === 'fleet') {
      const view = fleetView(body.runner === activeId() ? journal(body) : journal());
      if (view.unchanged || (body.head === view.head && body.runner === view.runner)) return {unchanged:true};
      if (body.summary) return {head:view.head, runner:view.runner, activities:view.activities.map(
        ({id,seq,state,agent,harness,slice,release,source,at,phase,request,review,quality,evaluation,detail})=>({
          id,seq,state,agent,harness,slice,release,source,at,phase,request,review:!!review,quality:!!quality,
          evaluation:!!evaluation,detail:evaluation ? detail : undefined
        }))};
      return view;
    }
    if (body?.action === 'runner') {
      if (runner) runner.command(body);
      else if (channel) await channel.command(body);
      else throw new InputError('This viewer has no active validation.');
      return fleetView();
    }
    if (['assign','revise','report','rollback','seal','request'].includes(body?.action)) {
      if (body.action === 'assign' && (body.slice || body.release)) {
        const { product, revision } = demo ? demoProduct(graph) : readProduct(root,graph);
        const scope = product.slices.find(s => s.id === body.slice);
        if (revision!==body.revision || (body.slice ? !scope : !product.releases.some(r=>r.id===body.release)))
          throw new InputError('The feature or release changed. Reload before assigning work.');
        if (scope) body.outcome = product.features.find(f => f.id === scope.feature).outcome;
      }
      return fleetView(journal(body));
    }
    const token=body?.action==='product' && stamp();
    const config = settings();
    const snapshot = ['product','saveProduct','validate','settings',...editActions].includes(body?.action)
      ? (demo ? demoProduct(graph) : readProduct(root,graph)) : null;
    const requirements = snapshot?.items || [];
    if (body?.action==='saveProduct' || editActions.includes(body?.action)) {
      if (demo || busy) throw new InputError('Editing is unavailable in the demo or during validation.');
      const update=body.action==='saveProduct'?body:editProduct(body,snapshot);
      const result=saveProduct(root,graph,update,next=>protectLinks(snapshot.product,next,journal().activities));
      return {...result,created:update.created,qualityByRelease:qualityByRelease(result,config.lastRun)};
    }
    switch (body?.action) {
      case 'product':
        return { ...snapshot, stamp:token, live:live(), lastRun:config.lastRun, workspace:config.workspace,
          qualityByRelease:qualityByRelease(snapshot,config.lastRun) };
      case 'workspace':
        return save(({workspace})=>({workspace:mergeWorkspace(workspace,body.base,body.workspace)}));
      case 'settings': {
        let plan;
        if (config.plan) {
          try { plan = planFor(config.plan, requirements); }
          catch { return { repo: config.repo, stale: true }; }
        }
        return { repo: config.repo, plan };
      }
      case 'link': {
        const repo = repository(body.repo);
        const history = await github(repo);
        if (settings().repo !== config.repo) throw new InputError('Repository changed. Refresh and retry.');
        save({ repo },config);
        return { repo, ...history };
      }
      case 'unlink':
      case 'history':
      case 'diff': {
        if (!config.repo || config.repo !== body.repo) throw new InputError('Repository changed. Refresh and retry.');
        if (body.action === 'unlink') { save({ repo: undefined },config); return {}; }
        return await github(config.repo, body.action === 'diff' ? (body.sha ?? '') : undefined);
      }
      case 'validate': {
        if (busy) throw new InputError('A validation is already running in this project.');
        if (!requirements.length) throw new InputError('Add a feature with acceptance criteria first.');
        if (body.revision && body.revision !== snapshot.revision) throw new InputError('The product map changed. Refresh and review the checks.');
        const plan = demo ? null : planFor(body.plan, requirements);
        // Import the previous summary before changing the plan, even when Intelligence has never opened.
        const archive = !demo && withIntelligence(folder,Date.now(),({state:{config}})=>config.enabled && config.checks);
        if (channel) channel.current();
        runner = trackValidation(requirements,control);
        busy = true;
        let app, finished;
        try {
          if (plan) save({ plan, lastRun:undefined });
          if (demo) app = await (await import('./demo.mjs')).openDemo(requirements);
          const results = new Map();
          const emit = event => {
            results.set(event.id,event.state);
            runner.event(event);
            onEvent(event);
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
        return { complete:!control.signal.aborted };
      }
      default: throw new InputError('Unknown action.');
    }
  }
  // The CLI runs without a viewer. Serialize validation and product writes across
  // processes so that the revision check and the eventual write stay together.
  const lock = path.join(folder,'product.lock');
  async function execute(body,graph,options) {
    const edit=editActions.includes(body?.action) || body?.action==='saveProduct';
    if (!demo && body?.action==='assign') return journal.withScope(()=>dispatch(body,graph,options));
    const scope=edit || ['queueReview','queueQuality'].includes(body?.action);
    if (demo || !(scope || body?.action==='validate')) return dispatch(body,graph,options);
    const release=acquire(folder,scope?'scope':'product');
    try {
      const unlock=edit && acquire(folder,'product');
      try { return await dispatch(body,graph,options); }
      finally { if (unlock) unlock(); }
    } finally { release(); }
  }
  function run(body,graph,options) {
    const work=()=>execute(body,graph,options);
    const action=body?.action;
    if (demo || !(reportActions.includes(action) ||
        ['product','fleet','assign','revise','report','rollback','seal','request','quality'].includes(action))) return work();
    const pollHead=action==='fleet' ? body.head : action==='product' ? qualityView?.head : undefined;
    return journal.responsive(work,pollHead,action==='product');
  }
  return { dispatch:run, get busy() { return busy || (!demo && leaseActive(lock)); } };
}
