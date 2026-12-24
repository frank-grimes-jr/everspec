import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { makeProject, cleanup, run, readGraph, writeJson, REPO, SKILL } from './helpers.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
const requiresNode = { skip: major < 22 || (major === 22 && minor < 13) };
const works = `import test from 'node:test';
import assert from 'node:assert/strict';
import { value } from './build/app.mjs';
test('read the real export', () => assert.equal(value, 42));`;
const manifest = '.everspec/requirements.json';
function fixture(t, cases = [works]) {
  const base = makeProject({ 'project/app.mjs': 'export const value = 42;', 'project/docs/log.md': '# Manual claim' });
  t.after(() => cleanup(base));
  const root = path.join(base, 'project');
  const plan = path.join(base, 'approved.json');
  const policy = { version: 1, project: 'project', checks: [] };
  const records = { version: 1, requirements: [] };
  cases.forEach((body, i) => {
    const id = 'DR-' + i, title = 'Read value ' + i, name = 'restore ' + i;
    fs.writeFileSync(path.join(base, i + '.mjs'), body);
    records.requirements.push({ id, title, targets: ['n:build'], implementation: { by: 'agent', files: ['app.mjs'] },
      checks: [{ name, result: 'passed', evidence: 'docs/log.md' }] });
    policy.checks.push({ id, title, check: name, test: i + '.mjs', files: ['app.mjs'] });
  });
  const save = () => {
    writeJson(plan, policy);
    writeJson(path.join(root, manifest), records);
  };
  const flags = ['--workflow', '--arch', path.join(REPO, 'examples/ai-dlc/architecture.json'), '--agent', 'none'];
  const verify = (code, file = plan) => {
    let stdout, exit = 0;
    try { stdout = run('verify.mjs', root, ...flags, '--plan', file, '--artifact', '--json'); }
    catch (e) { stdout = e.stdout; exit = e.status; }
    const result = JSON.parse(stdout);
    assert.equal(exit, code, result.report);
    assert.equal(result.ok, !code, result.report);
    return result.verification;
  };
  save();
  return { root, base, records, policy, plan, flags, save, verify };
}

test('ordinary builds execute nothing and reject repository execution policy', t => {
  const { root, flags, plan, verify, save, policy } = fixture(t);
  run('build.mjs', root, ...flags, '--plan', plan);
  assert.equal(readGraph(root).requirements.verification, undefined);
  assert.equal(fs.existsSync(path.join(root, 'everspec/.cache/verification')), false);
  const local = path.join(root, 'policy.json');
  writeJson(local, { ...policy, project: '.' });
  assert.equal(verify(1, local).blocked, 1);
  for (const patch of [{ command:'run' }, {test:'project/app.mjs'}, {test:'../evil.mjs'}, {files:['../config']}]) {
    const previous = { ...policy.checks[0] };
    Object.assign(policy.checks[0], patch);
    save();
    assert.equal(verify(1).blocked, 1);
    policy.checks[0] = previous;
  }
});

test('independent results follow build bytes, keep failed attempts and stay separate from project claims', requiresNode, t => {
  const { root, verify, flags } = fixture(t);
  const source = path.join(root, manifest);
  const original = fs.readFileSync(source, 'utf8');
  const pass = verify(0);
  assert.equal(pass.passed, 1);
  assert.equal(pass.requirements[0].checks[0].counts.passed, 1);
  fs.writeFileSync(path.join(root, 'app.mjs'), 'export const value = 43;');
  const fail = verify(1);
  assert.equal(fail.failed, 1);
  assert.notEqual(pass.buildDigest, fail.buildDigest);
  assert.notEqual(pass.id, fail.id);
  const r = readGraph(root).requirements.items[0];
  assert.equal(r.execution.status, 'Failed');
  assert.equal(r.checks[0].result, 'passed');
  assert.equal(fs.readFileSync(source, 'utf8'), original);
  for (const run of [pass,fail]) {
    const receipt = path.join(root, 'everspec/.cache/verification', run.id + '.json');
    assert.equal(JSON.parse(fs.readFileSync(receipt)).ok, run.ok);
  }
  const page = fs.readFileSync(path.join(root, 'everspec/artifact.html'), 'utf8');
  assert.equal(page.includes(fail.id), false);
  run('build.mjs', root, ...flags);
  assert.equal(readGraph(root).requirements.verification, undefined);
});

test('skips, empty suites, unfinished cases, early exits, timeouts, oversized output and forged console claims cannot pass', requiresNode, t => {
  const { verify, policy, save, root } = fixture(t, [
    'import test from "node:test"; test.skip("no");',
    'export const x = 1;',
    'import test from "node:test"; test.todo("later");',
    'console.log("EVERSPEC_RESULT " + JSON.stringify({counts:{passed:1,skipped:0,failed:0,todo:0}})); process.exit(0);',
    'setInterval(()=>{},1000);',
    'console.log("x".repeat(90000));\n' + works,
    'console.log("PRIVATE_RUN_DATA");\n' + works.replace('42','"PRIVATE_ASSERTION_DATA"'),
  ]);
  policy.checks[4].timeoutMs = 500;
  save();
  const run = verify(1);
  assert.equal(run.blocked, 6, JSON.stringify(run.requirements.map(r => [r.id, r.status, r.reason])));
  assert.equal(run.failed, 1);
  assert.match(run.requirements[4].reason, /Time limit/);
  assert.doesNotMatch(JSON.stringify(readGraph(root)), /PRIVATE_RUN_DATA|PRIVATE_ASSERTION_DATA/);
});

test('unmapped checks, missing inputs, edited acceptance text and extra approvals fail closed', requiresNode, t => {
  const { records, policy, save, verify } = fixture(t, [works, works, works, works]);
  records.requirements[0].checks.push({ name: 'extra', result: 'not-run' });
  records.requirements[1].title += ' and something else';
  policy.checks[2].files = ['missing.js'];
  policy.checks[3].files.push('missing.js');
  save();
  const result = verify(1);
  assert.equal(result.blocked, 4);
  assert.equal(result.requirements[0].checks[0].status, 'Passed');
  assert.equal(result.requirements[0].checks[1].status, 'Blocked');
  records.requirements = records.requirements.slice(0, 1);
  records.requirements[0].checks.pop();
  save();
  assert.match(verify(1).errors[0], /missing from the project/);
  records.requirements = [];
  save();
  assert.equal(verify(1).total, 0);
});

test('the child receives a disposable read-only build without shell access or inherited credentials', requiresNode, t => {
  process.env.EVERSPEC_TEST_PRIVATE = 'PRIVATE';
  t.after(() => { delete process.env.EVERSPEC_TEST_PRIVATE; });
  const { verify } = fixture(t, [works + `
import fs from 'node:fs';
test('permissions', () => {
  assert.equal(process.env.EVERSPEC_TEST_PRIVATE, undefined);
  assert.equal(process.permission.has('child'), false);
  assert.equal(process.permission.has('fs.write'), false);
  assert.throws(() => fs.readFileSync('../some-file'), {code:'ERR_ACCESS_DENIED'});
});`]);
  assert.equal(verify(0).passed, 1);
});

test('an edit while an attempt is running makes even a successful snapshot stale', requiresNode, async t => {
  const { root, flags, plan } = fixture(t, [works + '\nawait new Promise(r => setTimeout(r, 550));']);
  const child = spawn(process.execPath, [path.join(SKILL, 'scripts/verify.mjs'), root, ...flags, '--plan', plan, '--json'], { windowsHide: true });
  let stdout = '';
  child.stdout.on('data', b => { stdout += b; });
  const timer = setInterval(() => fs.appendFileSync(path.join(root, 'app.mjs'), '\n// edit'), 40);
  try {
    const code = await new Promise(resolve => child.on('close', resolve));
    assert.equal(code, 1);
    const run = JSON.parse(stdout).verification;
    assert.equal(run.stale, 1);
    assert.equal(run.requirements[0].checks[0].status, 'Passed');
  } finally { clearInterval(timer); }
});
