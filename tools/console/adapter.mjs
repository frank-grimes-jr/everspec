// Shared harness adapter. Source checks are enforced in the journal.
import { protectRuntime } from './privacy.mjs';
import { observer } from './observer.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { reviewRequest } from './review.mjs';
import { qualityDesk, qualityRequest } from './quality.mjs';
import { fleet } from './fleet.mjs';
import { InputError } from './github.mjs';
import { readProduct } from './product.mjs';
import { readJsonFile } from '../../skills/everspec/scripts/lib/common.mjs';

export function adapter(root, message) {
  protectRuntime(root);
  const journal = fleet(path.join(root,'.everspec'));
  const run=()=>execute(root,message,journal);
  return message.action==='claim' || message.action==='assign' && (message.slice || message.release)
    ? journal.withScope(run) : run();
}
function execute(root,message,journal) {
  const { action, id } = message;
  if (!['assign','claim','status','report'].includes(action)) throw new InputError('Expected assign, claim, status or report.');
  if (action === 'assign' && (message.slice || message.release)) {
    const graph = readJsonFile(path.join(root,'everspec/graph.json'));
    const { product,revision } = readProduct(root,graph);
    if (message.revision && revision!==message.revision) throw new InputError('Product changed. Refresh before assigning work.');
    const slice = product.slices.find(s => s.id === message.slice);
    if (message.slice && !slice) throw new InputError('Unknown feature scope.');
    if (message.release && !product.releases.some(r=>r.id===message.release)) throw new InputError('Unknown release.');
    if (slice) message.outcome = product.features.find(f => f.id === slice.feature).outcome;
  }
  if (action==='claim') {
    const current = journal();
    const queued = current.activities.find(a=>a.id===id && (a.quality || a.review));
    // A legacy journal-only installation has no product graph to re-evaluate.
    if (queued && (queued.quality || fs.existsSync(path.join(root,'everspec/graph.json')))) {
      const file = path.join(root,'.everspec','console.json');
      const stat = fs.lstatSync(file,{throwIfNoEntry:false});
      if (stat && (!stat.isFile() || stat.size>1024*1024)) throw new InputError('Check the local validation settings.');
      const {repo,lastRun} = stat ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
      const graph = readJsonFile(path.join(root,'everspec/graph.json'));
      const snapshot=readProduct(root,graph);
      if (queued.quality) qualityDesk({action:'readQuality',id,seq:message.seq},snapshot,()=>current,lastRun);
      else observer(path.join(root,'.everspec'),()=>current)({action:'readReview',id,seq:message.seq},
        ()=>({snapshot,repo,lastRun,registry:graph.requirements?.skillUpdates}));
      message.head=current.head;
    }
  }
  const { activities } = journal(action === 'status' ? undefined : message, 'adapter');
  const item = action === 'status' ? activities.find(a => a.id === id) : activities[0];
  if (item?.source !== 'adapter') throw new InputError('Unknown adapter activity.');
  return { id:item.id, seq:item.seq, state:item.state, request:item.request ?? null,
    ...(action === 'claim' && item.quality ? {prompt:qualityRequest(item.quality)} : {}),
    ...(action === 'claim' && item.review ? {prompt:reviewRequest(item.review)} : {}) };
}
