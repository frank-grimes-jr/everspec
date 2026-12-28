import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { defaults, fingerprint, day, observe } from './intelligence.mjs';
import { prepareReview, reviewCards, reviewRequest, scopeStamp } from './review.mjs';
import { adoption } from './adoption.mjs';
import { InputError } from './github.mjs';

const check = (ok,message='Check the Observer settings and review history.') => {
  if (!ok) throw new InputError(message);
};
function configFor(input) {
  check(input && ['enabled','agents','checks'].every(k => typeof input[k] === 'boolean') &&
    typeof input.release === 'string' && /^[a-zA-Z0-9_-]{0,64}$/.test(input.release) &&
    [7,30,90].includes(input.days) && [7,30,90,180].includes(input.retention));
  return Object.fromEntries(Object.keys(defaults).map(k => [k,input[k]]));
}
const choices = ['approve','snooze','dismiss','restore','adopt'];
function validate(state) {
  check(state?.version === 1 && Array.isArray(state.history) && state.history.length <= 1000);
  const config = configFor(state.config);
  for (const row of state.history) {
    check(row && typeof row.id === 'string' && typeof row.signature === 'string' &&
      typeof row.context === 'string' && /^[a-f0-9]{64}$/.test(row.context) && ['skill','agent','outcome'].includes(row.kind) && /^[a-f0-9]{24}$/.test(row.id) &&
      /^[a-f0-9]{64}$/.test(row.signature) && choices.includes(row.action) &&
      [row.at,row.total,row.failures].every(n => Number.isSafeInteger(n) && n >= 0) &&
      Object.keys(row).every(k => ['id','kind','action','at','signature','context','total','failures'].includes(k)));
  }
  return {version:1,config,history:state.history};
}

function read(file) {
  const info = fs.lstatSync(file,{throwIfNoEntry:false});
  if (!info) return { version:1,config:defaults,history:[] };
  check(info.isFile() && info.nlink === 1 && info.size <= 512*1024);
  return validate(JSON.parse(fs.readFileSync(file,'utf8')));
}
function write(file,state) {
  const tmp = file+'.'+randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(validate(state)),{flag:'wx',mode:0o600});
  try { fs.renameSync(tmp,file); } finally { fs.rmSync(tmp,{force:true}); }
}
function status(event,card,now) {
  if (!event || event.action === 'restore') return 'open';
  if (event.action === 'dismiss') return 'dismissed';
  if (event.action === 'snooze') return now < event.at+7*day ? 'later' : 'open';
  if (card.impact) return 'adopted';
  if (event.signature !== card.signature) return 'open';
  return event.action === 'approve' ? 'approved' : 'open';
}

// This is a local projection, never a participant in the history it observes.
// Only explicit user decisions/settings persist. The demo stays entirely in memory.
export function observer(folder,journal,clock=Date.now) {
  const file = folder && path.join(folder,'intelligence.json');
  const lock = file+'.lock';
  let sample = { version:1,config:defaults,history:[] };
  let cache;
  return (body,load) => {
    const mutation = ['observeSettings','observeDecision'].includes(body.action);
    let held = false;
    try {
      if (file) {
        check(fs.lstatSync(folder).isDirectory());
        if (mutation) {
          fs.writeFileSync(lock,'',{flag:'wx',mode:0o600});
          held = true;
        }
      }
      const now = clock();
      let state = file ? read(file) : sample;
      const save = next => {
        const kept = next.history.filter(e => e.at >= now-next.config.retention*day).slice(-1000);
        const clean = validate({...next,history:kept});
        if (file) write(file,clean);
        else sample = clean;
        state = clean;
        cache = undefined;
      };
      const policy = fingerprint(state);
      const { config } = state;
      if (body.action === 'observeSettings') {
        check(body.policy === policy,'Observer settings changed. Refresh before saving.');
        const next = configFor(body.config);
        if (next.release) check(load().snapshot.product.releases.some(r => r.id === next.release),'Choose an available release.');
        save({ ...state,config:next,history:body.clear === true ? [] : state.history });
        return {saved:true};
      }
      if (!config.enabled) {
        check(body.action === 'observe','Observation is paused.');
        return {config,policy,cards:[],history:[],timeline:[],stats:{},version:policy};
      }
      const input = load();
      const polling = body.action === 'observe' && !!body.version && cache?.policy === policy;
      let view = {activities:[],head:null};
      if (config.agents) {
        view = journal(polling ? {action:'fleet',head:cache.head} : undefined);
        if (view.unchanged) view = cache.view;
      }
      const version = fingerprint([policy,input.snapshot.revision,input.repo,view.head,input.lastRun,
        input.snapshot.items.map(r => [r.id,r.digest,r.stale,r.execution?.status,r.execution?.stale]),input.registry?.skills]);
      if (polling && version === body.version && cache.version === version && now-cache.at < 60000)
        return { unchanged:true };
      // Cache only the fields used for analysis, never prompts, event details or raw sessions.
      const activities = view.activities.map(({id,seq,at,source,state,session,agent,harness,slice,title,started,events,review,finding}) =>
        ({id,seq,at,source,state,session,agent,harness,slice,review,finding,title:slice ? undefined : title,started:started ?? events[0].at}));
      cache = { policy,version,at:now,head:view.head,view:{head:view.head,activities} };
      const history = state.history.filter(e => e.at >= now-config.retention*day);
      const decisions = new Map(history.map(e => [e.id,e]));
      const report = observe({...input,config,journal:{activities},now,decisions});
      const visible = new Set();
      const decorate = item => {
        visible.add(item.id);
        if (item.kind !== 'outcome') {
          const {file,guide} = adoption(item,input.snapshot,input.repo);
          item.signature = fingerprint([item.signature,file,guide]);
        }
        item.status = status(decisions.get(item.id),item,now);
      };
      report.cards.forEach(decorate);
      if (['previewReview','queueReview','readReview'].includes(body.action)) {
        check(config.agents,'Enable assignment activity in Observer settings first.');
        if (body.action === 'readReview') {
          const a = activities.find(a=>a.id===body.id && a.review);
          check(a && ['queued','running'].includes(a.state) && a.seq === body.seq,'Review unavailable or changed.');
          check(JSON.parse(a.review).every(r=>report.cards.some(c=>scopeStamp(c)===r.stamp)),'Scope changed. Prepare a fresh review.');
          return {prompt:reviewRequest(a.review)};
        }
        check(body.version === version,'Evidence changed. Refresh and preview again.');
        const {assignment,prompt} = prepareReview(report,input.snapshot,body);
        if (body.action === 'previewReview') return {prompt,fingerprint:assignment.fingerprint};
        check(body.confirm === true && assignment.fingerprint === body.fingerprint,'Preview and confirm this evidence first.');
        const result = journal({...assignment,action:'queueIntelligence',harness:body.harness,
          session:body.session,head:view.head});
        const {id,seq,agent,harness,fingerprint:hash} = result.activities[0];
        return {prompt,claim:{action:'claim',id,seq,agent,harness,fingerprint:hash}};
      }
      const extra = reviewCards(report.cards,activities.filter(a=>a.at>=now-config.days*day && a.at<=now),decisions);
      extra.forEach(decorate);
      report.cards.unshift(...extra);
      for (const card of report.cards) delete card.impactSince;
      if (body.action === 'observe') return { ...report,config,policy,version,repo:input.repo,
        history:history.reverse().filter(e => !config.release || visible.has(e.id)).slice(0,100),at:now,registered:input.registry?.skills?.length || 0 };
      const card = report.cards.find(c => c.id === body.id);
      check(card && body.version === version,'Evidence or repository changed. Refresh and review again.');
      if (body.action === 'observeDraft') {
        check(card.kind !== 'outcome' && ['open','approved'].includes(card.status));
        const draft = adoption(card,input.snapshot,input.repo);
        const approved = card.status === 'approved';
        return { file:draft.file, guide:draft.guide, instruction:draft.instruction,
          ...(approved ? { patch:draft.patch, pr:draft.pr, repo:draft.repo,branch:draft.branch } : {}) };
      }
      const action = body.choice;
      check(body.action === 'observeDecision' && choices.includes(action));
      if (action === 'approve') check(card.signature === body.signature,'Draft changed. Refresh and review again.');
      check(action === 'restore' || (card.status === 'open' && ['snooze','dismiss','approve'].includes(action)) ||
        (action === 'adopt' && card.status === 'approved'),'Review the suggestion before recording adoption.');
      check(card.kind !== 'outcome' || !['adopt','approve'].includes(action));
      const {id,kind,signature,context,total,failures} = card;
      save({...state, history:[...state.history,{id,kind,signature,context,total,failures,at:now,action}]});
      return {saved:true};
    } catch (error) {
      cache = undefined;
      if (error instanceof InputError) throw error;
      throw new InputError('Observer unavailable. Check the local review file and any active writers.');
    } finally { if (held) fs.unlinkSync(lock); }
  };
}
