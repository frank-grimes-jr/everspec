// Replay local verifier receipts and human decisions. This projection never
// executes a test, changes a verdict, or edits the evidence it reads.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const fingerprint = parts => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const digest = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const text = (s, limit = 500) => typeof s === 'string' && s.trim().length > 0 && s.length <= limit &&
  !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s);
const instant = s => text(s, 32) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
const fields = ['by', 'cause', 'change', 'why', 'prevent'];
const statuses = ['Passed', 'Failed', 'Blocked', 'Stale'];

function folder(outDir, name, create = false) {
  let dir = outDir;
  for (const part of ['.cache', name]) {
    dir = path.join(dir, part);
    if (create && !fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
    if (!fs.lstatSync(dir).isDirectory()) throw Error('Unsafe history directory');
  }
  return dir;
}

function events(outDir, name, history) {
  let dir;
  try { dir = folder(outDir, name); }
  catch (e) { if (e.code !== 'ENOENT') history.incomplete = true; return []; }
  const result = [];
  let bytes = 0;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json')) continue;
    try {
      const full = path.join(dir, file);
      const stat = fs.lstatSync(full);
      if (!stat.isFile() || stat.size > 4 * 1024 * 1024 || (bytes += stat.size) > 64 * 1024 * 1024) throw Error();
      const event = JSON.parse(fs.readFileSync(full, 'utf8'));
      if (!UUID.test(event.id) || file !== event.id + '.json' || !instant(event.finished)) throw Error();
      result.push(event);
    } catch { history.incomplete = true; }
  }
  return result.sort((a, b) => a.finished.localeCompare(b.finished) || a.id.localeCompare(b.id));
}

function validDecision(d) {
  return digest(d.key) && digest(d.evidence) && UUID.test(d.anchor) && UUID.test(d.baseline) &&
    fields.every(k => text(d[k], k === 'by' ? 100 : 500));
}

function observations(run) {
  if (!Array.isArray(run.requirements) || !Array.isArray(run.errors) || !instant(run.started) ||
      run.requirements.length > 500 || typeof run.ok !== 'boolean') throw Error();
  const results = new Map();
  const add = (row, c, kind, status) => {
    if (!statuses.includes(status) || !text(c.name) || !text(c.reason) || !text(row.title)) throw Error();
    const key = fingerprint([kind, row.id, c.name]);
    if (results.has(key)) throw Error();
    const counts = c.counts;
    const counted = counts && ['passed', 'failed', 'skipped', 'todo'].every(k => Number.isSafeInteger(counts[k]) && counts[k] >= 0);
    const measured = counted && digest(c.testDigest) && digest(run.planDigest) && digest(run.buildDigest) &&
      Array.isArray(c.inputs) && c.inputs.length > 0 && c.inputs.every(pair => Array.isArray(pair) && text(pair[0]) && digest(pair[1]));
    const evidence = {
      run: run.id, at: run.finished, status, reason: c.reason,
      build: digest(run.buildDigest) ? run.buildDigest : null,
      test: digest(c.testDigest) ? c.testDigest : null,
      failed: counted ? counts.failed : null, passed: counted ? counts.passed : null,
      inputs: measured ? fingerprint(c.inputs) : null,
      comparison: measured ? fingerprint([row.title, c.testDigest, run.planDigest, run.node, run.platform,
        c.inputs.map(pair => pair[0]), counts.passed + counts.failed + counts.skipped + counts.todo]) : null,
      complete: measured && c.exitCode === 0 && counts.passed > 0 && !counts.failed && !counts.skipped && !counts.todo,
    };
    results.set(key, { key, kind, requirement: row.id, title: row.title, name: c.name, evidence,
      owner: text(c.owner, 100) ? c.owner : 'QA lead', lead: text(c.lead, 100) ? c.lead : 'Engineering lead' });
  };
  if (run.mode) {
    const names = { starter: 'Offline starter', implementation: 'Implementation proposal', verifier: 'Verifier startup' };
    if (!Object.hasOwn(names, run.mode)) throw Error();
    add({ id: 'Build', title: names[run.mode] }, {
      name: names[run.mode], reason: run.ok ? 'Proposal prepared for review.' :
        run.mode === 'verifier' ? 'Verification ended before it could record test results.' : 'The build could not produce a proposal.',
      owner: 'Build lead',
    }, run.mode, run.ok ? 'Passed' : 'Blocked');
    return results;
  }
  for (const row of run.requirements) {
    if (!text(row.id, 64) || !/^[\w.-]+$/.test(row.id) || !statuses.includes(row.status) ||
        !Array.isArray(row.checks) || row.checks.length > 50) throw Error();
    for (const c of row.checks) {
      add(row, c, 'check', c.status === 'Passed' && (row.stale || row.status === 'Stale') ? 'Stale' : c.status);
    }
    if (!row.checks.length) add(row, { name: 'Check assignment', reason: row.reason }, 'assignment', 'Blocked');
  }
  if (run.errors.length) add({ id: 'Run', title: 'Verification setup' }, {
    name: 'Complete verification', reason: run.errors.filter(s => text(s)).join(' ').slice(0, 500) || 'Verification setup failed.',
  }, 'setup', 'Blocked');
  return results;
}

function openCase(o) {
  const { evidence, ...identity } = o;
  return { ...identity, first: evidence, baseline: evidence, occurrences: 0, repeats: 0, recent: [], decisions: [],
    phase: 'Open', streak: 0, closed: false, next: 'Record the cause, decision and prevention step.' };
}

function observe(item, e, run) {
  item.latest = e;
  item.recent.unshift(e);
  if (item.recent.length > 8) item.recent.pop();
  if (e.status !== 'Passed') {
    if (item.closed) {
      item.repeats++;
      item.decision = null;
      item.closed = false;
      item.baseline = e;
    }
    item.occurrences++;
    item.streak = 0;
    // Preserve the exact baseline a decision cited. An incompatible new failure
    // needs a new decision, and a timeout cannot erase evidence of a defect.
    if (e.status === 'Failed' && item.decision && item.baseline.comparison !== e.comparison) item.decision = null;
    if (!item.decision && (e.status === 'Failed' || item.baseline.status !== 'Failed')) item.baseline = e;
    item.phase = item.repeats ? 'Reopened' : item.decision ? 'Still failing' : 'Open';
    item.next = item.decision ? 'The change has not resolved this check. Revisit the decision and retest.'
      : 'Record the cause, decision and prevention step.';
    return;
  }
  if (item.closed) return;
  const before = item.baseline;
  const gap = before.status !== 'Failed';
  let reason;
  if (!item.decision) reason = 'A pass alone does not explain the fix. Record the decision and rerun.';
  else if (run.started < item.decision.finished) reason = 'Run again after the decision was recorded.';
  else if (!run.ok) reason = 'Resolve other failing or incomplete checks before confirming the change.';
  else if (item.kind === 'check' && !e.complete) reason = 'A complete test result is required.';
  else if (!gap && (!e.comparison || before.comparison !== e.comparison || !before.failed))
    reason = 'The test, plan, requirement or runtime changed. Reproduce the failure under the new conditions.';
  else if (!gap && before.inputs === e.inputs) reason = 'The tested files did not change. Investigate an intermittent failure.';
  if (reason) {
    item.phase = 'Needs evidence';
    item.streak = 0;
    item.next = reason;
    return;
  }
  item.streak = item.candidate?.build === e.build && item.candidate?.comparison === e.comparison ? item.streak + 1 : 1;
  if (item.streak === 1) item.candidate = e;
  item.phase = 'Confirming';
  item.next = 'Run the same suite again on this build to confirm the result.';
  if (item.streak >= 2) {
    item.closed = true;
    item.phase = gap ? 'Restored' : 'Improved';
    item.next = gap ? 'Verification resumed. This establishes availability only.' : 'Keep this regression check in the suite.';
    item.proof = { before, firstPass: item.candidate, after: e, decision: item.decision, phase: item.phase };
  }
}

function applyDecision(item, record) {
  if (item.closed || record.baseline !== item.baseline.run || record.finished < item.latest.at ||
      record.evidence !== fingerprint([item.baseline, item.latest])) throw Error();
  const { id, finished, baseline } = record;
  item.decision = { id, finished, baseline, ...Object.fromEntries(fields.map(k => [k, record[k]])) };
  item.decisions.unshift(item.decision);
  item.decisions.length = Math.min(5, item.decisions.length);
  item.phase = 'Retest needed';
  item.next = 'Apply the reviewed change and run independent verification.';
  item.streak = 0;
}

export function improvements(outDir, onRun) {
  const history = { open: 0, improved: 0, restored: 0, incomplete: false, items: [] };
  const cases = new Map(), decisions = new Map();
  let runs;
  try {
    runs = [...events(outDir, 'verification', history), ...events(outDir, 'build-events', history)]
      .sort((a, b) => a.finished.localeCompare(b.finished) || a.id.localeCompare(b.id));
    for (const d of events(outDir, 'decisions', history)) {
      if (!validDecision(d)) { history.incomplete = true; continue; }
      if (!decisions.has(d.anchor)) decisions.set(d.anchor, []);
      decisions.get(d.anchor).push(d);
    }
  } catch { history.incomplete = true; return history; }
  for (const run of runs) {
    try {
      const results = observations(run);
      for (const [key, o] of results) {
        if (!cases.has(key) && o.evidence.status !== 'Passed') cases.set(key, openCase(o));
        const item = cases.get(key);
        if (!item) continue;
        item.owner = o.owner;
        item.lead = o.lead;
        observe(item, o.evidence, run);
      }
      for (const item of cases.values()) {
        if (results.has(item.key) || run.mode || ['starter', 'implementation'].includes(item.kind)) continue;
        const restored = ['setup', 'verifier'].includes(item.kind) && run.ok || item.kind === 'assignment' &&
          run.requirements.some(row => row.id === item.requirement && row.status === 'Passed' && row.checks.length);
        observe(item, { run: run.id, at: run.finished, build: digest(run.buildDigest) ? run.buildDigest : null,
          status: restored ? 'Passed' : 'Blocked', reason: restored ? 'Verification completed.' : 'Check missing from this run.' }, run);
      }
      for (const d of decisions.get(run.id) || []) applyDecision(cases.get(d.key), d);
      decisions.delete(run.id);
      if (onRun && !run.mode) onRun(run, results, cases);
    } catch { history.incomplete = true; }
  }
  if (decisions.size) history.incomplete = true;
  for (const item of cases.values()) {
    if (history.incomplete) {
      item.closed = false;
      item.phase = 'History incomplete';
      item.next = 'Inspect missing or unsafe history files before relying on this comparison.';
      delete item.proof;
    }
    item.level = item.repeats || item.occurrences >= 3 ? 3 : item.occurrences >= 2 ? 2 : 1;
    item.route = item.level === 3 ? 'Release owner' : item.level === 2 ? item.lead : item.owner;
    item.version = fingerprint([item.key, item.baseline, item.latest, item.decision?.id]);
    if (!item.closed) history.open++;
    else if (item.phase === 'Improved') history.improved++;
    else history.restored++;
    history.items.push(item);
  }
  history.items.sort((a, b) => Number(a.closed) - Number(b.closed) || b.level - a.level || b.latest.at.localeCompare(a.latest.at));
  return history;
}

export function recordDecision(outDir, body) {
  if (!body || Object.keys(body).some(k => ![...fields, 'key', 'version'].includes(k)) ||
      !digest(body.key) || !digest(body.version) || !fields.every(k => text(body[k], k === 'by' ? 100 : 500))) {
    throw Error('Complete all decision fields using short, single-line text.');
  }
  const history = improvements(outDir);
  const item = history.items.find(i => i.key === body.key);
  if (history.incomplete || !item || item.closed || body.version !== item.version)
    throw Error('This case has changed or is unavailable. Refresh and inspect the latest evidence.');
  const decision = { id: randomUUID(), finished: new Date().toISOString(), key: item.key,
    anchor: item.latest.run, baseline: item.baseline.run, evidence: fingerprint([item.baseline, item.latest]),
    ...Object.fromEntries(fields.map(k => [k, body[k].trim()])) };
  const dir = folder(outDir, 'decisions', true);
  fs.writeFileSync(path.join(dir, decision.id + '.json'), JSON.stringify(decision, null, 2), { flag: 'wx', mode: 0o600 });
  return improvements(outDir);
}

// A proposal event is intentionally coarse. Never persist prompt text, model
// output or raw exceptions. A recovered proposal cannot establish a test pass.
export function recordBuildEvent(outDir, mode, ok) {
  if (!['starter', 'implementation', 'verifier'].includes(mode) || typeof ok !== 'boolean') throw Error();
  if (ok && !improvements(outDir).items.some(item => item.kind === mode && !item.closed)) return;
  const finished = new Date().toISOString();
  const event = { id: randomUUID(), started: finished, finished, mode, ok, requirements: [], errors: [] };
  const dir = folder(outDir, 'build-events', true);
  fs.writeFileSync(path.join(dir, event.id + '.json'), JSON.stringify(event), { flag: 'wx', mode: 0o600 });
}
