import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { requirementCoverage } from '../skills/everspec/scripts/lib/requirements.mjs';
import { cleanup, makeProject, readGraph, run, writeJson, REPO } from './helpers.mjs';

const file = '.everspec/requirements.json';
const graph = { nodes: [{ id: 'save' }, { id: 'read' }], infrastructure: { resources: [{ id: 'i:db' }] } };
function fixture(t) {
  const root = makeProject({
    'editor.js': 'const draft = "content";\n',
    'docs/result.md': '<!-- everspec:local -->\nObserved PRIVATE_CHECK </script><script>alert(1)</script>',
    'docs/other.md': 'NO_PREVIEW', 'empty.md': '',
  });
  t.after(() => cleanup(root));
  const row = { id: 'DR-1', title: 'Restore the draft.', targets: ['n:save', 'i:db'],
    implementation: { by: 'specialist A', files: ['editor.js'] },
    review: { by: 'specialist B', outcome: 'reviewed', note: 'Checked reload with two tabs.' },
    checks: [{ name: 'reload', result: 'passed', evidence: 'docs/result.md' }] };
  const save = (requirements = [row]) => writeJson(path.join(root, file), { version: 1, requirements });
  const report = () => requirementCoverage(root, graph);
  const item = () => { save(); return report().items[0]; };
  return { root, row, save, report, item };
}

test('recorded coverage binds each criterion, mapping, participants, implementation and evidence independently', t => {
  const { root, row, item, save, report } = fixture(t);
  assert.equal(report(), null);
  assert.equal(item().status, 'Unconfirmed');
  row.digest = item().digest;
  assert.equal(item().status, 'Recorded');
  row.targets.reverse();
  assert.equal(item().status, 'Recorded');
  const other = { ...row, id: 'DR-2', targets: ['n:read'], digest: undefined };
  save([other, row]);
  assert.deepEqual(report().items.map(r => r.status), ['Unconfirmed', 'Recorded']);
  for (const change of [
    { title: 'Restore both drafts.' }, { targets: ['n:read'] },
    { implementation: { ...row.implementation, by: 'new builder' } },
    { review: { ...row.review, note: 'Changed scope' } },
    { checks: [{ ...row.checks[0], name: 'restore' }] },
  ]) {
    save([{ ...row, ...change }]);
    assert.equal(report().items[0].status, 'Stale');
  }
  fs.writeFileSync(path.join(root, 'editor.js'), 'const draft = "content";\r\n');
  assert.equal(item().status, 'Recorded');
  fs.appendFileSync(path.join(root, 'editor.js'), 'changed');
  assert.equal(item().status, 'Stale');
  row.digest = item().digest;
  fs.appendFileSync(path.join(root, 'docs/result.md'), 'changed');
  assert.equal(item().status, 'Stale');
});

test('failures and reviewer findings survive stale records, self-review and incomplete checks cannot count as recorded', t => {
  const { row, item, report } = fixture(t);
  row.digest = item().digest;
  row.checks[0].result = 'failed';
  const failed = item();
  assert.equal(failed.status, 'Failed');
  assert.equal(failed.stale, true);
  row.checks[0].result = 'not-run';
  row.review.outcome = 'changes-requested';
  assert.equal(item().status, 'Changes requested');
  delete row.digest;
  row.review.outcome = 'reviewed';
  assert.equal(item().status, 'Needs evidence');
  row.checks[0].result = 'passed';
  delete row.checks[0].evidence;
  row.digest = item().digest;
  assert.equal(item().status, 'Needs evidence');
  delete row.digest;
  row.review.by = row.implementation.by.toUpperCase();
  assert.equal(item().status, 'Needs review');
  delete row.implementation;
  assert.equal(item().status, 'Planned');
  row.targets = ['n:gone'];
  assert.equal(item().status, 'Unmapped');
  assert.equal(report().items[0].digest, null);
});

test('unsafe or missing evidence stays unavailable and unapproved text stays out of the map', t => {
  const { row, item, report } = fixture(t);
  for (const name of ['../x', '/outside', '.env', 'docs/../editor.js', 'docs', 'docs\\result.md', 'empty.md', 'gone.md', file]) {
    row.checks[0].evidence = name;
    assert.equal(item().status, 'Missing files', name);
    assert.equal(item().digest, null);
  }
  row.checks[0].evidence = 'docs/other.md';
  assert.equal(item().status, 'Unconfirmed');
  assert.doesNotMatch(JSON.stringify(report()), /NO_PREVIEW|const draft/);
});

test('invalid or duplicate rows produce diagnostics without hiding unrelated valid requirements', t => {
  const { root, row, report, save } = fixture(t);
  save([row, row, { ...row, id: 'ok' }, null, { ...row, id: 'DR-2', checks: [{name: 'skip', result: 'verified'}] },
    { ...row, id: 'DR-3', command: 'forbidden' }, { ...row, id: 'DR-4', title: 'hidden\u202e' }]);
  const r = report();
  assert.equal(r.errors.length, 6);
  assert.deepEqual(r.items.map(i => i.id), ['ok']);
  assert.doesNotMatch(JSON.stringify(r), /forbidden/);
  fs.writeFileSync(path.join(root, file), 'broken');
  assert.equal(report().errors.length, 1);
});

test('coverage previews and participant names stay out of shared HTML and artifacts', t => {
  const { root, row, save } = fixture(t);
  row.targets = ['n:verify'];
  row.review.by = 'PRIVATE_REVIEWER';
  save();
  run('build.mjs', root, '--workflow', '--arch', path.join(REPO, 'examples/ai-dlc/architecture.json'), '--artifact');
  const g = readGraph(root);
  assert.equal(g.requirements.items[0].status, 'Unconfirmed');
  assert.match(g.requirements.bodies['docs/result.md'], /PRIVATE_CHECK/);
  const html = fs.readFileSync(path.join(root, 'everspec/index.html'), 'utf8');
  assert.doesNotMatch(html, /PRIVATE_CHECK <\/script>/);
  const share = path.join(root, 'share.html');
  execFileSync(process.execPath, [path.join(root, 'everspec/serve.mjs'), '--export', share]);
  for (const f of [share, path.join(root, 'everspec/artifact.html')]) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /PRIVATE_REVIEWER|PRIVATE_CHECK/);
  }
});
