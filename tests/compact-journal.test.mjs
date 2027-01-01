import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compactJournal, fleet } from '../tools/console/fleet.mjs';
import { cleanup, makeProject } from './helpers.mjs';

const task={action:'assign',agent:'Editor',harness:'Local',title:'Write',instruction:'Save draft',outcome:'Retain text'};
function fixture(t) {
  const root=makeProject({'.everspec/requirements.json':'{}'});
  t.after(()=>cleanup(root));
  const dir=path.join(root,'.everspec');
  const eventDir=path.join(dir,'agent-events');
  const journal=fleet(null);
  fs.mkdirSync(eventDir);
  let head;
  for (let n=1;n<=257;n++) {
    const view=journal(task);
    head=view.head;
    const filename=String(n).padStart(10,'0')+'.json';
    fs.writeFileSync(path.join(eventDir,filename),JSON.stringify(view.activities[0].events[0]));
  }
  fs.writeFileSync(path.join(dir,'agent-head.json'),JSON.stringify({count:257,digest:head}));
  return {dir,eventDir,log:fleet(dir),head,block:path.join(eventDir,'0000000001.jsonl')};
}

test('compaction is opt-in, preserves every event and backup, works with seals and rejects altered blocks',async t=>{
  const {dir,eventDir,log,head,block}=fixture(t);
  const before=log({action:'seal',head});
  const plan=compactJournal(dir);
  assert.equal(plan.after,3);
  assert.equal(fs.readdirSync(eventDir).length,258);
  const result=compactJournal(dir,true);
  assert.deepEqual(fleet(result.backup)(),before);
  assert.equal(fs.readdirSync(eventDir).length,3);
  assert.equal(fs.statSync(block).mode & 0o222,0);
  assert.deepEqual(await log.responsive(()=>log()),before);
  assert.ok(log({action:'fleet',head:before.head}).unchanged);
  assert.equal(compactJournal(dir,true).backup,undefined);
  const next=log(task);
  assert.equal(next.count,259);
  assert.deepEqual(fleet(dir)(),next);
  fs.chmodSync(block,0o600);
  assert.throws(()=>log(),/verified/);
  fs.writeFileSync(block,fs.readFileSync(block,'utf8').replace('Save draft','Bad draft'));
  fs.chmodSync(block,0o400);
  assert.throws(()=>log(task),/verified/);
  assert.deepEqual(fleet(result.backup)(),before);
});

test('a failed directory switch restores the original generation and allows later appends',t=>{
  const {dir,eventDir,log}=fixture(t);
  const before=log();
  const rename=fs.renameSync;
  const mock=t.mock.method(fs,'renameSync',(from,to)=>{
    if (from.includes('agent-staged-') && to===eventDir) throw Error('Interrupted switch');
    return rename(from,to);
  });
  assert.throws(()=>compactJournal(dir,true),/Interrupted switch/);
  mock.mock.restore();
  assert.deepEqual(fleet(dir)(),before);
  assert.equal(fs.readdirSync(eventDir).length,257);
  assert.equal(log(task).count,258);
});

test('a stopped process between renames recovers on reopen, then a compacted journal can be sealed',t=>{
  const {dir,eventDir,log,block}=fixture(t);
  const before=log();
  const rename=fs.renameSync;
  const mock=t.mock.method(fs,'renameSync',(from,to)=>{
    if (to===eventDir) throw Error('Offline');
    return rename(from,to);
  });
  assert.throws(()=>compactJournal(dir,true),/Offline/);
  mock.mock.restore();
  assert.ok(!fs.existsSync(eventDir));
  assert.deepEqual(fleet(dir)(),before);
  compactJournal(dir,true);
  const sealed=log({action:'seal',head:before.head});
  assert.equal(fs.statSync(block).mode & 0o222,0);
  assert.deepEqual(fleet(dir)(),sealed);
});

test('an invalid source record prevents compaction and unexpected files cannot hide beside a block',t=>{
  const {dir,eventDir,log}=fixture(t);
  const file=path.join(eventDir,'0000000001.json');
  const original=fs.readFileSync(file);
  fs.writeFileSync(file,'{}');
  assert.throws(()=>compactJournal(dir,true),/verified/);
  fs.writeFileSync(file,original);
  compactJournal(dir,true);
  fs.writeFileSync(file,original);
  assert.throws(()=>log(task),/verified/);
});
