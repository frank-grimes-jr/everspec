// Inspection reads the installed files as data. No project or alternate checkout code runs here.
import fs from 'node:fs';
import {createHash} from 'node:crypto';

export const styles = ['console','product','fleet','intelligence','workspace'].map(name=>name+'.css');
export const scripts = ['console','navigation','delivery','product','agent-index','fleet','agent-center','agent-links',
  'intelligence','quality','roadmap','architecture','lifecycle','workspace','updates'].map(name=>name+'.js');
const digest = text=>createHash('sha256').update(text).digest('hex');

export function viewerFiles(directory) {
  const cache = new Map();
  function read(name,force) {
    const file = new URL(name,directory);
    const stat = fs.lstatSync(file,{bigint:true});
    if (!stat.isFile() || !stat.size) throw Error('Incomplete viewer source');
    const key = [stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join('/');
    if (force || cache.get(name)?.key!==key) {
      const text = fs.readFileSync(file,'utf8');
      cache.set(name,{key,text,hash:digest(text)});
    }
    return cache.get(name);
  }
  function scan(force) {
    const service = fs.readdirSync(directory).filter(n=>/^[a-z0-9-]+\.mjs$/.test(n)).sort()
      .concat('capabilities.json', ['serve','improvements','page-safety'].map(n=>'../../skills/everspec/assets/'+n+'.mjs'),
        '../../skills/everspec/scripts/lib/render.mjs','../../skills/everspec/scripts/lib/version.mjs','../../skills/everspec/assets/viewer.html',
        '../../skills/everspec/assets/graph-query.js','../../skills/everspec/assets/ui/45-build.js');
    const version = files=>digest(files.map(n=>n+':'+read(n,force).hash).join('\n'));
    return {ui:version(scripts),style:version(styles),service:version(service)};
  }

  return {cache,scan};
}

export const buildId = version => digest(JSON.stringify(version)).slice(0,20);
export function capabilities(directory) {
  const {features,operations} = JSON.parse(fs.readFileSync(new URL('capabilities.json',directory),'utf8'));
  return { build:buildId(viewerFiles(directory).scan(true)), features,
    commands:['status','capabilities','init','open',...Object.keys(operations)],
    input:Object.fromEntries(Object.entries(operations).filter(([,op])=>op[1]).map(([name,op])=>[name,op[1]])) };
}
