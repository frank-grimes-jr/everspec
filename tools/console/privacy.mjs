import fs from 'node:fs';
import path from 'node:path';
import { git } from '../../skills/everspec/scripts/lib/common.mjs';
import { InputError } from './github.mjs';

const exclusions=['console.json','console.json.*','agent-*','intelligence.*','*.lock','requirements.json.*'];
const samples=['console.json','console.json.tmp','agent-events/0000000001.json','agent-head.json',
  'agent-events/0000000001.jsonl','agent-compaction.json','agent-backup-sample/agent-head.json',
  'agent-staged-sample/0000000001.jsonl','agent-backup-sample/agent-events/0000000001.json',
  'agent-control.lock','agent-pending.json','agent-validation.json','agent-interrupted-sample.json',
  'intelligence.db','intelligence.db-shm','intelligence.db-wal','intelligence.json','settings.lock',
  'product.lock','scope.lock','requirements.json.tmp'].map(name=>'.everspec/'+name);

// Only explicit setup can extend an ignore file. An ignore pattern cannot
// protect an already tracked path. Never stage or untrack files for the user.
export function protectRuntime(root,setup=false) {
  const folder=path.join(root,'.everspec');
  const repo=fs.existsSync(path.join(root,'.git'));
  if (!repo && !setup) return;
  if (!fs.lstatSync(folder).isDirectory()) throw new InputError('Check the .everspec folder.');
  const ignore=path.join(folder,'.gitignore');
  const stat=fs.lstatSync(ignore,{throwIfNoEntry:false});
  if (stat && (!stat.isFile() || stat.nlink!==1 || stat.size>262144))
    throw new InputError('Check the local .everspec ignore file before collecting activity.');
  if (repo) {
    const tracked=git(root,['ls-files','-z','--','.everspec']);
    if (tracked===null) throw new InputError('Could not verify Git exclusions for local project data.');
    if (tracked.split('\0').some(name=>/^\.everspec\/(agent-|console\.json(?:\.|$)|intelligence\.|requirements\.json\.|[^/]+\.lock$)/.test(name)))
      throw new InputError('Git tracks private Everspec runtime files. Review tracked paths and remove them from the index before collecting activity.');
    if (protectedPaths(root)) return;
  }
  if (setup) {
    if (!repo && stat) return;
    fs.writeFileSync(ignore,(stat?'\n':'')+exclusions.join('\n')+'\n',{flag:stat?'a':'wx',mode:0o600});
    if (!repo || protectedPaths(root)) return;
  }
  throw new InputError('Private Everspec files could be included in Git. Review local ignore rules and run everspec init to add exclusions.');
}

function protectedPaths(root) {
  const ignored=git(root,['check-ignore','--',...samples]);
  const covered=new Set(ignored?.split('\n'));
  return samples.every(file=>covered.has(file));
}
