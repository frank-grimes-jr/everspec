import { createHash } from 'node:crypto';
import { privateText } from './private-text.mjs';

export const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const day = 86400000;
export const defaults = { enabled:true, agents:true, checks:true, release:'', days:30, retention:90 };
export const safeLabel = (value,fallback) => typeof value === 'string' && value.trim() && !privateText(value)
  ? value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,' ').trim().slice(0,100) : fallback;

// Match product vocabulary to fixed review procedures, never execute project text.
const patterns = [
  [/\b(conflict\w*|concurrent|overwrit\w*|stale|revision\w*|two tabs)\b/i,'Concurrent edits',
    'Open the same revision twice. Save different edits in each copy and verify that the later save cannot silently overwrite newer work. Repeat in reverse order.'],
  [/\b(loot|inventory|item\w*|platinum|merchant\w*|currenc\w*|treasure|reward\w*)\b/i,'Inventory and rewards',
    'Record balances and inventory before the operation. Test success, insufficient capacity or funds, and a repeated request. Reconcile every item and debit against the product rules.'],
  [/\b(permission\w*|access|role\w*|auth\w*|sign.in|log.?in)\b/i,'Permissions',
    'Use synthetic accounts with distinct roles. Compare permitted and denied actions and verify the denied case leaves protected state unchanged.'],
  [/\b(migrat\w*|schema|database|sql)\b/i,'Data migration',
    'Use a disposable database with representative rows. Compare row counts and key relationships before and after the change. Rehearse recovery with a copy.'],
  [/\b(queue\w*|rout\w*|deadline\w*|time.?out\w*|overdue|alert\w*)\b/i,'Routing and timing',
    'Use a fixed clock and sample requests just before, at and after the deadline. Check the assigned owner, emitted signals and duplicate delivery behavior.'],
  [/\b(save\w*|draft\w*|recover\w*|persist\w*|restor\w*)\b/i,'Data recovery',
    'Save a known value, reload and compare. Simulate an interrupted write in a fixture and verify which value survives recovery.']
];

function checksFor(slice,items,latest) {
  const checks = [];
  for (const id of new Set(slice.stories.flatMap(story => story.checks))) {
    const item = items.get(id);
    if (!item || item.stale || item.execution?.stale) continue;
    const row = latest.get(id);
    const local = item.digest && row?.digest === item.digest ? row.state : undefined;
    const verified = item.execution?.status;
    if (['Passed','Failed'].includes(verified)) checks.push({ id, source:'Independent', state:verified.toLowerCase() });
    if (['failed','passed','review'].includes(local)) checks.push({ id, source:'Local', state:local });
  }
  return checks;
}

// An activity is one sample regardless of how many reports or retries it contains.
// Only explicit feature or release links join activity to a release.
export function observe({snapshot, journal, lastRun, registry, config, now, repo, decisions=new Map()}) {
  const { product, items } = snapshot;
  const since = now - config.days * day;
  const recent = t => Number.isFinite(t) && t >= since && t <= now;
  const latest = new Map((config.checks && recent(lastRun?.at) ? lastRun.items : []).map(r => [r.id,r]));
  const criteria = new Map(items.map(r => [r.id,r]));
  const releases = new Map(product.releases.map(r => [r.id,r]));
  const features = new Map(product.features.map(f => [f.id,f]));
  const groups = new Map();
  const stats = { assignments:0, sessions:0, linked:0, runs:0, scopes:0, checks:0 };
  const sessions = new Set(), timeline = [], cards = [];
  const byScope = new Map(product.slices.map(s => [s.id,s]));
  for (const s of product.slices) {
    if (config.release && config.release !== s.release) continue;
    const checks = config.checks ? checksFor(s,criteria,latest) : [];
    const feature = features.get(s.feature);
    const ids = new Set(config.checks ? s.stories.flatMap(row => row.checks) : []);
    const registered = (registry?.skills || []).find(skill => skill.checks?.some(c => ids.has(c.id)));
    groups.set('slice/'+s.id,{ slice:s.id, release:s.release, name:safeLabel(feature.name,'Feature'),
      releaseName:safeLabel(releases.get(s.release).name,'Release'), checks, ids:[...ids],
      skill:safeLabel(registered?.name,''), outcome:config.checks ? s.result : undefined,
      delivery:config.checks ? s.delivery : undefined, work:[] });
    stats.scopes++;
    stats.checks += new Set(checks.map(c => c.id)).size;
  }
  for (const a of config.agents ? journal.activities : []) {
    if (a.review || !recent(a.at)) continue;
    if (a.source === 'runner') {
      if (!config.release && config.checks) stats.runs++;
      continue;
    }
    if (a.slice && !byScope.has(a.slice)) continue;
    if (a.release && !releases.has(a.release)) continue;
    if (config.release && (byScope.get(a.slice)?.release ?? a.release) !== config.release) continue;
    const label = safeLabel(a.title,'');
    if (!a.slice && !label) continue;
    const prefix = a.release ? 'release/'+a.release+'/' : '';
    const key = a.slice ? 'slice/'+a.slice : prefix+'task/'+fingerprint(label.toLowerCase());
    if (!groups.has(key)) groups.set(key,{name:label,checks:[],ids:[],work:[],release:a.release,
      releaseName:a.release ? safeLabel(releases.get(a.release).name,'Release') : 'Project-wide'});
    const session = fingerprint([a.harness,a.session]).slice(0,16);
    const row = { id:a.id, seq:a.seq, at:a.at, started:a.started, source:a.source, state:a.state, session,
      agent:safeLabel(a.agent,'Agent'), harness:safeLabel(a.harness,'Local tool') };
    groups.get(key).work.push(row);
    sessions.add(session);
    stats.assignments++;
    if (a.slice) stats.linked++;
    if (timeline.length < 50) timeline.push({ ...row, name:groups.get(key).name, slice:a.slice });
  }
  stats.sessions = sessions.size;
  for (const [key,g] of groups) {
    const { work, checks, ids, ...scope } = g;
    const feature = features.get(byScope.get(g.slice)?.feature);
    const goal = config.checks && feature?.outcome && !privateText(feature.outcome) ? feature.outcome : '';
    const terms = [g.name, ...ids.map(id => criteria.get(id)?.title), goal].join(' ');
    const [,focus,trial] = patterns.find(([pattern]) => pattern.test(terms)) || [
      null,'Acceptance checks','Confirm an acceptance target with the product owner. Try a valid example, then remove one prerequisite. Compare the observed behavior and side effects with the expected result.'
    ];
    const failed = checks.filter(c => c.state === 'failed');
    const trouble = work.filter(a => ['failed','review'].includes(a.state));
    const distinct = new Set(work.map(a => a.session)).size;
    const samples = work.length;
    const problemAgents = new Set(trouble.map(a => JSON.stringify([a.agent,a.harness])));
    const success = work.find(a => a.state === 'completed' &&
      /\b(review\w*|qa|tester\w*|audit\w*|verifi\w*)\b/i.test(a.agent.replace(/_/g,' ')) &&
      !problemAgents.has(JSON.stringify([a.agent,a.harness])));
    const recurring = distinct >= 2;
    const urgent = failed.length || trouble.length || g.delivery === 'blocked' || g.outcome === 'missed';
    const starter = !failed.length && !trouble.length && !recurring;
    const sortedChecks = checks.sort((a,b) => Number(b.state === 'failed')-Number(a.state === 'failed'));
    const add = (kind,reason,reuse='') => {
      const id = fingerprint([kind,key]).slice(0,24);
      const confidence = kind === 'outcome' ? 'Direct' : distinct >= 5 && trouble.length >= 2 ? 'High' :
        recurring || failed.some(c => c.source === 'Independent') ? 'Moderate' : 'Early';
      const event = decisions.get(id);
      const impactSince = adoption => {
        const fresh = work.filter(row => row.started > adoption.at && ['completed','failed'].includes(row.state));
        return { at:adoption.at, total:adoption.total, failures:adoption.failures, subsequent:fresh.length,
          failed:fresh.filter(row => row.state === 'failed').length };
      };
      const impact = event?.action === 'adopt' && event.context === fingerprint([key,g.name,g.releaseName,repo])
        ? impactSince(event) : undefined;
      cards.push({ ...scope,goal,impact,impactSince,reviewCount:work.filter(row=>row.state==='review').length, id, kind, reason, reuse, confidence, samples, distinct, urgent:!!urgent,focus,trial,
        context:fingerprint([key,g.name,g.releaseName,repo]),
        starter:kind !== 'outcome' && starter,
        checks:sortedChecks.slice(0,12), checkCount:checks.length, criteria:[...new Set([...failed.map(c => c.id),...ids])].slice(0,12), criterionCount:ids.length, evidence:work.slice(0,12),
        total:work.filter(a => ['failed','completed'].includes(a.state)).length,
        failures:work.filter(a => a.state === 'failed').length,
        signature:fingerprint([kind,key,g.name,g.releaseName,ids.map(id => [id,criteria.get(id)?.title]),reuse,repo,focus,trial]) });
    };
    // A single failure warrants an early suggestion, never a performance claim.
    if (!starter || (config.checks && (ids.length || goal)) || work.length && ['agent','skill'].some(kind =>
      decisions.get(fingerprint([kind,key]).slice(0,24))?.action === 'adopt')) {
      const needsTarget = starter && !ids.length;
      add('skill',needsTarget ? 'Start with the feature outcome. Agree on an observable check and a failing example before building.' : starter ? 'Start with the acceptance criteria. Turn them into a repeatable verification checklist.' : failed.length ? 'A linked check failed. Capture the reproduction steps and a regression check.' :
        trouble.length ? 'An assignment failed or needs review. Document a repeatable check before the next attempt.' :
        'Multiple sessions worked on the same scope. Capture the repeatable steps once.',g.skill);
      add('agent',needsTarget ? 'Ask a reviewer to identify an edge case and propose acceptance criteria for this feature.' : starter ? 'Plan an independent review of the criteria before shipping the first change.' : failed.length || trouble.length ?
        'Have a separate reviewer reproduce the issue and report evidence before release.' :
        'Use one reviewer to compare the results of separate sessions against the same criteria.',
        success ? success.agent + ' · ' + success.harness : '');
    }
    if (config.checks && g.delivery === 'built' && ['unknown','missed','review'].includes(g.outcome))
      add('outcome',g.outcome === 'unknown' ? 'Built work has no measured outcome yet. Record an observation or schedule a review.' :
        'The recorded outcome needs attention. Review the measure and decide what to change.');
  }
  cards.sort((a,b) => Number(b.urgent)-Number(a.urgent) || b.distinct-a.distinct || b.samples-a.samples);
  return { stats,cards,timeline };
}
