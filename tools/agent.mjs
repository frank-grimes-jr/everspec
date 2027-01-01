// Local adapter protocol. Read one JSON message on stdin, write one receipt on stdout.
import fs from 'node:fs';
import path from 'node:path';
import { reviewRequest } from './console/review.mjs';
import { qualityDesk, qualityRequest } from './console/quality.mjs';
import { fleet } from './console/fleet.mjs';
import { InputError } from './console/github.mjs';
import { readProduct } from './console/product.mjs';

try {
  if (!process.argv[2]) throw new InputError('Specify the launcher project directory.');
  const root = path.resolve(process.argv[2]);
  const journal = fleet(path.join(root,'.everspec'));
  let raw = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    raw += chunk;
    if (raw.length > 16384) throw new InputError('Message too large.');
  }
  const message = JSON.parse(raw);
  const { action, id } = message;
  if (!['assign','claim','status','report'].includes(action)) throw new InputError('Expected assign, claim, status or report.');
  if (action === 'assign' && (message.slice || message.release)) {
    const graph = JSON.parse(fs.readFileSync(path.join(root,'everspec/graph.json'),'utf8'));
    const { product } = readProduct(root,graph);
    const slice = product.slices.find(s => s.id === message.slice);
    if (message.slice && !slice) throw new InputError('Unknown feature scope.');
    if (message.release && !product.releases.some(r=>r.id===message.release)) throw new InputError('Unknown release.');
    if (slice) message.outcome = product.features.find(f => f.id === slice.feature).outcome;
  }
  if (action==='claim') {
    const current = journal();
    const queued = current.activities.find(a=>a.id===id && a.quality);
    if (queued) {
      const file = path.join(root,'.everspec','console.json');
      const stat = fs.lstatSync(file,{throwIfNoEntry:false});
      if (stat && (!stat.isFile() || stat.size>1024*1024)) throw new InputError('Check the local validation settings.');
      const lastRun = stat && JSON.parse(fs.readFileSync(file,'utf8')).lastRun;
      const graph = JSON.parse(fs.readFileSync(path.join(root,'everspec/graph.json'),'utf8'));
      qualityDesk({action:'readQuality',id,seq:message.seq},readProduct(root,graph),()=>current,lastRun);
      message.head=current.head;
    }
  }
  const { activities } = journal(action === 'status' ? undefined : message, 'adapter');
  const item = action === 'status' ? activities.find(a => a.id === id) : activities[0];
  if (item?.source !== 'adapter') throw new InputError('Unknown adapter activity.');
  console.log(JSON.stringify({ id:item.id, seq:item.seq, state:item.state, request:item.request ?? null,
    ...(action === 'claim' && item.quality ? {prompt:qualityRequest(item.quality)} : {}),
    ...(action === 'claim' && item.review ? {prompt:reviewRequest(item.review)} : {}) }));
} catch (err) {
  console.error(err instanceof InputError ? err.message : 'Check the project folder and JSON input.');
  process.exitCode = 1;
}
