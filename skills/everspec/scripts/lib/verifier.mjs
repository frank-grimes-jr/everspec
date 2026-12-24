// The caller explicitly selects an external, trusted test plan. Project records
// can select no commands, arguments, files to execute or environment variables.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { MAP_DIR } from './common.mjs';
import { projectReader } from './documentation.mjs';
import { requirementCoverage } from './requirements.mjs';
import { improvements } from '../../assets/improvements.mjs';
import { readRegistry, skillUsage, recommend } from './skill-updates.mjs';
import { automaticUsage, eventMarker } from './skill-events.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => hash(JSON.stringify(value));
const key = (id, check) => JSON.stringify([id, check]);
const outside = (root, file) => {
  const rel = path.relative(root, file);
  return rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel);
};
const only = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(k => keys.includes(k));
const clean = value => typeof value === 'string' && value.length > 0 && value.length <= 500 && !/[\x00-\x1f]/.test(value);
const safePath = file => clean(file) && !/[\\:*?"<>|]/.test(file) &&
  file.split('/').every(p => p && !/[. ]$/.test(p) && !/^(?:con|aux|prn|nul|com\d|lpt\d)(?:\.|$)/i.test(p));
const blocked = reason => ({ status: 'Blocked', reason });

export function readPlan(root, file) {
  const full = fs.realpathSync(file);
  const dir = path.dirname(full);
  if (!outside(root, full) || !fs.lstatSync(file).isFile() || fs.statSync(full).size > 256 * 1024) throw Error();
  const bytes = fs.readFileSync(full);
  const data = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  if (!only(data, ['version', 'project', 'checks']) || data.version !== 1 || !clean(data.project) ||
      path.relative(root, fs.realpathSync(path.resolve(dir, data.project))) !== '' ||
      !Array.isArray(data.checks) || !data.checks.length || data.checks.length > 100) throw Error();
  const checks = new Map();
  for (const c of data.checks) {
    if (!only(c, ['id', 'title', 'check', 'test', 'files', 'timeoutMs', 'owner', 'lead']) || ![c.id, c.title, c.check].every(clean) ||
        [c.owner, c.lead].some(v => v !== undefined && (!clean(v) || v.length > 100)) ||
        !safePath(c.test) || !c.test.endsWith('.mjs') || !outside(root, path.resolve(dir, c.test)) ||
        !Array.isArray(c.files) || !c.files.length || c.files.length > 50 || !c.files.every(safePath) ||
        new Set(c.files).size !== c.files.length || checks.has(key(c.id, c.check)) ||
        (c.timeoutMs !== undefined && (!Number.isInteger(c.timeoutMs) || c.timeoutMs < 250 || c.timeoutMs > 30000))) throw Error();
    checks.set(key(c.id, c.check), c);
  }
  return { dir, checks, hash: hash(bytes) };
}

export function capture(root, plan, coverage) {
  const artifacts = projectReader(root), tests = projectReader(plan.dir);
  const sources = new Map(), suites = new Map();
  function read(reader, cache, file) {
    if (!cache.has(file)) {
      try {
        const data = reader.snapshot(file);
        cache.set(file, { data, hash: hash(data) });
      } catch { cache.set(file, null); }
    }
    return cache.get(file);
  }
  // Every check sees the same bytes even if the checkout changes while testing.
  for (const c of plan.checks.values()) {
    for (const file of c.files) read(artifacts, sources, file);
    read(tests, suites, c.test);
  }
  const entries = map => [...map].map(([file, input]) => [file, input?.hash ?? null]);
  const files = entries(sources);
  const build = digest(files);
  const fingerprint = digest([build, entries(suites), plan.hash, coverage]);
  return { sources, suites, build, fingerprint, suite: digest([entries(suites), plan.hash]) };
}

function outcome(output, code) {
  let summary;
  try { summary = JSON.parse(output); }
  catch { return blocked('The runner did not finish with a complete test report.'); }
  const { counts, firstFailure } = summary || {};
  if (!only(counts, ['passed', 'failed', 'todo', 'skipped']) ||
      ![counts.passed, counts.failed, counts.skipped, counts.todo].every(n => Number.isSafeInteger(n) && n >= 0))
    return blocked('Incomplete test counts.');
  if (counts.failed) {
    const assertion = firstFailure?.assertion === true;
    const line = Number.isSafeInteger(firstFailure?.line) && firstFailure.line > 0 ? firstFailure.line : null;
    return { status: 'Failed', counts, line, reason: (assertion ? 'Assertion failed' : 'Test failed') + (line ? ' in the case starting on line ' + line : '') + '.' };
  }
  if (code !== 0) return { ...blocked('Test process ended unsuccessfully.'), counts };
  if (counts.todo || counts.skipped || !counts.passed) return { ...blocked('Empty, pending or skipped tests cannot verify a check.'), counts };
  return { status: 'Passed', counts, reason: 'All tests in this check passed.' };
}

function runNode(cwd, timeoutMs) {
  return new Promise(resolve => {
    const isolation = process.allowedNodeEnvironmentFlags.has('--test-isolation') ? '--test-isolation=none' : '--experimental-test-isolation=none';
    const args = ['--permission', '--allow-fs-read=.', '--max-old-space-size=128', '--test', isolation,
      '--test-reporter=./reporter.mjs', './check.mjs'];
    const child = spawn(process.execPath, args, {
      cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
      env: { TZ: 'UTC', ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}) },
    });
    let size = 0, output = '', stop;
    function halt(reason) {
      if (stop) return;
      stop = blocked(reason);
      child.kill('SIGKILL');
    }
    const timer = setTimeout(() => halt('Time limit reached.'), timeoutMs);
    for (const pipe of [child.stdout, child.stderr, child.stdio[3]]) pipe.on('data', data => {
      if ((size += data.length) > 65536) halt('Test output exceeded 64 KiB.');
      else if (pipe === child.stdio[3]) output += data.toString('utf8');
    });
    child.on('error', () => { stop = blocked('Unable to start the Node test runner.'); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ ...(stop || (signal ? blocked('Runner interrupted.') : outcome(output, code))), exitCode: code });
    });
  });
}

async function execute(c, snapshot, timeoutMs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'everspec-verify-'));
  try {
    fs.copyFileSync(new URL('./verification-reporter.mjs', import.meta.url), path.join(dir, 'reporter.mjs'));
    fs.writeFileSync(path.join(dir, 'check.mjs'), snapshot.suites.get(c.test).data);
    for (const file of c.files) {
      const dest = path.join(dir, 'build', file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, snapshot.sources.get(file).data, { flag: 'wx' });
    }
    return await runNode(dir, timeoutMs);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function runCheck(row, c, snapshot, remaining) {
  if (!c) return blocked('No approved test matches this check.');
  if (row.title !== c.title) return blocked('The requirement text differs from the approved plan.');
  if (!row.implementation) return blocked('No implementation is linked.');
  if (!row.targets.length) return blocked('No card is linked.');
  if (!row.implementation.files.every(f => c.files.includes(f))) return blocked('The plan does not cover all implementation files.');
  const test = snapshot.suites.get(c.test);
  if (!test || c.files.some(f => !snapshot.sources.get(f))) return blocked('Missing, unsafe or oversized test or build input.');
  if (remaining < 250) return blocked('Verification time budget exhausted.');
  const start = Date.now();
  const timeoutMs = Math.min(remaining, c.timeoutMs || 10000);
  try {
    const result = await execute(c, snapshot, timeoutMs);
    return { ...result, started: new Date(start).toISOString(), durationMs: Date.now() - start,
      test: c.test, testDigest: test.hash, inputs: c.files.map(file => [file, snapshot.sources.get(file).hash]) };
  } catch { return blocked('Unable to prepare or clean up the test directory.'); }
}

function summarize(checks) {
  const failed = checks.find(c => c.status === 'Failed');
  const gap = checks.find(c => c.status === 'Blocked');
  if (failed || gap) {
    const { status, reason } = failed || gap;
    return { status, reason, checks };
  }
  if (!checks.length) return { ...blocked('No checks are declared.'), checks };
  return { status: 'Passed', reason: checks.length === 1 ? 'Required check passed.' : 'All ' + checks.length + ' required checks passed.', checks };
}

function storeAttempt(dir, run, rows) {
  for (const name of ['.cache', 'verification']) {
    dir = path.join(dir, name);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
    if (!fs.lstatSync(dir).isDirectory()) throw Error();
  }
  const receipt = { ...run, requirements: rows.map(r => ({ id: r.id, title: r.title, ...r.execution })) };
  fs.writeFileSync(path.join(dir, run.id + '.json'), JSON.stringify(receipt, null, 2), { flag: 'wx', mode: 0o600 });
}

export async function verifyRequirements({ root, outDir, plan: file, coverage, graph, args = {} }) {
  const start = Date.now();
  const run = { id: randomUUID(), runner: 'node:test', node: process.version, platform: process.platform + '-' + process.arch,
    started: new Date(start).toISOString(), total: coverage.items.length, passed: 0, failed: 0, blocked: 0, stale: 0, errors: [] };
  root = fs.realpathSync(root);
  let registry;
  const usage = source => skillUsage(source, args['used-skills'], args['skill-agent']);
  try {
    if (args.registry !== undefined) registry = readRegistry(root, args.registry);
    const skills = usage(registry);
    if (skills.length) run.skills = skills;
  } catch {
    run.errors.push('Check the external skills registry, used skills and agent identity.');
  }
  let plan, snapshot;
  try {
    plan = readPlan(root, file);
    snapshot = capture(root, plan, coverage);
    run.buildDigest = snapshot.build;
    run.planDigest = plan.hash;
    run.inputDigest = snapshot.fingerprint;
  } catch {
    run.errors.push('Supply a valid external test plan bound to this project.');
  }
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 13) || !process.allowedNodeEnvironmentFlags.has('--permission'))
    run.errors.push('Use a Node release with permission support, 22.13 or newer.');
  if (!coverage.items.length || coverage.errors.length) run.errors.push('Fix the requirements manifest before running the suite.');
  const ready = run.errors.length === 0;
  if (ready && registry) {
    const observed = automaticUsage(registry, snapshot, outDir, start, run.skills, run.id);
    if (observed) {
      const { skills, ...details } = observed;
      run.attribution = details;
      if (skills) run.skills = skills;
    }
  }
  const requested = new Set();
  const cards = new Set([...graph.nodes.map(n => 'n:' + n.id), ...graph.infrastructure.resources.map(r => r.id)]);
  for (const row of coverage.items) {
    const checks = [];
    for (const check of row.checks) {
      const k = key(row.id, check.name);
      requested.add(k);
      const result = !ready ? blocked(run.errors[0]) : row.targets.some(t => !cards.has(t)) ? blocked('Unknown map card.')
        : await runCheck(row, plan.checks.get(k), snapshot, start + 120000 - Date.now());
      const route = plan?.checks.get(k);
      checks.push({ name: check.name, owner: route?.owner, lead: route?.lead, ...result });
    }
    row.execution = summarize(checks);
  }
  if (ready) {
    if ([...plan.checks.keys()].some(k => !requested.has(k))) run.errors.push('The approved plan includes checks missing from the project.');
    let unchanged = false;
    try {
      unchanged = snapshot.fingerprint === capture(root, readPlan(root, file), requirementCoverage(root, graph)).fingerprint &&
        (!registry || registry.stamp === readRegistry(root, args.registry).stamp);
    } catch { /* A moved or unreadable input cannot verify the current build. */ }
    if (!unchanged) {
      if (run.attribution?.status === 'Observed') {
        delete run.skills;
        run.attribution = { status: 'Snapshot mismatch' };
      }
      run.errors.push('Inputs changed during verification. Rebuild and run again.');
      for (const row of coverage.items) {
        row.execution.stale = true;
        if (row.execution.status === 'Passed') {
          row.execution.status = 'Stale';
          row.execution.reason = 'Results belong to an earlier snapshot.';
        }
      }
    }
  }
  for (const row of coverage.items) run[row.execution.status.toLowerCase()]++;
  run.finished = new Date().toISOString();
  run.ok = run.errors.length === 0 && run.total > 0 && run.passed === run.total;
  try {
    fs.mkdirSync(outDir, { recursive: true });
    run.receipt = '.cache/verification/' + run.id + '.json';
    storeAttempt(outDir, run, coverage.items);
  } catch {
    delete run.receipt;
    run.errors.push('Could not save a separate verification receipt. Check output directory permissions.');
    run.ok = false;
  }
  if (registry && run.receipt && !run.errors.length) {
    try { recommend(outDir, registry); }
    catch { run.skillWarning = 'Could not refresh skill recommendations. Inspect the registry and skill history.'; }
  }
  return run;
}

// Run a fresh build process for every changed set of input bytes. Never watch
// generated maps, discover tests in the checkout, or run two attempts in parallel.
export async function watchBuild(args) {
  if (args.json || args.watch !== true) throw Error('Use --watch alone without --json.');
  if (args['used-skills'] !== undefined || args['skill-agent'] !== undefined)
    throw Error('Attest skill use separately for each build. Use a one-shot verification.');
  const root = fs.realpathSync(args._[0] || '.');
  const plan = readPlan(root, args.plan);
  const registry = args.registry ? readRegistry(root, args.registry) : null;
  const command = process.argv.slice(1).filter(a => a !== '--watch');
  const outDir = path.resolve(args.out || path.join(root, MAP_DIR));
  let previous, approved, confirm = false, waiting, linked;
  console.log('Watching approved build inputs. Press Ctrl+C to stop.');
  for (;;) {
    const current = readPlan(root, args.plan);
    const tests = projectReader(current.dir);
    const approval = digest([current.hash, ...[...current.checks.values()].map(c => hash(tests.snapshot(c.test)))]);
    if (current.hash !== plan.hash || (approved && approved !== approval)) {
      throw Error('The test plan or test code changed. Review the new files and restart verification.');
    }
    approved = approval;
    const artifacts = projectReader(root);
    const inputs = new Set(['.everspec/requirements.json', ...[...plan.checks.values()].flatMap(c => c.files)]);
    const fingerprint = digest([...inputs].map(f => {
      try { return hash(artifacts.snapshot(f)); } catch { return null; }
    }));
    // Allow the stop hook to finish before measuring new work. A missing
    // callback must never indefinitely suppress verification.
    const marker = registry ? eventMarker(registry) : {};
    const newlyLinked = marker.id && marker.id !== linked;
    if (previous !== fingerprint || confirm || newlyLinked) {
      if (marker.active && !confirm) {
        waiting ??= Date.now();
        if (Date.now() - waiting < 30000) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }
      }
      waiting = undefined;
      linked = marker.id;
      const confirming = confirm && previous === fingerprint;
      previous = fingerprint;
      const exit = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, command, { stdio: 'inherit', windowsHide: true });
        child.once('error', reject);
        child.once('close', resolve);
      });
      // One extra clean run verifies an apparent improvement. Never retry a
      // failure or keep running until a favorable result appears.
      confirm = !confirming && exit === 0 && improvements(outDir).items.some(i => i.phase === 'Confirming');
      if (confirm) console.log('Confirming the improvement with one more full run.');
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}
