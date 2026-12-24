import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { SKILL, makeProject, cleanup } from './helpers.mjs';

const ui = fs.readFileSync(path.join(SKILL, 'assets/ui/45-build.js'), 'utf8');
const starter = vm.runInNewContext(ui.slice(ui.indexOf('function diff('), ui.indexOf('const css =')) + '\nstarter');

test('offline build produces a reviewable patch with the accepted spec and pending tests', (t) => {
  const root = makeProject({}, { repos: ['.'] });
  t.after(() => cleanup(root));
  const spec = '# User flow\n\n- Restore draft on reload.\n- Treat quotes " and apostrophes \' as data.\n- </script> 🗓\n';
  const events = [];
  const { patch } = starter(spec, (kind, text) => events.push([kind, text]));
  assert.equal(events.filter(([kind]) => kind === 'Plan').length, 3);
  assert.equal((patch.match(/^\+test\.todo\(/gm) || []).length, 3);
  assert.equal(fs.existsSync(path.join(root, 'everspec-starter')), false);
  // Apply only the deterministic starter fixture, in a disposable test repo. No agent code runs.
  execFileSync('git', ['apply', '-'], { cwd: root, input: patch });
  const dir = path.join(root, 'everspec-starter');
  const policy = JSON.parse(fs.readFileSync(path.join(dir, '.everspec/documentation.json'), 'utf8'));
  assert.equal(Object.keys(policy.units[0].docs).length, 6);
  assert.throws(() => execFileSync(process.execPath, [path.join(SKILL, 'scripts/build.mjs'), dir, '--docs-check', '--json']),
    e => e.status === 1 && JSON.parse(e.stdout).units[0].status === 'Missing');
  assert.equal(fs.readFileSync(path.join(dir, 'spec.md'), 'utf8').replace(/\r\n/g, '\n'), spec);
  execFileSync(process.execPath, ['--check', 'feature.mjs'], { cwd: dir });
  execFileSync(process.execPath, ['--check', 'acceptance.test.mjs'], { cwd: dir });
});

test('a heading alone cannot produce a build or a success claim', () => {
  assert.throws(() => starter('# Missing spec\n\n', () => {}), /Write a requirement/);
});

test('a shared export has no Build action', () => {
  vm.runInNewContext(ui, { window: { Everspec: { exported: { at: 'today' }, addHeaderButton() { assert.fail(); } } } });
});

const handoff = vm.runInNewContext(ui.slice(ui.indexOf('const harnesses ='), ui.indexOf('const css =')) + '\nhandoffText');
const inputs = {
  role: 'build', harness: 'codex', agent: 'team-reviewer', spec: '- DR-3 Only the writer may save.\n- DR-4 Keep a manual fallback.',
  skills: '', plugins: '', patch: 'diff --git a/secret b/secret\n+QA-only context',
};

test('a handoff asks for the selected specialist and keeps QA material out of the build request', () => {
  for (const [harness, name] of [['codex', 'Codex'], ['claude', 'Claude Code'], ['copilot', 'GitHub Copilot CLI']]) {
    const text = handoff({ ...inputs, harness });
    assert.ok(text.startsWith('# Build proposal · ' + name));
    assert.equal(text.includes('Delegate this task'), harness === 'codex');
    assert.match(text, /“team-reviewer”/);
    assert.match(text, /Do not substitute/);
    assert.match(text, /unified Git diff/);
    assert.ok(text.endsWith(inputs.spec));
    assert.doesNotMatch(text, /QA-only|Required plugins|Required skills/);
  }
});

test('QA can review just the spec or a supplied diff and declare dependencies without enabling them', () => {
  const args = { ...inputs, role: 'qa', harness: 'claude', agent: 'tools:qa', skills: 'test-plan, audit', plugins: 'tools' };
  const text = handoff(args);
  assert.match(text, /QA review/);
  assert.match(text, /“tools:qa”/);
  assert.match(text, /Required skills — test-plan, audit/);
  assert.match(text, /Required plugins — tools/);
  assert.match(text, /Do not install or enable/);
  assert.match(text, /Label unexecuted checks as not run/);
  assert.ok(text.endsWith(inputs.spec + '\n\n## Proposed patch\n' + inputs.patch));
  const specOnly = handoff({ ...args, patch: '' });
  assert.match(specOnly, /No patch is attached/);
  assert.doesNotMatch(specOnly, /QA-only|## Proposed patch/);
});

test('unsafe or incomplete handoff fields never produce a truncated or fallback request', () => {
  for (const field of [
    { agent: '' }, { agent: '--help' }, { agent: 'abc\nchange role' }, { role: 'deploy' }, { harness: 'constructor' },
    { plugins: 'a,,-b' }, { skills: 'a; b' }, { spec: 'X'.repeat(64001) }, { spec: 'text\u202e' },
    { role: 'qa', patch: 'x'.repeat(1000001) }, { role: 'qa', patch: 'x\0y' },
  ]) assert.throws(() => handoff({ ...inputs, ...field }));
  const spec = '<script>bad()</script>\n- [ ] unicode 📝';
  assert.ok(handoff({ ...inputs, spec }).endsWith(spec));
});
