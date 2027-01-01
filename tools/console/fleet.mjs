// The viewer, local runner and opt-in adapters share one ordered project journal.
// No provider credentials, commands, raw session IDs or transcript access.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { privateText } from './private-text.mjs';
import { reviewKey, validateFinding, validateReview } from './review.mjs';
import { InputError } from './github.mjs';
import { validateQuality, scoreEvaluation } from './quality.mjs';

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
function write(file, value) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(value));
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}

function storage(folder) {
  const dir = path.join(folder,'agent-events');
  const head = path.join(folder,'agent-head.json');
  const file = n => path.join(dir, String(n).padStart(10,'0') + '.json');
  return {
    unchanged({count,digest}) {
      if (!stat(dir)?.isDirectory()) return false;
      const anchor = read(head);
      return anchor.count === count && anchor.digest === digest && fs.readdirSync(dir).length === count;
    },
    load() {
      if (!stat(dir) && !stat(head)) return [];
      requireValue(stat(dir)?.isDirectory());
      const anchor = read(head);
      const count = fs.readdirSync(dir).length;
      requireValue(count && count === anchor.count);
      const events = [];
      let sealed = false, writable = false;
      for (let i=1; i<=count; i++) {
        const info = stat(file(i));
        const { digest, ...event } = read(file(i),info);
        requireValue(event.seq === i && event.previous === (events.at(-1)?.digest ?? null) && hash(event) === digest);
        if (info.mode & 0o222) writable = true;
        if (event.kind === 'seal') sealed = true;
        events.push({ ...event, digest });
      }
      requireValue(events.at(-1).digest === anchor.digest && !(sealed && writable));
      return events;
    },
    append(event, sealed) {
      if (event.seq === 1) fs.mkdirSync(dir, { mode:0o700 });
      write(file(event.seq), event);
      // The seal covers the existing chain and all subsequent records.
      if (event.kind === 'seal') {
        for (let n=1; n<event.seq; n++) fs.chmodSync(file(n),0o400);
      }
      if (sealed) fs.chmodSync(file(event.seq),0o400);
      const temp = head + '.' + randomUUID();
      write(temp, { count:event.seq, digest:event.digest });
      fs.renameSync(temp,head);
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
    scoreEvaluation(item.quality,event.evaluation);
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

function project(events) {
  const activities = new Map();
  let seal;
  for (const event of events) {
    const { id, assignment, kind, seq, at, state, detail, request } = event;
    checkRecord(event,activities.get(id));
    if (kind === 'seal') { requireValue(!seal); seal = event; continue; }
    if (kind === 'assigned') activities.set(id, { id, events:[] });
    const item = activities.get(id);
    if (assignment) Object.assign(item,assignment);
    item.events.push(event);
    Object.assign(item,{ seq, at, state, detail, request });
    if (item.review) item.finding = kind === 'rollback' ? item.events.find(e=>e.seq===event.target)?.finding : event.finding;
    if (item.quality) item.evaluation = kind === 'rollback' ? item.events.find(e=>e.seq===event.target)?.evaluation : event.evaluation;
  }
  return { activities:[...activities.values()].sort((a,b) => b.seq-a.seq), seal, count:events.length,
    head:events.at(-1)?.digest ?? null };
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
    requireValue(!item.quality || body.head===undefined || body.head===view.head,'Agent history changed. Claim again.');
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

// A demo has an isolated, in-memory journal. Only trusted entry points select the source.
export function fleet(folder) {
  const disk = folder && storage(folder);
  const sample = [];
  let verified;
  return (body = { action:'fleet' }, source = 'operator') => {
    requireValue(sources.includes(source));
    const lock = folder && path.join(folder,'agent-events.lock');
    let held = false;
    try {
      if (disk) {
        requireValue(stat(folder)?.isDirectory());
        for (let i=0; ; i++) {
          try { fs.writeFileSync(lock,'',{flag:'wx',mode:0o600}); held = true; break; }
          catch (err) {
            if (err.code !== 'EEXIST') throw err;
            requireValue(i < 300,'Agent history is busy. Retry or check for a stale project lock.');
            // The third argument must match the zero in the buffer or wait returns immediately.
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
          }
        }
      }
      // Only background polls may reuse a recent verification. Always check
      // every record for an explicit read, before writing, or after an error.
      if (disk && body.action === 'fleet' && verified && body.head === verified.digest &&
          performance.now() - verified.at < 30000 && disk.unchanged(verified)) return { unchanged:true };
      const events = disk ? disk.load() : sample;
      const view = project(events);
      if (body.action === 'fleet') {
        if (disk && view.head) verified = {count:view.count,digest:view.head,at:performance.now()};
        return view;
      }
      const data = transition(view,body,source);
      const event = { seq:view.count+1, previous:view.head, at:Date.now(), source, ...data };
      event.digest = hash(event);
      requireValue(Buffer.byteLength(JSON.stringify(event))<=32768,'Shorten the evaluation or evidence for the local journal.');
      checkRecord(event,view.activities.find(a => a.id === event.id));
      disk?.append(event, view.seal || event.kind === 'seal');
      events.push(event);
      return project(events);
    } catch (err) {
      verified = undefined;
      if (err instanceof InputError) throw err;
      throw new InputError(problem);
    } finally { if (held) fs.unlinkSync(lock); }
  };
}
