import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { makeProject, REPO } from './helpers.mjs';
import { fleet } from '../tools/console/fleet.mjs';

const task = { action:'assign', agent:'Release specialist', harness:'Other CLI', session:'private-session-value',
  title:'Review release', instruction:'Test recovery.', outcome:'Preserve user drafts.' };
function setup(t) {
  const root = makeProject({'.everspec/requirements.json':'{}'});
  t.after(() => fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const dir = path.join(root,'.everspec');
  return { root, dir, log:fleet(dir), file:n => path.join(dir,'agent-events',String(n).padStart(10,'0')+'.json') };
}

test('sealed history survives a restart, stale tabs, and rollback without changing prior events', t => {
  const {log,dir,file} = setup(t);
  const [a] = log(task).activities;
  const update = { action:'report', id:a.id, seq:a.seq, state:'failed',detail:'No draft found.' };
  const failure = log(update);
  assert.throws(() => log(update), /changed/);
  assert.throws(() => log({action:'seal',head:null}), /changed/);
  const sealed = log({action:'seal',head:failure.head});
  assert.throws(() => log({action:'seal',head:sealed.head}),/changed/);
  assert.throws(() => log({action:'report',id:a.id,seq:2,state:'completed',detail:'Done.'}),/ended/);
  const prior = fs.readFileSync(file(2),'utf8');
  const restarted = fleet(dir);
  const rollback = { action:'rollback', id:a.id,seq:2,target:1,reason:'Wrong session.' };
  assert.throws(() => restarted({...rollback,target:3}), /prior/);
  const restored = restarted(rollback);
  assert.equal(restored.activities[0].state,'queued');
  assert.equal(restored.activities[0].events.at(-1).target,1);
  assert.equal(restored.count,4);
  assert.equal(restored.seal.seq,3);
  for (let i=1;i<=4;i++) assert.equal(fs.statSync(file(i)).mode & 0o222,0);
  assert.equal(fs.readFileSync(file(2),'utf8'),prior);
  assert.deepEqual(fleet(dir)(),restored);
  assert.ok(!JSON.stringify(restored).includes(task.session));
  fs.chmodSync(file(1),0o600);
  assert.throws(() => restarted(),/verified/);
});

test('integrity checks block reads and appends after content changes or tail deletion', t => {
  const {log,file} = setup(t);
  log(task);
  log(task);
  const original = fs.readFileSync(file(1),'utf8');
  fs.writeFileSync(file(1),original.replace(task.title,'Edited'));
  assert.throws(() => log(),/verified/);
  assert.throws(() => log(task),/verified/);
  fs.writeFileSync(file(1),original);
  fs.unlinkSync(file(2));
  assert.throws(() => log(task),/verified/);
  assert.ok(!fs.existsSync(file(2)));
});

test('poll optimization never reuses a verification for history inspection or writes', t => {
  const {log,file,dir} = setup(t);
  log(task);
  const head = log().head;
  assert.deepEqual(log({action:'fleet',head}),{unchanged:true});
  const peer = fleet(dir);
  const next = peer(task);
  assert.deepEqual(log({action:'fleet',head}),next);
  assert.ok(log({action:'fleet',head:next.head}).unchanged);
  const original = fs.readFileSync(file(1),'utf8');
  fs.writeFileSync(file(1),original.replace(task.title,'Changed'));
  assert.throws(() => log(task),/verified/);
  assert.throws(() => log({action:'fleet',head:next.head}),/verified/);
  fs.writeFileSync(file(1),original);
  assert.deepEqual(log(),next);
  fs.unlinkSync(file(2));
  assert.throws(() => log({action:'fleet',head:next.head}),/verified/);
});

test('adapters correlate sessions across processes and acknowledge requests without impersonating operators', t => {
  const {log,root} = setup(t);
  const cli = body => JSON.parse(execFileSync(process.execPath,[path.join(REPO,'tools/agent.mjs'),root],
    {input:JSON.stringify(body),encoding:'utf8'}));
  const { id,seq } = cli(task);
  const request = { action:'request', id,seq,request:'pause' };
  const [pending] = log(request).activities;
  assert.equal(pending.state,'running');
  assert.equal(pending.request,'pause');
  const status = () => cli({ action:'status',id });
  assert.equal(status().request,'pause');
  const report = state => cli({ action:'report',id,seq:status().seq,state,detail:'Adapter update.' });
  assert.equal(report('running').request,'pause');
  const paused = report('paused');
  assert.equal(paused.request,null);
  assert.throws(() => log({action:'report',id,seq:paused.seq,state:'completed',detail:'Done.'}), /source/);
  assert.throws(() => log({action:'rollback',id,seq:paused.seq,target:1,reason:'test'}), /source/);
  log({...request,seq:paused.seq,request:'resume'});
  const running = report('running');
  assert.equal(running.request,null);
  log({...request,seq:running.seq,request:'cancel'});
  assert.equal(report('cancelled').state,'cancelled');
  cli(task);
  const [second,first] = log().activities;
  assert.equal(second.session,first.session);
  assert.notEqual(log({...task,harness:'Independent tool'}).activities[0].session,first.session);
});

test('the ledger accepts only bounded structured inputs and isolates sample projects', () => {
  const log = fleet();
  for (const agent of ['','\n','a'.repeat(101),{},'unsafe\u202etext']) assert.throws(() => log({...task,agent}),/plain-text/);
  const view = log({...task,source:'runner',prompt:'private',patch:'private'});
  assert.equal(view.activities[0].source,'operator');
  assert.ok(!JSON.stringify(view).includes('private'));
  assert.equal(fleet()().count,0);
});

test('credentials and log separators are rejected without echoing or writing the rejected value', t => {
  const {log,dir} = setup(t);
  const unsafe = ['Authorization: Bearer qa-sample-only','Cookie: sid=fixture-only',
    'See https://fixture:sample@demo.invalid/', 'password=sample-synthetic',
    'test\u2028sample','test\u0085sample','{"api_key":"fixture-only"}','?access_token=fixture-only'];
  for (const value of unsafe) {
    for (const key of ['title','instruction','outcome','agent','harness']) {
      assert.throws(() => log({...task,[key]:value}),e => /plain-text/.test(e.message) && !e.message.includes(value));
    }
  }
  assert.deepEqual(fs.readdirSync(dir),['requirements.json']);
  const [first] = log(task).activities;
  const report = {action:'report',id:first.id,seq:first.seq,state:'running'};
  assert.throws(() => log({...report,detail:unsafe[0]}),/plain-text/);
  const [second] = log({...report,detail:'Reviewing authentication.'}).activities;
  assert.throws(() => log({action:'rollback',id:first.id,seq:second.seq,target:first.seq,reason:unsafe[1]}),/plain-text/);
  assert.equal(log().count,2);
});

test('a competing writer waits for a transient journal lock and respects a persistent lock', t => {
  const { log, dir } = setup(t);
  const lock = path.join(dir,'agent-events.lock');
  fs.writeFileSync(lock,'other writer');
  const wait = Atomics.wait;
  let first = true;
  const delays = [];
  t.mock.method(Atomics, 'wait', (buffer, index, expected, timeout) => {
    // Simulate a writer finishing during the first wait without relying on process startup timing.
    if (first) {
      first = false;
      const result = wait(buffer,index,expected,Math.min(timeout ?? 0,10));
      delays.push(result);
      fs.unlinkSync(lock);
      return result;
    }
    return 'timed-out';
  });
  const view = log(task);
  assert.deepEqual(delays,['timed-out']);
  assert.equal(view.count,1);
  assert.equal(fs.existsSync(lock),false);
  fs.writeFileSync(lock,'other writer');
  assert.throws(() => log(task), /busy/);
  assert.equal(fs.readFileSync(lock,'utf8'),'other writer');
  fs.unlinkSync(lock);
  assert.equal(log().head,view.head);
});

test('two adapter processes racing to update one sequence cannot overwrite one another', async t => {
  const {log,root} = setup(t);
  const [taskRun] = log(task,'adapter').activities;
  const run = async detail => {
    const child = spawn(process.execPath,[path.join(REPO,'tools/agent.mjs'),root], {windowsHide:true});
    let errors = '';
    child.stderr.on('data',data => { errors += data; });
    const closed = once(child,'close');
    child.stdin.end(JSON.stringify({action:'report',id:taskRun.id,seq:taskRun.seq,state:'completed',detail}));
    const [code] = await closed;
    if (code) assert.match(errors,/changed/);
    return {code,detail};
  };
  const receipts = await Promise.all(['First result','Second result'].map(run));
  assert.deepEqual(receipts.map(r => r.code).sort(),[0,1]);
  const view = log();
  assert.equal(view.count,2);
  assert.equal(view.activities[0].detail,receipts.find(r => !r.code).detail);
});

test('a linked journal record blocks sealing before any file permissions change',t => {
  const {log,dir,file} = setup(t);
  const view = log(task);
  const alias = path.join(dir,'alias');
  try { fs.linkSync(file(1),alias); }
  catch (error) {
    if (!['EACCES','EPERM'].includes(error.code)) throw error;
    t.diagnostic('Host disallows hard links. Simulating a second link in the file metadata.');
    const original = fs.lstatSync;
    t.mock.method(fs,'lstatSync',(name,...args) => {
      const info = original(name,...args);
      if (name === file(1)) info.nlink = 2;
      return info;
    });
  }
  assert.throws(() => log({action:'seal',head:view.head}),/verified/);
  assert.ok(fs.statSync(file(1)).mode & 0o200);
});

test('restoring the matching backup after a partial write recovers the original chain',t => {
  const {log,dir,file} = setup(t);
  const view = log(task);
  const backup = path.join(dir,'backup');
  fs.copyFileSync(file(1),backup);
  fs.writeFileSync(file(1),'partial');
  assert.throws(() => log(),/verified/);
  fs.copyFileSync(backup,file(1));
  assert.deepEqual(fleet(dir)(),view);
});

test('rollback restores assignment content and an adapter can claim the same handoff once', () => {
  const log = fleet();
  const [{id,seq}] = log(task).activities;
  const revised = log({action:'revise',id,seq,agent:'QA',instruction:'Retry.',outcome:'Updated.'});
  assert.equal(revised.activities[0].agent,'QA');
  const [prior] = log({action:'rollback',id,seq:2,target:1,reason:'Scope was incorrect.'}).activities;
  for (const key of ['agent','outcome','instruction']) assert.equal(prior[key],task[key]);
  const fingerprint = 'a'.repeat(64);
  const [queued] = log({...task,fingerprint}).activities;
  const claim = {action:'claim',id:queued.id,seq:queued.seq,agent:queued.agent,harness:queued.harness};
  assert.throws(() => log(claim,'adapter'),/fingerprint/);
  const [running] = log({...claim,fingerprint},'adapter').activities;
  assert.equal(running.events.length,2);
  assert.equal(running.source,'adapter');
  assert.equal(running.instruction,task.instruction);
  assert.throws(() => log({...claim,fingerprint},'adapter'),/changed/);
});
