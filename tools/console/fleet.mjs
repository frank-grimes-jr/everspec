// The viewer, local runner and opt-in adapters share one ordered project journal.
// No provider credentials, commands, raw session IDs or transcript access.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { setImmediate as yieldToViewer } from 'node:timers/promises';
import { privateText } from './private-text.mjs';
import { reviewKey, validateFinding, validateReview } from './review.mjs';
import { InputError } from './github.mjs';
import { validateQuality, scoreEvaluation, recordedScore } from './quality.mjs';
import { acquire, leaseActive } from './coordination.mjs';

const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const problem = 'Agent history could not be verified. Check the project journal and its head against a trusted backup before continuing.';
const states = ['queued','running','paused','review','completed','failed','cancelled'];
const terminal = new Set(['completed','failed','cancelled']);
const requests = { running:['pause','cancel'], paused:['resume','cancel'], queued:['cancel'], review:['resume','cancel'] };
const sources = ['operator','adapter','runner'];
export const agentPhases = Object.freeze(['Plan','Design','Build','Validate','Release','Observe']);
const eventFields = new Set(['seq','previous','at','source','kind','detail','id','state','assignment','target','reason','request','digest','finding']);
eventFields.add('evaluation');
const assignmentFields = new Set(['agent','harness','title','instruction','outcome','source','session','slice','release','phase','fingerprint','review','quality']);
function requireValue(condition, message = problem) {
  if (!condition) throw new InputError(message);
}
function clean(value, limit = 500) {
  requireValue(typeof value === 'string' && value.trim() && value.length <= limit &&
    !/[\x00-\x1f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/.test(value) && !privateText(value),
    'Use short plain-text summaries without credentials or hidden characters.');
  return value.trim();
}

const stat = file => fs.lstatSync(file, { throwIfNoEntry:false });
function read(file, s = stat(file)) {
  requireValue(s?.isFile() && s.nlink === 1 && s.size <= 32768);
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
function writeBytes(file, bytes) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, bytes);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}
function write(file,value) { writeBytes(file,JSON.stringify(value)); }

// Compaction only changes the physical grouping. A block has a fixed number
// of original records. New writes always use the single-record commit protocol.
const blockSize=256;
const recordName=(seq,block=false)=>String(seq).padStart(10,'0')+(block?'.jsonl':'.json');
const emptyHistory=()=>({events:[],files:[]});
function storage(folder,dir=path.join(folder,'agent-events')) {
  const head = path.join(folder,'agent-head.json');
  const pending = path.join(folder,'agent-pending.json');
  const switching=path.join(folder,'agent-compaction.json');
  const file = n => path.join(dir,recordName(n));
  function extend({events,files},count,budget=Infinity) {
    function accept({digest,...event}) {
      requireValue(event.seq===events.length+1 && event.previous===(events.at(-1)?.digest ?? null) && hash(event)===digest);
      events.push({...event,digest});
    }
    const stop=Math.min(count,events.length+budget);
    while (events.length<stop) {
      const seq=events.length+1;
      const block=path.join(dir,recordName(seq,true));
      const info=events.length%blockSize===0 && count-events.length>=blockSize && stat(block);
      if (!info) {
        const entry=file(seq);
        accept(read(entry));
        files.push(entry);
        continue;
      }
      requireValue(info.isFile() && info.nlink===1 && info.size<=(32768+1)*blockSize);
      const lines=fs.readFileSync(block,'utf8').split('\n',blockSize+1);
      requireValue(lines.length===blockSize);
      for (const line of lines) {
        requireValue(Buffer.byteLength(line)<=32768);
        accept(JSON.parse(line));
      }
      files.push(block);
    }
  }
  // The head rename is the commit point. Only quarantine a tail that matches
  // our durable intent and the exact previous head. Unknown damage stays blocked.
  function recover() {
    if (stat(switching)) {
      const {id,count,digest}=read(switching);
      const anchor=read(head);
      requireValue(!stat(pending) && typeof id==='string' && /^[a-f0-9-]{36}$/.test(id) &&
        anchor.count===count && anchor.digest===digest);
      // Both directory generations contain the same verified history. If the
      // process died between renames restore the original, never a partial copy.
      if (!stat(dir)) {
        const backup=path.join(folder,'agent-backup-'+id);
        requireValue(stat(backup)?.isDirectory() && stat(path.join(backup,'agent-events'))?.isDirectory());
        fs.renameSync(path.join(backup,'agent-events'),dir);
      }
      fs.unlinkSync(switching);
    }
    if (!stat(pending)) return;
    const {seq,previous,digest}=read(pending);
    requireValue(Number.isSafeInteger(seq) && seq>0 && /^[a-f0-9]{64}$/.test(digest));
    const anchor=stat(head) ? read(head) : {count:0,digest:null};
    if (anchor.count===seq && anchor.digest===digest) {
      requireValue(stat(dir)?.isDirectory() && read(file(seq)).digest===digest);
    } else {
      requireValue(anchor.count===seq-1 && anchor.digest===previous);
      if (stat(dir)) {
        requireValue(stat(dir).isDirectory());
        if (stat(file(seq))) {
          const {digest:actual,...row}=read(file(seq));
          requireValue(row.seq===seq && row.previous===previous && actual===digest && hash(row)===digest);
          fs.renameSync(file(seq),path.join(folder,'agent-interrupted-'+randomUUID()+'.json'));
        }
        if (seq===1) fs.rmdirSync(dir);
      }
    }
    fs.unlinkSync(pending);
  }
  return {
    async largePrefix() {
      if (!stat(head) || !stat(dir)?.isDirectory()) return;
      const {count,digest}=read(head);
      requireValue(Number.isSafeInteger(count) && count>0);
      if (count<128) return;
      const history=emptyHistory();
      while (history.events.length<count) {
        await yieldToViewer();
        extend(history,count,16);
      }
      requireValue(history.events.at(-1).digest===digest);
      return prepare(history);
    },
    // Each process verifies the immutable prefix independently. Other writers
    // may append while this runs. Verify that suffix and the head under lease.
    prefix() {
      if (!stat(head) || !stat(dir)?.isDirectory()) return emptyHistory();
      const {count,digest}=read(head);
      requireValue(Number.isSafeInteger(count) && count>0);
      const history=emptyHistory();
      extend(history,count);
      requireValue(history.events.at(-1).digest===digest);
      return history;
    },
    recover,
    unchanged({count,digest,fileCount}) {
      if (!stat(dir)?.isDirectory()) return false;
      const anchor = read(head);
      return anchor.count === count && anchor.digest === digest && fs.readdirSync(dir).length === fileCount;
    },
    load(history) {
      const {events,files}=history;
      if (!stat(dir) && !stat(head)) {
        requireValue(!events.length);
        return [];
      }
      requireValue(stat(dir)?.isDirectory());
      const anchor = read(head);
      const count=anchor.count;
      requireValue(Number.isSafeInteger(count) && count>0 && events.length<=count);
      extend(history,count);
      const names=new Set(fs.readdirSync(dir));
      requireValue(names.size===files.length && files.every(entry=>names.has(path.basename(entry))));
      requireValue(events.at(-1).digest === anchor.digest);
      if (events.some(e=>e.kind==='seal')) for (const entry of files)
        requireValue(!(stat(entry).mode & 0o222));
      return events;
    },
    append(event, sealed, files) {
      const temp = head + '.' + randomUUID();
      const {seq,previous,digest}=event;
      write(temp,{seq,previous,digest});
      fs.renameSync(temp,pending);
      if (seq===1) fs.mkdirSync(dir,{mode:0o700});
      write(temp,event);
      // Publish complete bytes only and never replace an existing record.
      requireValue(!stat(file(seq)));
      fs.renameSync(temp,file(seq));
      if (event.kind==='seal') for (const entry of files) fs.chmodSync(entry,0o400);
      if (sealed) fs.chmodSync(file(seq),0o400);
      write(temp,{count:seq,digest});
      fs.renameSync(temp,head);
      try { fs.unlinkSync(pending); } catch { /* A committed intent is safe to clean on reopen. */ }
    },
  };
}

// A matching local head establishes consistency, not the shape or provenance of
// the saved data. Keep unexpected fields out of the activity and browser models.
function checkRecord(event, item) {
  const { id, kind, state, source, assignment, request, target } = event;
  requireValue(Object.keys(event).every(k => eventFields.has(k)) && sources.includes(source) &&
    Number.isSafeInteger(event.at) && typeof event.detail === 'string' && event.detail.length <= 500);
  if (kind === 'seal') {
    requireValue(source === 'operator' && !id && !assignment && !state);
    return;
  }
  requireValue(typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id) && states.includes(state));
  if (assignment !== undefined) {
    if (assignment?.phase !== undefined) requireValue(agentPhases.includes(assignment.phase));
    if (assignment?.release!==undefined) requireValue(!assignment.slice && /^[a-zA-Z0-9_-]{1,64}$/.test(assignment.release));
    requireValue(assignment && Object.entries(assignment).every(([k,v]) =>
      assignmentFields.has(k) && typeof v === 'string' && v.length > 0 && v.length <= (k === 'quality' ? 10000 : k === 'review' ? 6000 : 500)));
  }
  if (assignment?.quality) {
    requireValue(!assignment.review && (kind==='assigned' && source==='operator' || kind==='rollback' && assignment.quality===item?.quality));
    validateQuality(assignment);
  }
  if (event.evaluation !== undefined) {
    requireValue(kind==='report' && item?.quality && state==='completed' && !item.request && item.state!=='paused');
    recordedScore(item.quality,event.evaluation);
  }
  if (kind==='report' && item?.quality && state==='completed') requireValue(event.evaluation);
  if (assignment?.review) {
    requireValue(kind === 'assigned' && source === 'operator' || kind === 'rollback' && assignment.review === item?.review);
    validateReview(assignment);
  }
  if (event.finding !== undefined) {
    requireValue(kind === 'report' && state === 'completed' && item?.review);
    validateFinding(item.review,event.finding);
  }
  if (kind === 'assigned') {
    requireValue(!item && assignment?.source === source && assignment.title && assignment.agent &&
      assignment.harness && assignment.session && assignment.instruction && assignment.outcome &&
      state === (source === 'operator' ? 'queued' : 'running'));
    return;
  }
  requireValue(item && (kind === 'rollback' || !terminal.has(item.state)));
  if (request !== undefined) requireValue(['pause','resume','cancel'].includes(request));
  if (kind === 'report') {
    requireValue(item.source === source && !assignment && state !== 'queued');
  } else if (kind === 'request') {
    requireValue(source === 'operator' && item.source === 'adapter' && !item.request &&
      state === item.state && requests[state]?.includes(request) && !assignment);
  } else if (kind === 'claim') {
    requireValue(item.source === 'operator' && item.state === 'queued' && source === 'adapter' &&
      assignment?.source === source && assignment.session && state === 'running');
  } else if (kind === 'revision') {
    requireValue(source === 'operator' && item.source === source && item.state === 'queued' &&
      state === 'queued' && assignment?.agent && assignment.instruction && assignment.outcome && !assignment.source);
  } else {
    const prior = item.events.find(e => e.seq === target);
    requireValue(kind === 'rollback' && source === 'operator' && item.source === source && assignment?.source === source &&
      prior?.state === state && event.detail === prior.detail && typeof event.reason === 'string');
  }
}

// This projection belongs to one verified read. Never reuse mutable activities
// between calls or let a previously returned object influence a later write.
function project(events, cursor) {
  const {activities} = cursor;
  for (; cursor.count < events.length; cursor.count++) {
    const event = events[cursor.count];
    const { id, assignment, kind, seq, at, state, detail, request } = event;
    checkRecord(event,activities.get(id));
    if (kind === 'seal') { requireValue(!cursor.seal); cursor.seal = event; continue; }
    if (kind === 'assigned') activities.set(id, { id, events:[] });
    const item = activities.get(id);
    if (assignment) Object.assign(item,assignment);
    item.events.push(event);
    Object.assign(item,{ seq, at, state, detail, request });
    if (item.review) item.finding = kind === 'rollback' ? item.events.find(e=>e.seq===event.target)?.finding : event.finding;
    if (item.quality) item.evaluation = kind === 'rollback' ? item.events.find(e=>e.seq===event.target)?.evaluation : event.evaluation;
  }
  return { activities:[...activities.values()].sort((a,b) => b.seq-a.seq), seal:cursor.seal, count:events.length,
    head:events.at(-1)?.digest ?? null };
}

function prepare({events,files}) {
  const cursor={activities:new Map(),count:0};
  const view=project(events,cursor);
  return {events,files,cursor,view};
}

function transition(view, body, source) {
  const { action, id, state, request } = body;
  const operator = source === 'operator';
  if (action === 'seal' && operator) {
    requireValue(!view.seal && body.head === view.head, 'History changed. Refresh before sealing.');
    return { kind:'seal', detail:'Immutable mode enabled for project agent history.' };
  }
  if (action === 'assign' || ['queueIntelligence','queueQuality'].includes(action) && operator) {
    const assignment = {
      agent:clean(body.agent,100), harness:clean(body.harness,100), title:clean(body.title,100),
      instruction:clean(body.instruction), outcome:clean(body.outcome), source,
      session:body.session ? hash([clean(body.harness,100),clean(body.session,256)]).slice(0,20) : randomUUID(),
    };
    if (action === 'queueQuality') {
      requireValue(body.quality && body.head===view.head && body.session,'Refresh the quality plan.');
      requireValue(!view.activities.some(a=>a.session===assignment.session),'Use a fresh, independent session alias.');
      assignment.quality = body.quality;
    }
    if (action === 'queueIntelligence') {
      requireValue(body.review && body.head === view.head,'Activity changed. Preview the request again.');
      requireValue(!view.activities.some(a=>a.review && !terminal.has(a.state) && reviewKey(a.review)===reviewKey(body.review)),
        'This review is already active. Open Agents to check its progress.');
      assignment.review = body.review;
    }
    if (body.slice) assignment.slice = clean(body.slice,64);
    if (action==='assign' && body.release) {
      requireValue(!body.slice && typeof body.release==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(body.release),
        'Choose a release or a feature within a release.');
      assignment.release=body.release;
    }
    if (action==='assign' && body.phase!==undefined && body.phase!=='') {
      requireValue(agentPhases.includes(body.phase),'Choose a supported lifecycle phase.');
      assignment.phase = body.phase;
    }
    if (body.fingerprint) {
      requireValue(typeof body.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(body.fingerprint),'Invalid handoff digest.');
      requireValue(!view.activities.some(a=>a.fingerprint===body.fingerprint && a.slice===assignment.slice &&
        a.release===assignment.release && !terminal.has(a.state)),
        'This handoff is already tracked. Check agents and claim the existing assignment.');
      assignment.fingerprint = body.fingerprint;
    }
    return { id:randomUUID(), kind:'assigned', assignment, state:operator ? 'queued' : 'running',
      detail:operator ? 'Assignment recorded. Awaiting confirmation from the agent.' : 'Execution started.' };
  }
  const item = view.activities.find(a => a.id === id);
  requireValue(item && item.seq === body.seq, 'Activity changed or unavailable. Refresh and review its latest event.');
  if (action === 'claim' && source === 'adapter') {
    requireValue(item.source === 'operator' && item.state === 'queued' &&
      body.harness === item.harness && body.agent === item.agent && body.fingerprint === item.fingerprint,
      'Check the queued assignment, agent, harness and handoff fingerprint.');
    const session = body.session ? hash([item.harness,clean(body.session,256)]).slice(0,20) : item.session;
    requireValue(!(item.quality || item.review) || body.head===undefined || body.head===view.head,'Agent history changed. Claim again.');
    requireValue(!item.quality || session===item.session,'Keep the approved Quality Engineer session.');
    return { id, kind:'claim', state:'running', assignment:{ source,session },
      detail:'The harness adapter accepted the assignment and started execution.' };
  }
  if (action === 'revise' && operator && item.source === 'operator' && item.state === 'queued') {
    requireValue(!item.fingerprint,'Prepare a new handoff to change a fingerprinted request.');
    return { id, kind:'revision', state:'queued', detail:'Assignment revised before dispatch.',
      assignment:{ agent:clean(body.agent,100), instruction:clean(body.instruction), outcome:clean(body.outcome) } };
  }
  if (action === 'rollback' && operator && item.source === 'operator') {
    const target = item.events.find(e => e.seq === body.target && e.seq < item.seq);
    requireValue(target, 'Choose a prior event from this assignment.');
    if ((item.review || item.quality) && target.kind === 'rollback') throw new InputError('Choose the original review event.');
    const assignment = Object.assign({},...item.events.filter(e => e.seq <= target.seq).map(e => e.assignment));
    return { id, kind:'rollback', state:target.state, target:target.seq, detail:target.detail, reason:clean(body.reason), assignment };
  }
  requireValue(!terminal.has(item.state), 'This activity has ended.');
  if (action === 'request' && operator && item.source === 'adapter') {
    requireValue(!item.request && requests[item.state]?.includes(request), 'This control is unavailable.');
    return { id, kind:'request', state:item.state, request, detail:'Requested ' + request + '. Waiting for the harness to confirm.' };
  }
  requireValue(action === 'report' && source === item.source && states.includes(state) && state !== 'queued',
    'Only the reporting source can update this activity.');
  // A heartbeat must not consume an unacknowledged control.
  if (body.evaluation!==undefined || item.quality && state==='completed') {
    requireValue(item.quality && state==='completed' && !item.request && item.state!=='paused' && !body.finding,
      'Resolve outstanding controls and return a structured quality evaluation.');
    const result = scoreEvaluation(item.quality,body.evaluation);
    return {id,kind:'report',state,evaluation:body.evaluation,detail:'Evaluation '+result+'. Release approval remains with the team.'};
  }
  if (body.finding !== undefined) {
    requireValue(item.review && state === 'completed' && !item.request && item.state !== 'paused',
      'Resume the active review and resolve outstanding controls before returning a finding.');
    validateFinding(item.review,body.finding);
    return {id,kind:'report',state,finding:body.finding,detail:'Intelligence review returned. '+body.finding.title};
  }
  requireValue(!item.review || state !== 'completed','Return the structured finding or choose a different state.');
  const pending = item.request;
  const acknowledged = terminal.has(state) || state === ({ pause:'paused', resume:'running' })[pending];
  return { id, kind:'report', state, detail:clean(body.detail), ...(pending && !acknowledged ? { request:pending } : {}) };
}

function writerLease(folder,name) {
  const lock=path.join(folder,name+'.lock');
  const sleeper=new Int32Array(new SharedArrayBuffer(4));
  for (let i=0; ; i++) {
    try { if (!leaseActive(lock)) return acquire(folder,name); }
    catch (err) { if (!(err instanceof InputError)) throw err; }
    requireValue(i<300,'Agent history is busy. Retry or check for a stale project lock.');
    Atomics.wait(sleeper,0,0,10);
  }
}

// Offline maintenance only. No viewer, harness or ordinary journal read
// triggers a format change. Keep the original head and files together.
export function compactJournal(folder,apply=false) {
  requireValue(stat(folder)?.isDirectory(),'Check the project metadata folder.');
  const release=writerLease(folder,'agent-events');
  try {
    const disk=storage(folder);
    disk.recover();
    const history=emptyHistory();
    const events=disk.load(history);
    const {view}=prepare(history);
    const blocks=Math.floor(events.length/blockSize);
    const fileCount=blocks+events.length%blockSize;
    const summary={count:view.count,head:view.head,files:history.files.length,after:fileCount};
    if (!apply || fileCount>=history.files.length) return summary;
    const id=randomUUID();
    const stage=path.join(folder,'agent-staged-'+id);
    const backup=path.join(folder,'agent-backup-'+id);
    const dir=path.join(folder,'agent-events');
    const switching=path.join(folder,'agent-compaction.json');
    fs.mkdirSync(stage,{mode:0o700});
    for (let offset=0;offset<events.length;) {
      const block=events.length-offset>=blockSize;
      const size=block?blockSize:1;
      const out=path.join(stage,recordName(offset+1,block));
      writeBytes(out,events.slice(offset,offset+size).map(event=>JSON.stringify(event)).join('\n'));
      if (view.seal) fs.chmodSync(out,0o400);
      offset+=size;
    }
    // Re-read every staged record against the unchanged committed head.
    const candidate=emptyHistory();
    storage(folder,stage).load(candidate);
    requireValue(candidate.events.length===view.count && candidate.events.at(-1).digest===view.head);
    fs.mkdirSync(backup,{mode:0o700});
    const anchor={count:view.count,digest:view.head};
    write(path.join(backup,'agent-head.json'),anchor);
    const intent=path.join(backup,'switch.tmp');
    write(intent,{id,...anchor});
    fs.renameSync(intent,switching);
    try {
      fs.renameSync(dir,path.join(backup,'agent-events'));
      fs.renameSync(stage,dir);
      fs.unlinkSync(switching);
    } catch (error) {
      disk.recover();
      throw error;
    }
    return {...summary,backup};
  } finally { release(); }
}

// A demo has an isolated, in-memory journal. Only trusted entry points select the source.
export function fleet(folder) {
  const disk = folder && storage(folder);
  const sample = [];
  let verified,prepared;
  function journal(body = { action:'fleet' }, source = 'operator') {
    requireValue(sources.includes(source));
    let release;
    try {
      let prefix;
      if (disk) {
        requireValue(stat(folder)?.isDirectory());
        const cached=body.action==='fleet' && verified && body.head===verified.digest && performance.now()-verified.at<30000;
        if (!cached) prefix=prepared ?? prepare(disk.prefix());
        prepared=undefined;
        release=writerLease(folder,'agent-events');
        disk.recover();
      }
      // Only background polls may reuse a recent verification. Always check
      // every record for an explicit read, before writing, or after an error.
      if (disk && body.action === 'fleet' && verified && body.head === verified.digest &&
          performance.now() - verified.at < 30000 && disk.unchanged(verified)) return { unchanged:true };
      const history=prefix ?? emptyHistory();
      const events = disk ? disk.load(history) : sample;
      const cursor = prefix?.cursor ?? {activities:new Map(),count:0};
      const view = prefix?.view.count===events.length ? prefix.view : project(events,cursor);
      if (body.action === 'fleet') {
        if (disk && view.head) verified = {count:view.count,digest:view.head,fileCount:history.files.length,at:performance.now()};
        return view;
      }
      const data = transition(view,body,source);
      const event = { seq:view.count+1, previous:view.head, at:Date.now(), source, ...data };
      event.digest = hash(event);
      requireValue(Buffer.byteLength(JSON.stringify(event))<=32768,'Shorten the evaluation or evidence for the local journal.');
      checkRecord(event,view.activities.find(a => a.id === event.id));
      disk?.append(event, view.seal || event.kind === 'seal',history.files);
      events.push(event);
      return project(events,cursor);
    } catch (err) {
      verified = undefined;
      if (err instanceof InputError) throw err;
      throw new InputError(problem);
    } finally { release?.(); }
  }
  // Only synchronous assignment work belongs inside this short lease. Verify
  // the immutable prefix before serializing the product-revision check.
  journal.withScope=work=>{
    if (!disk) return work();
    requireValue(stat(folder)?.isDirectory());
    let release;
    try {
      try { prepared ??= prepare(disk.prefix()); } catch { verified=undefined; throw new InputError(problem); }
      release=writerLease(folder,'scope');
      return work();
    } finally { prepared=undefined; release?.(); }
  };
  // Keep the viewer responsive while inspecting a long history. No lease or
  // shared projection crosses an await. The synchronous operation rechecks the
  // head under the usual writer lease before consuming its own prefix.
  let readers=0;
  journal.responsive=async (work,pollHead,allowUnavailable=false)=>{
    if (!disk) return work();
    requireValue(readers<4,'Agent history is busy. Retry after the current reads finish.');
    readers++;
    try {
      let prefix;
      try {
        requireValue(stat(folder)?.isDirectory());
        const poll=verified && pollHead===verified.digest && performance.now()-verified.at<30000;
        if (!poll || !disk.unchanged(verified)) prefix=await disk.largePrefix();
      } catch {
        verified=undefined;
        // The product can still be inspected with an unavailable quality status.
        if (allowUnavailable) return work();
        throw new InputError(problem);
      }
      prepared=prefix;
      return work();
    } finally { prepared=undefined; readers--; }
  };
  return journal;
}
