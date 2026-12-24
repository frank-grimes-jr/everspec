import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeProject, cleanup, run, readGraph, writeJson } from './helpers.mjs';
import { documentation } from '../skills/everspec/scripts/lib/documentation.mjs';

const policy = '.everspec/documentation.json';
function fixture(t) {
  const docs = {
    overview: 'docs/overview.md', technical: 'docs/technical.md', architecture: 'docs/architecture.md',
    playbook: 'docs/playbook.md', runbook: 'docs/runbook.md', verification: 'docs/verification.md',
    'ADR-001': 'docs/ADR-001.md',
  };
  const unit = { id: 'n:save', sources: ['src'], docs };
  const root = makeProject({
    'src/save.js': 'export const version = 1;',
    ...Object.fromEntries(Object.values(docs).map(p => [p, '# Local guide\n\nRead the stored draft after reload.'])),
    'docs/runbook.md': '# Recovery\n\n## Diagnose\nRead the event log.\n## Recover\nRestore the last snapshot.\n## Verify\nCompare the original text.',
    'docs/ADR-001.md': '# Store drafts\nStatus: Accepted\n## Context\nWriters lose work.\n## Decision\nSave locally.\n## Alternatives\nRemote store.\n## Consequences\nStorage is limited.',
  }, { arch: { project: { name: 'Writer' }, nodes: [{ id: 'save', label: 'Save', kind: 'service' }] } });
  t.after(() => cleanup(root));
  const save = () => writeJson(path.join(root, policy), { version: 1, units: [unit] });
  const check = (code) => {
    let output;
    try { output = run('build.mjs', root, '--docs-check', '--json'); assert.equal(code, 0); }
    catch (e) { assert.equal(e.status, code, String(e)); output = e.stdout; }
    const result = JSON.parse(output);
    assert.equal(result.ok, code === 0);
    return result;
  };
  save();
  return { root, unit, save, check };
}

test('recovery drill restores a damaged guide without changing implementation or approvals', t => {
  const { root, unit, save, check } = fixture(t);
  const before = documentation(root).units[0];
  unit.review = { digest: before.digest, assessment: 'Disposable rehearsal with synthetic documents.' };
  unit.drill = { digest: before.drillDigest, environment: 'test', result: 'passed', evidence: unit.docs.verification };
  save();
  check(0);
  const guide = path.join(root, unit.docs.runbook);
  const snapshot = fs.readFileSync(guide);
  const original = fs.readFileSync(path.join(root, policy));
  fs.writeFileSync(guide, '# Recovery\n\n## Diagnose\nCheck the logs.');
  assert.equal(check(1).units[0].status, 'Missing');
  fs.writeFileSync(guide, snapshot);
  check(0);
  run('build.mjs', root, '--workflow');
  assert.equal(readGraph(root).documentation.ok, true);
  assert.deepEqual(fs.readFileSync(path.join(root, policy)), original);
  assert.equal(fs.readFileSync(path.join(root, 'src/save.js'), 'utf8'), 'export const version = 1;');
});

test('decision history, incident follow-up, scope and exceptions fail closed', t => {
  const { root, unit, save } = fixture(t);
  const result = () => { save(); return documentation(root); };
  const file = path.join(root, unit.docs['ADR-001']);
  const adr = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, adr.replace('Accepted', 'Superseded by ADR-002'));
  assert.equal(result().units[0].status, 'Missing');
  unit.docs['ADR-002'] = 'docs/ADR-002.md';
  const next = path.join(root, unit.docs['ADR-002']);
  fs.writeFileSync(next, adr.replace('Accepted', 'Superseded by ADR-001'));
  assert.equal(result().units[0].status, 'Missing');
  fs.writeFileSync(next, adr);
  unit.docs['INC-001'] = 'docs/incident.md';
  const incident = path.join(root, unit.docs['INC-001']);
  fs.writeFileSync(incident, '## Observation\nAn edit vanished.\n## Recovery\nRestored a snapshot.');
  assert.equal(result().units[0].status, 'Missing');
  fs.appendFileSync(incident, '\n## Regression\nRepeat the save case in the test suite.');
  delete unit.docs.runbook;
  unit.exceptions = { runbook: '' };
  assert.ok(result().errors.length);
  unit.exceptions.runbook = 'The host process owns recovery for this library.';
  unit.review = { digest: result().units[0].digest, assessment: 'Confirmed the new storage decision.' };
  assert.equal(result().ok, true);
  fs.writeFileSync(next, adr.replace('Accepted', 'Proposed'));
  unit.review.digest = result().units[0].digest;
  assert.equal(result().units[0].status, 'Proposed');
  unit.covers = ['n:save'];
  assert.ok(result().errors.length);
});

test('a linked directory cannot supply a guide or source', t => {
  const { root, unit, save } = fixture(t);
  try { fs.symlinkSync(path.join(root, 'docs'), path.join(root, 'docs/link'), 'junction'); }
  catch (e) {
    if (e.code === 'EPERM') return t.skip('Creating directory links is restricted on this host.');
    throw e;
  }
  unit.docs.overview = 'docs/link/overview.md';
  unit.sources = ['docs/link'];
  save();
  const u = documentation(root).units[0];
  assert.equal(u.status, 'Missing');
  assert.equal(u.rows[0].file, undefined);
  assert.ok(u.issues.length);
});

test('whole-project coverage catches new files outside the declared directories', t => {
  const { root, unit, save } = fixture(t);
  assert.match(documentation(root, { allFiles: true }).errors[0], /Git working tree/);
  execFileSync('git', ['init', '-q', root]);
  unit.sources.push('everspec/architecture.json');
  save();
  assert.deepEqual(documentation(root, { allFiles: true }).errors, []);
  fs.writeFileSync(path.join(root, 'other.js'), 'export default true;');
  assert.match(documentation(root, { allFiles: true }).errors[0], /other\.js/);
});

test('a release requires a review and recovery evidence matching the current files', t => {
  const { root, unit, save, check } = fixture(t);
  const first = check(1).units[0];
  assert.equal(first.status, 'Proposed');
  unit.review = { digest: first.digest, assessment: 'Checked the local storage contract and recovery steps.' };
  save();
  assert.equal(check(1).units[0].status, 'Unverified');
  unit.drill = { digest: first.drillDigest, environment: 'disposable checkout', result: 'passed', evidence: 'docs/verification.md' };
  save();
  assert.equal(check(0).units[0].status, 'Current');
  fs.writeFileSync(path.join(root, 'src/new.js'), 'export const added = true;');
  const changed = check(1).units[0];
  assert.equal(changed.status, 'Stale');
  unit.review.digest = changed.digest;
  save();
  assert.equal(check(1).units[0].status, 'Unverified');
  unit.drill.digest = changed.drillDigest;
  save();
  check(0);
  fs.appendFileSync(path.join(root, 'docs/technical.md'), '\nA contract change.');
  assert.equal(check(1).units[0].status, 'Stale');
  assert.ok(!fs.existsSync(path.join(root, 'everspec/graph.json')), 'release checks are read-only');
});

test('unsafe or absent inputs cannot pass the release check', t => {
  const { root, unit, save, check } = fixture(t);
  fs.unlinkSync(path.join(root, policy));
  assert.equal(check(1).units.length, 0);
  for (const file of ['../outside.md', 'docs/../private.md', 'docs/no-such.md', '/absolute.md', 'docs\\windows.md', 'docs/a.md:stream']) {
    unit.docs.overview = file;
    save();
    assert.equal(check(1).units[0].status, 'Missing');
  }
  unit.docs.overview = 'docs/overview.md';
  fs.writeFileSync(path.join(root, unit.docs.overview), '# Pending\n\nTODO');
  save();
  assert.equal(check(1).units[0].status, 'Missing');
  fs.writeFileSync(path.join(root, policy), 'invalid');
  assert.ok(check(1).errors.length);
});

test('the map includes local reading material, shared copies omit it', t => {
  const { root, check } = fixture(t);
  fs.appendFileSync(path.join(root, 'docs/overview.md'), '\n<!-- everspec:local -->\nPRIVATE_SENTINEL </script><script>alert(1)</script>');
  assert.doesNotMatch(JSON.stringify(check(1)), /PRIVATE_SENTINEL/);
  run('build.mjs', root, '--workflow', '--artifact');
  const g = readGraph(root);
  assert.match(JSON.stringify(g.documentation), /PRIVATE_SENTINEL/);
  const file = path.join(root, 'share.html');
  execFileSync(process.execPath, [path.join(root, 'everspec/serve.mjs'), '--export', file]);
  for (const p of [file, path.join(root, 'everspec/artifact.html')]) assert.doesNotMatch(fs.readFileSync(p, 'utf8'), /PRIVATE_SENTINEL/);
});
