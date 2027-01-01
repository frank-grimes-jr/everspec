import { withIntelligence, choices, configFor } from './intelligence-store.mjs';
import { defaults, fingerprint, day, observe } from './intelligence.mjs';
import { prepareReview, reviewCards, reviewRequest, scopeStamp } from './review.mjs';
import { adoption } from './adoption.mjs';
import { InputError } from './github.mjs';

const check = (ok,message='Check the Observer settings and review history.') => {
  if (!ok) throw new InputError(message);
};
function status(event,card,now) {
  if (!event || event.action === 'restore') return 'open';
  if (event.action === 'dismiss') return 'dismissed';
  if (event.action === 'snooze') return now < event.at+7*day ? 'later' : 'open';
  if (card.impact) return 'adopted';
  if (event.signature !== card.signature) return 'open';
  return event.action === 'approve' ? 'approved' : 'open';
}

// The demo holds decisions in memory. The launcher checks and writes each policy in one transaction.
export function observer(folder,journal,clock=Date.now) {
  let sample = {config:defaults,history:[],revision:0};
  let cache;
  return (body,load) => {
    const now = clock();
    try {
      const run = store => analyze(body,load,now,store);
      return folder ? withIntelligence(folder,now,run) : run(null);
    } catch (error) {
      cache = undefined;
      if (error instanceof InputError) throw error;
      throw new InputError('Observer unavailable. Check the project evidence.');
    }
  };

  function analyze(body,load,now,store) {
    const state = store?.state ?? sample;
    const policy = fingerprint(state);
    const { config } = state;
    if (body.action === 'observeExport') {
      check(store && body.policy === policy,'Refresh this saved project before exporting Intelligence.');
      return store.export();
    }
    if (body.action === 'observeSettings') {
      check(body.policy === policy,'Observer settings changed. Refresh before saving.');
      const next = configFor(body.config);
      if (next.release) check(load().snapshot.product.releases.some(r => r.id === next.release),'Choose an available release.');
      if (store) store.configure(next,body.clear === true,body.clearHistory === true);
      else sample = {config:next,revision:state.revision+1,history:body.clear === true ? [] :
        state.history.filter(e=>e.at >= now-next.retention*day)};
      cache = undefined;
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
    const activities = view.activities.filter(a=>!a.quality).map(({id,seq,at,source,state,session,agent,harness,slice,release,title,started,events,review,finding}) =>
      ({id,seq,at,source,state,session,agent,harness,slice,release,review,finding,title:slice ? undefined : title,started:started ?? events[0].at}));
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
      validationHistory:store?.observe({activities,head:view.head,cards:report.cards,snapshot:input.snapshot}),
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
    const row = {id,kind,signature,context,total,failures,at:now,action};
    if (store) store.decide(row);
    else sample = {...state,history:[...history,row].slice(-1000),revision:state.revision+1};
    cache = undefined;
    return {saved:true};
  }
}
