import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { cleanup, makeProject, writeJson, readGraph, run, REPO } from './helpers.mjs';
import { improvements, recordDecision } from '../skills/everspec/assets/improvements.mjs';

const decision = { by: 'QA', cause: 'Missing comparison', change: 'Check before saving',
  why: 'The older tab replaced a new edit', prevent: 'Rehearse with two independent writers' };
const fingerprint = s => s.repeat(64);
function fixture(t) {
  const project = makeProject({});
  t.after(() => cleanup(project));
  const dir = path.join(project, 'everspec'), receipts = path.join(dir, '.cache/verification');
  let at = Date.now() - 5000;
  function attempt(status = 'Failed', input = 'a', overrides = {}) {
    const ok = status === 'Passed';
    const check = { name: 'two tabs', status, reason: ok ? 'ok' : 'check conflict', owner: 'Editor team', lead: 'QA manager',
      testDigest: fingerprint('b'), inputs: [['editor.mjs', fingerprint(input)]], exitCode: ok ? 0 : 1,
      counts: { passed: Number(ok), failed: Number(!ok), skipped: 0, todo: 0 }, ...overrides };
    const run = { id: randomUUID(), started: new Date(at).toISOString(), finished: new Date(++at).toISOString(),
      node: 'v24', platform: 'local', planDigest: fingerprint('c'), buildDigest: fingerprint(input), ok, errors: [],
      requirements: [{ id: 'DR-3', title: 'Preserve versions', status, checks: [check] }] };
    writeJson(path.join(receipts,run.id + '.json'), run);
    return run;
  }
  const current = () => improvements(dir).items[0];
  const decide = (item = current()) => {
    const h = recordDecision(dir, { ...decision, key: item.key, version: item.version });
    at = Date.now() + 100;
    return h.items[0];
  };
  return {project, dir, receipts, attempt, current, decide};
}

test('every failed attempt survives grouping and escalates to the team, lead and release owner', t => {
  const f = fixture(t);
  f.attempt();
  assert.equal(f.current().route,'Editor team');
  const first = f.current();
  f.attempt();
  assert.equal(f.current().route,'QA manager');
  assert.throws(() => f.decide(first));
  f.attempt();
  assert.equal(f.current().route,'Release owner');
  assert.equal(f.current().occurrences,3);
  assert.equal(improvements(f.dir).open,1);
  assert.equal(fs.readdirSync(f.receipts).length,3);
});

test('the decision stays bound to the failing receipt, two comparable confirmations prove improvement and relapse reopens', t => {
  const f = fixture(t);
  const before = f.attempt();
  assert.equal(f.decide().phase,'Retest needed');
  f.attempt('Passed','d');
  assert.equal(f.current().phase,'Confirming');
  const after = f.attempt('Passed','d');
  const item = f.current();
  assert.equal(item.phase,'Improved');
  assert.equal(item.proof.before.run,before.id);
  assert.equal(item.proof.after.run,after.id);
  assert.notEqual(item.proof.firstPass.run,after.id);
  assert.equal(item.proof.decision.prevent,decision.prevent);
  assert.equal(improvements(f.dir).open,0);
  assert.throws(() => f.decide());
  f.attempt('Failed','e');
  const reopened = f.current();
  assert.equal(reopened.phase,'Reopened');
  assert.equal(reopened.level,3);
  assert.equal(reopened.decision,null);
  assert.equal(reopened.proof.after.run,after.id);
});

test('an unsupported pass, unchanged inputs, modified tests or interrupted evidence never confirm a fix', t => {
  const f = fixture(t);
  f.attempt();
  f.attempt('Passed','d');
  assert.equal(f.current().phase,'Needs evidence');
  f.decide();
  f.attempt('Passed');
  assert.match(f.current().next,/intermittent/);
  f.attempt('Passed','d',{ testDigest: fingerprint('d') });
  assert.match(f.current().next,/changed/);
  f.attempt('Passed','d');
  f.attempt('Blocked');
  f.attempt('Passed','d');
  assert.equal(f.current().streak,1);
  f.attempt('Passed','e');
  assert.equal(f.current().streak,1);
  f.attempt('Passed','e',{counts:{passed:0,skipped:1,failed:0,todo:0}});
  assert.equal(f.current().streak,0);
  assert.equal(improvements(f.dir).improved,0);
});

test('restoring an unavailable runner is separate from fixing a product defect', t => {
  const f = fixture(t);
  f.attempt('Blocked');
  f.decide();
  f.attempt('Passed');
  f.attempt('Passed');
  assert.equal(f.current().phase,'Restored');
  assert.equal(improvements(f.dir).improved,0);
});

test('missing checks and edited evidence stay visible and cannot create a lesson', t => {
  const f = fixture(t);
  const before = f.attempt();
  f.decide();
  const missing = f.attempt('Passed','d');
  missing.requirements = [];
  writeJson(path.join(f.receipts,missing.id+'.json'),missing);
  assert.equal(f.current().latest.status,'Blocked');
  before.requirements[0].checks[0].reason = 'different failure';
  writeJson(path.join(f.receipts,before.id+'.json'),before);
  assert.equal(improvements(f.dir).incomplete,true);
  assert.equal(f.current().closed,false);
  assert.throws(()=>f.decide());
});

test('rebuilding keeps the local escalation but artifacts omit private decisions and receipts', t => {
  const f = fixture(t);
  f.attempt();
  f.decide();
  run('build.mjs', f.project, '--workflow', '--arch', path.join(REPO,'examples/ai-dlc/architecture.json'), '--artifact');
  const g = readGraph(f.project);
  assert.equal(g.requirements.followUp.items[0].decision.why,decision.why);
  assert.equal(fs.readFileSync(path.join(f.dir,'artifact.html'),'utf8').includes(decision.why),false);
});
