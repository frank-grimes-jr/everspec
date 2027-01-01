// Short local writer leases. No server or background process is needed.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { InputError } from './github.mjs';

function alive(pid) {
  if (!Number.isSafeInteger(pid) || pid<=0) return true;
  try { process.kill(pid,0); return true; }
  catch (error) { return error.code!=='ESRCH'; }
}

function read(file,limit=512*1024) {
  const stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if (!stat) return;
  if (!stat.isFile() || stat.size>limit) throw new InputError('Check the local coordination files.');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}

function write(file,value,exclusive=false) {
  const tmp=file+'.'+randomUUID()+'.lock';
  fs.writeFileSync(tmp,JSON.stringify(value),{flag:'wx',mode:0o600});
  try {
    if (exclusive) fs.linkSync(tmp,file);
    else fs.renameSync(tmp,file);
  } finally { fs.rmSync(tmp,{force:true}); }
}

export function leaseActive(file) {
  if (!fs.existsSync(file)) return false;
  try { return alive(read(file,16)); } catch { return true; }
}

export function acquire(folder,name) {
  if (!fs.lstatSync(folder).isDirectory()) throw new InputError('Check the .everspec directory.');
  const file=path.join(folder,name+'.lock');
  const busy=()=>new InputError('A validation or product edit is already running. Refresh and retry.');
  try { write(file,process.pid,true); }
  catch (error) {
    if (error.code!=='EEXIST') throw error;
    // Serialize recovery separately. Never remove an unfamiliar or live lease.
    const recovery=file+'.recovery.lock';
    try { write(recovery,process.pid,true); } catch { throw busy(); }
    try {
      let owner;
      try { owner=read(file,16); } catch { throw busy(); }
      if (alive(owner)) throw busy();
      write(file,process.pid);
    } finally { fs.unlinkSync(recovery); }
  }
  return ()=>fs.unlinkSync(file);
}

// Only the validation owner runs checks and journals state transitions. Other
// clients can observe the latest value per check and submit one sequenced request.
export function validationChannel(folder,journal) {
  const progress=path.join(folder,'agent-validation.json');
  const request=path.join(folder,'agent-control.lock');
  function current() {
    const run=read(progress);
    if (!run) return {active:false,events:[]};
    if (!Array.isArray(run.events) || !Number.isSafeInteger(run.pid) || run.pid<=0 ||
        typeof run.active!=='boolean' || !Number.isSafeInteger(run.seq) || typeof run.id!=='string')
      throw new InputError('Check the local validation status.');
    if (run.active && !alive(run.pid)) {
      const item=journal().activities.find(a=>a.id===run.id && a.source==='runner');
      if (item && ['running','paused'].includes(item.state))
        journal({action:'report',id:item.id,seq:item.seq,state:'failed',detail:'Validation process exited before completion.'},'runner');
      return {...run,active:false,state:'failed',events:[]};
    }
    return run;
  }
  function monitor(owner,ids) {
    const checks=new Map(ids.map(id=>[id,{id,state:'queued'}]));
    const publish=(active=true)=>write(progress,{...owner.status(),active,pid:process.pid,events:[...checks.values()]});
    fs.rmSync(request,{force:true});
    publish();
    const timer=setInterval(()=>{
      try {
        const body=read(request,1024);
        if (!body) return;
        try { owner.command(body); } finally { fs.rmSync(request,{force:true}); }
      } catch { /* A stale request cannot interrupt a different run. */ }
    },100);
    // The control timer also keeps a paused headless validation process alive.
    return {publish,event({id,state,ms,detail}) {
      checks.set(id,{id,state,ms,detail:detail?.slice(0,240)});
      publish();
    },close() { clearInterval(timer); publish(false); }};
  }
  async function command({id,seq,request:action}) {
    const run=current();
    if (!run.active || run.id!==id || run.seq!==seq || !(action==='cancel' ||
        action==='pause' && !run.pending || action==='resume' && run.pending))
      throw new InputError('Refresh the active run.');
    try { write(request,{id,seq,request:action},true); }
    catch { throw new InputError('Another request is pending. Refresh the active run.'); }
    for (let i=0;i<60;i++) {
      await delay(50);
      const next=current();
      if (next.id!==id) break;
      if (next.seq!==seq && next.accepted===seq) return;
      if (!next.active) break;
    }
    throw new InputError('Control was not acknowledged. Refresh the active run.');
  }
  return {current,monitor,command};
}
