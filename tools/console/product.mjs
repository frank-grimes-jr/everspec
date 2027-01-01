import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { maskSecrets } from '../../skills/everspec/scripts/lib/health.mjs';
import { projectReader } from '../../skills/everspec/scripts/lib/documentation.mjs';
import { requirementCoverage } from '../../skills/everspec/scripts/lib/requirements.mjs';
import { InputError } from './github.mjs';
import { qualitySettings } from './quality.mjs';
import { agentPhases } from './fleet.mjs';
import { privateText } from './private-text.mjs';
import { isDeepStrictEqual } from 'node:util';

const manifest = '.everspec/requirements.json';
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
function check(ok, message = 'Check the product map and its links.') {
  if (!ok) throw new InputError(message);
}
function field(value, limit = 500, optional = false) {
  check(typeof value === 'string' && value.length <= limit && (optional || value.trim()) &&
    !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value) && maskSecrets(value) === value,
    'Use plain text without credentials. Keep names under 100 characters and descriptions under 500.');
  return value.trim();
}
function choice(value, options) {
  check(options.includes(value));
  return value;
}
function distinct(list, allowed) {
  check(Array.isArray(list) && new Set(list).size === list.length && list.every(id => allowed.has(id)));
  return list;
}
function entries(list, fn) {
  check(Array.isArray(list) && list.length <= 500);
  const seen = new Set();
  return list.map(item => {
    check(typeof item?.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id) && !seen.has(item.id));
    seen.add(item.id);
    return { id:item.id, ...fn(item) };
  });
}
export const releaseTypes = Object.freeze(['General','MVP','Enhancement','Maintenance','Modernization','Hotfix']);
// Only named filters and navigation preferences belong in local console settings.
export function workspaceFor(input) {
  const id = value => {
    check(typeof value === 'string' && /^[a-zA-Z0-9_-]{0,64}$/.test(value));
    return value;
  };
  check(Array.isArray(input?.views) && input.views.length <= 30, 'Keep up to 30 saved views.');
  const views = input.views.map(v => ({
    name:field(v?.name,100), query:field(v.query,100,true), release:id(v.release),
    attention:!!v.attention, status:choice(v.status,['','High','failed','blocked','unknown','dependencies','review']),
    sort:choice(v.sort,['priority','name','release','state']), reverse:!!v.reverse,
    mode:choice(v.mode,['map','list'])
  }));
  const prefs = { release:id(input.release), expanded:entries(input.expanded,v=>({open:!!v.open})), views };
  if (input.agents!==undefined) {
    const agent = input.agents;
    check(Array.isArray(agent?.views) && agent.views.length<=30,'Keep up to 30 saved agent views.');
    check(Array.isArray(agent.archived) && agent.archived.length<=10000 &&
      agent.archived.every(seq=>Number.isSafeInteger(seq) && seq>0),'Check the archive selection.');
    const text = (s,optional=true)=>{
      const value = field(s,100,optional);
      check(!privateText(value),'Keep credentials out of saved filters.');
      return value;
    };
    prefs.agents = {
      minutes:choice(agent.minutes,[0,15,30,60,120,240]),
      archived:[...new Set(agent.archived)],
      views:agent.views.map(v=>({
        name:text(v?.name,false), query:text(v.query), harness:text(v.harness), scope:id(v.scope),
        release:v.release==='*'?'*':id(v.release), attention:!!v.attention,
        phase:choice(v.phase,['','Unassigned',...agentPhases]),
        mode:choice(v.mode,['release','agent','board','events']),
        state:choice(v.state,['','queued','running','review','paused','completed','failed','cancelled']),
        range:choice(v.range,['all','current','finished','archived'])
      }))
    };
  }
  return prefs;
}

// Merge only fields changed by this tab, against the latest value under the
// settings lease. Legacy snapshots cannot implicitly delete named views.
export function mergeWorkspace(current,base,input) {
  const next=workspaceFor(input);
  if (!current) return next;
  const prior=base && workspaceFor(base);
  function merge(saved,old,proposed) {
    const result={...saved};
    for (const [key,value] of Object.entries(proposed)) {
      if (key==='agents') {
        result.agents=saved.agents ? merge(saved.agents,old?.agents,value) : value;
      } else if (key==='views' || key==='expanded') {
        const id=item=>key==='views'?item.name:item.id;
        const table=new Map((saved[key] || []).map(item=>[id(item),item]));
        const original=new Map((old?.[key] || []).map(item=>[id(item),item]));
        const edits=new Map(value.map(item=>[id(item),item]));
        for (const name of new Set([...original.keys(),...edits.keys()])) {
          const before=original.get(name), after=edits.get(name), latest=table.get(name);
          if (isDeepStrictEqual(before,after) || isDeepStrictEqual(latest,after)) continue;
          check(isDeepStrictEqual(before,latest),'This view changed in another window. Reload and retry.');
          if (after) table.set(name,after);
          else table.delete(name);
        }
        result[key]=[...table.values()];
      } else if (!old || !isDeepStrictEqual(old[key],value)) {
        check(!old || saved[key]===undefined || isDeepStrictEqual(saved[key],old[key]) ||
          isDeepStrictEqual(saved[key],value),'This preference changed in another window. Reload and retry.');
        result[key]=value;
      }
    }
    return result;
  }
  return workspaceFor(merge(current,prior,next));
}

// A shipment is a human observation about a specific scope. Updating outcomes
// or running checks must not rewrite what was shipped.
function scopeDigest(product,release,items) {
  const slices = product.slices.filter(s=>s.release===release.id);
  return digest([release.name,release.goal,slices.map(s=>[
    product.features.find(f=>f.id===s.feature),s.scope,s.deferred,s.paths,s.dependencies,s.stories,
    s.stories.flatMap(story=>story.checks.map(id=>items.find(r=>r.id===id)?.digest))
  ])]);
}
function shipment(record) {
  check(typeof record?.scope==='string' && /^[a-f0-9]{64}$/.test(record.scope));
  return { evidence:field(record.evidence), scope:record.scope };
}
function releaseType(type) {
  check(releaseTypes.includes(type), 'Choose a supported release type.');
  return type;
}
export function initialProduct(vision, name = '', type = 'General') {
  return { vision:field(vision, 500, true), releases:[{ id:'first', name:field(name || 'First release', 100), type:releaseType(type), goal:'' }],
    features:[], slices:[] };
}
export function productFor(input, requirements) {
  const ids = new Set(requirements.map(r => r.id));
  // Before release types existed, every stored release was displayed as an MVP.
  const releases = entries(input?.releases, r => ({
    ...(r.shipment === undefined ? {} : {shipment:shipment(r.shipment)}),
    name:field(r.name,100), type:releaseType(r.type === undefined ? 'MVP' : r.type), goal:field(r.goal,500,true)
  }));
  check(releases.length);
  const features = entries(input.features, f => ({
    name:field(f.name,100), audience:field(f.audience), outcome:field(f.outcome),
  }));
  const releaseIds = new Set(releases.map(r => r.id)), featureIds = new Set(features.map(f => f.id));
  const pairs = new Set();
  const slices = entries(input.slices, s => {
    const key = s.feature + '/' + s.release;
    check(releaseIds.has(s.release) && featureIds.has(s.feature) && !pairs.has(key), 'Use each feature once per release.');
    pairs.add(key);
    const dependencies = distinct(s.dependencies, featureIds);
    check(!dependencies.includes(s.feature));
    const stories = entries(s.stories, story => ({ title:field(story.title), checks:distinct(story.checks, ids) }));
    const metric = field(s.metric,500,true), evidence = field(s.evidence,500,true);
    const paths = s.paths ?? [];
    check(Array.isArray(paths) && paths.length <= 50 && paths.every(p => field(p) === p &&
      !/[\\:?#]/.test(p) && p.split('/').every(part => part && part !== '..' && part !== '.')),
      'Use up to 50 repository-relative file or directory paths, with forward slashes.');
    check(s.result === 'unknown' || (metric && evidence), 'Add a success measure and an observation before assessing the outcome.');
    return { feature:s.feature, release:s.release, scope:field(s.scope), deferred:field(s.deferred,500,true),
      ...(s.quality === undefined ? {} : { quality:qualitySettings(s.quality) }),
      metric, evidence, stories, dependencies, paths:[...new Set(paths)], priority:choice(s.priority,['High','Normal','Low']),
      delivery:choice(s.delivery,['planned','building','built','blocked']),
      result:choice(s.result,['unknown','met','missed','review']) };
  });
  check(features.every(f => slices.some(s => s.feature === f.id)));
  return { vision:field(input.vision,500,true), releases, features, slices };
}

// Keep trace links and criteria in one atomic write. Never replace imported evidence with a UI draft.
export function readProduct(root, graph) {
  const data = projectReader(root, manifest).manifest();
  const report = requirementCoverage(root, graph);
  check(report && !report.errors.length, 'Review the setup errors in Coverage before editing the product map.');
  const product = data.product ? productFor(data.product, data.requirements) :
    initialProduct((graph.project.summary || '').replace(/\s+/g,' ').slice(0,500));
  // Preserve verifier results only while their inputs still match the rebuilt map.
  const previous = new Map((graph.requirements?.items || []).map(r => [r.id,r]));
  const items = report.items.map(r => {
    const old = previous.get(r.id);
    return old?.execution && old.digest && old.digest === r.digest && !r.stale ? old : r;
  });
  const changedShipments = product.releases.filter(r=>r.shipment && r.shipment.scope!==scopeDigest(product,r,items)).map(r=>r.id);
  return { product, revision:digest(data), items, releaseTypes, changedShipments };
}
export function saveProduct(root, graph, body, beforeWrite) {
  const data = projectReader(root, manifest).manifest();
  check(digest(data) === body.revision, 'This project changed in another window. Refresh before saving your changes.');
  const targets = new Set([...graph.nodes.map(n => 'n:' + n.id), ...(graph.infrastructure?.resources || []).map(r => r.id)]);
  const ids = new Set(data.requirements.map(r => r.id));
  const added = entries(body.additions || [], r => {
    check(/^P-[a-f0-9-]{36}$/.test(r.id) && !ids.has(r.id));
    check(typeof r.title === 'string' && r.title.trim().length, 'Enter a criterion.');
    const links = distinct(r.targets, targets);
    check(links.length <= 50);
    return { title:field(r.title), targets:links };
  });
  data.requirements.push(...added);
  // A tab opened before the upgrade may send a plan without types.
  const previous = new Map((data.product?.releases || []).map(r => [r.id,r.type]));
  for (const s of Array.isArray(body.product?.slices) ? body.product.slices : []) {
    const prior = data.product?.slices?.find(old=>old.id===s?.id);
    if (prior?.quality && s.quality===undefined) s.quality = prior.quality;
  }
  if (Array.isArray(body.product?.releases)) for (const r of body.product.releases) {
    if (r && r.type === undefined && previous.get(r.id)) r.type = previous.get(r.id);
  }
  const projectPrior = new Map((data.product?.releases || []).map(r=>[r.id,r.shipment]));
  data.product = productFor(body.product, data.requirements);
  beforeWrite?.(data.product);
  for (const r of data.product.releases) {
    const recorded = projectPrior.get(r.id);
    if (recorded) r.shipment = shipment(recorded);
    else delete r.shipment;
  }
  if (body.shipment) {
    const r = data.product.releases.find(r=>r.id===body.shipment.release);
    check(r && data.product.slices.some(s=>s.release===r.id) && !added.length);
    if (body.shipment.evidence === '') delete r.shipment;
    else r.shipment = { evidence:field(body.shipment.evidence), scope:scopeDigest(data.product,r,requirementCoverage(root,graph).items) };
  }
  const linked = new Set(data.product.slices.flatMap(s => s.stories.flatMap(story => story.checks)));
  check(added.every(r => linked.has(r.id)));
  const bytes = JSON.stringify(data);
  check(data.requirements.length <= 500 && Buffer.byteLength(bytes) <= 256 * 1024, 'This map supports 500 criteria and 256 KiB total.');
  const file = path.join(root, manifest), tmp = file + '.' + randomUUID();
  fs.writeFileSync(tmp, bytes, { flag:'wx', mode:0o600 });
  try { fs.renameSync(tmp,file); } finally { fs.rmSync(tmp,{force:true}); }
  return readProduct(root, graph);
}

export function demoProduct(graph) {
  const product = initialProduct('Help writers recover their work and keep both edits when drafts conflict.', 'Reliable drafts');
  const items = graph.requirements.items;
  for (const r of items) {
    const name = { 'DR-1':'Restore a draft', 'DR-3':'Resolve conflicting edits', 'DR-4':'Manual recovery' }[r.id] || r.title;
    product.features.push({ id:r.id, name, audience:'Writers', outcome:r.title });
    product.slices.push({ id:r.id, feature:r.id, release:'first', scope:r.title, priority:'Normal', delivery:'built',
      dependencies:[], metric:'', evidence:'', result:'unknown', deferred:'', stories:[{ id:r.id, title:name, checks:[r.id] }] });
  }
  return { product, items, releaseTypes };
}
