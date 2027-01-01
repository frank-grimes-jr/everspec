// Workspace setup is an explicit operation. Never replace an authored map or a requirements file.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectProject } from '../../skills/everspec/scripts/lib/discovery.mjs';
import { readJsonFile } from '../../skills/everspec/scripts/lib/common.mjs';
import { InputError } from './github.mjs';
import { readProduct } from './product.mjs';
import { protectRuntime } from './privacy.mjs';

const scripts = fileURLToPath(new URL('../../skills/everspec/scripts/',import.meta.url));
export function run(script, root, ...flags) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(scripts,script), root, ...flags],
      { windowsHide:true, stdio:['ignore','ignore','inherit'] });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new InputError(
      script + ' failed. Check repository access and the mapping report.')));
  });
}

function starter(root,scan) {
  const name = path.basename(root);
  const category = scan.files.some(f=>f.category==='code') ? 'code' : scan.files[0]?.category;
  const files = scan.files.filter(f=>f.category===category);
  const groups = new Map();
  for (const {path:file} of files) {
    const dir = file.split('/')[0];
    if (dir!==file && /^[\w.-]{1,80}$/.test(dir)) groups.set(dir,(groups.get(dir)||0)+1);
  }
  const nodes = [...groups].sort((a,b)=>b[1]-a[1]).slice(0,30).map(([dir,count],i)=>({
    id:'folder-'+(i+1), label:dir, kind:'library', paths:[dir+'/**'], summary:count+' files in '+dir
  }));
  nodes.push({id:'repository',label:name,kind:'service',paths:['**'],summary:'Repository files'});
  return {project:{name, summary:'Initial map grouped by folder.'}, include:[category], nodes};
}

export function projectGraph(root) {
  const graph = readJsonFile(path.join(root,'everspec','graph.json'));
  if (!graph?.project?.name || !graph.meta || !Array.isArray(graph.nodes) || !Array.isArray(graph.files))
    throw new InputError('Map data is incomplete. Rebuild the map first.');
  return graph;
}

export async function initialize(root) {
  const before = inspectProject(root);
  if (before.state==='ready') {
    protectRuntime(root,true);
    return before;
  }
  if (!before.canInitialize) throw new InputError(before.next);
  if (!before.graph) {
    // Build in a private, initially empty directory. A failed scan leaves no partial map.
    const temp = fs.mkdtempSync(path.join(root,'.everspec-init-'));
    try {
      const scan = path.join(temp,'.cache','scan.json');
      await run('scan.mjs',root,'--unattended','--out',scan);
      const arch = starter(root,readJsonFile(scan));
      fs.writeFileSync(path.join(temp,'architecture.json'),JSON.stringify(arch,null,2)+'\n',{flag:'wx'});
      await run('build.mjs',root,'--unattended','--agent','none','--out',temp);
      const target = path.join(root,'everspec');
      if (fs.existsSync(target)) {
        if (!fs.lstatSync(target).isDirectory() || fs.readdirSync(target).length)
          throw new InputError('The map folder changed. Check project status and retry.');
        fs.rmdirSync(target);
      }
      fs.renameSync(temp,target);
    } finally { fs.rmSync(temp,{recursive:true,force:true}); }
  }
  const graph = projectGraph(root);
  if (!before.manifest) {
    const folder = path.join(root,'.everspec');
    fs.mkdirSync(folder,{recursive:true,mode:0o700});
    if (!fs.lstatSync(folder).isDirectory()) throw new InputError('Check the .everspec directory.');
    fs.writeFileSync(path.join(folder,'requirements.json'),'{\n  "version": 1,\n  "requirements": []\n}\n',{flag:'wx'});
  }
  protectRuntime(root,true);
  readProduct(root,graph);
  return inspectProject(root);
}
