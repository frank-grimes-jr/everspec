import { randomUUID } from 'node:crypto';
import { InputError } from './github.mjs';
import { selectScope } from './reports.mjs';

export const editActions = ['release.create','release.update','release.delete','release.ship',
  'feature.add','feature.update','feature.delete','story.add','story.update','story.delete',
  'criterion.add','criterion.link','criterion.unlink'];

function check(ok,message) { if (!ok) throw new InputError(message); }

// A small command edits a copy of the current plan. The same product validator
// and atomic save handle the resulting document from either client.
export function editProduct(body,snapshot) {
  check(body.revision===snapshot.revision,'The product changed. Refresh before editing.');
  const product=structuredClone(snapshot.product);
  const {action}=body;
  const result={revision:body.revision,product,additions:[],created:{}};
  const copy=(target,keys)=>{
    for (const key of keys.split(' ')) if (Object.hasOwn(body,key)) target[key]=body[key];
  };
  const release=product.releases.find(r=>r.id===body.release);
  if (action.startsWith('release.')) {
    if (action==='release.create') {
      result.created.release=randomUUID();
      product.releases.push({id:result.created.release,name:body.name,goal:body.goal || '',type:body.type ?? 'General'});
    } else {
      check(release,'Choose an existing release.');
      if (action==='release.update') copy(release,'name type goal');
      if (action==='release.ship') result.shipment={release:release.id,evidence:body.evidence};
      if (action==='release.delete') {
        check(!product.slices.some(s=>s.release===release.id),'Move or remove the features first.');
        product.releases.splice(product.releases.indexOf(release),1);
      }
    }
    return result;
  }
  let scope, feature=product.features.find(f=>f.id===body.feature);
  if (action==='feature.add') {
    check(release,'Choose an existing release.');
    if (body.feature) check(feature,'Unknown feature.');
    else {
      feature={id:randomUUID(),name:body.name,audience:body.audience,outcome:body.outcome};
      product.features.push(feature);
    }
    scope={id:randomUUID(),feature:feature.id,release:release.id,priority:'Normal',delivery:'planned',
      dependencies:[],paths:[],stories:[],deferred:'',metric:'',evidence:'',result:'unknown'};
    result.created={feature:feature.id,slice:scope.id};
    product.slices.push(scope);
  } else {
    scope=selectScope(product,body);
    check(scope,'Choose a feature or slice.');
    feature=product.features.find(f=>f.id===scope.feature);
  }
  if (action==='feature.delete') {
    product.slices.splice(product.slices.indexOf(scope),1);
    if (!product.slices.some(s=>s.feature===scope.feature)) {
      check(!product.slices.some(s=>s.dependencies.includes(feature.id)),'Remove dependent links first.');
      product.features.splice(product.features.indexOf(feature),1);
    }
  } else if (action.startsWith('feature.')) {
    if (action==='feature.update') {
      copy(feature,'name audience outcome');
      if (body.moveTo) scope.release=body.moveTo;
    }
    copy(scope,'scope priority deferred metric evidence result delivery dependencies paths quality');
  } else if (action==='story.add') {
    result.created.story=randomUUID();
    scope.stories.push({id:result.created.story,title:body.title,checks:body.checks ?? []});
  } else {
    const story=scope.stories.find(s=>s.id===body.story);
    check(story,'Choose an existing story in this feature.');
    if (action==='story.delete') scope.stories.splice(scope.stories.indexOf(story),1);
    if (action==='story.update') copy(story,'title checks');
    if (action==='criterion.add') {
      result.created.criterion='P-'+randomUUID();
      result.additions.push({id:result.created.criterion,title:body.title,targets:body.targets ?? []});
      story.checks.push(result.created.criterion);
    }
    if (action==='criterion.link') {
      check(!story.checks.includes(body.criterion),'Criterion already linked.');
      story.checks.push(body.criterion);
    }
    if (action==='criterion.unlink') {
      check(story.checks.includes(body.criterion),'Criterion is not linked to this story.');
      story.checks.splice(story.checks.indexOf(body.criterion),1);
    }
  }
  return result;
}

export function protectLinks(prior,next,activities) {
  for (const release of prior.releases) {
    if (!next.releases.some(r=>r.id===release.id))
      check(!release.shipment && !activities.some(a=>a.release===release.id),
        'Keep this release linked to its shipment or assignment history.');
  }
  for (const old of prior.slices) {
    const scope=next.slices.find(s=>s.id===old.id);
    const moved=!scope || old.release!==scope.release || old.feature!==scope.feature;
    if (moved) check(!activities.some(a=>a.slice===old.id),
      'Keep this feature in its release to preserve assignment history.');
    if (!scope) continue;
    const changed=moved || old.scope!==scope.scope;
    if ((changed || JSON.stringify(scope.stories)!==JSON.stringify(old.stories)) &&
        old.delivery==='built' && scope.delivery==='built') scope.delivery='building';
    const prev=prior.features.find(f=>f.id===old.feature);
    const current=next.features.find(f=>f.id===scope.feature);
    if (changed || (old.metric!==scope.metric && old.evidence===scope.evidence) || prev.audience!==current.audience || prev.outcome!==current.outcome)
      scope.result='unknown';
  }
}
