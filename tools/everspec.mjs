#!/usr/bin/env node
// The discovery and portable paths also run on Node 18. Only load the project service on Node 24+.
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { operations, parameters, help, helpText } from './console/commands.mjs';
import { printJson } from '../skills/everspec/scripts/lib/common.mjs';
import { discover, findRoot, headless, installation, installedHere } from '../skills/everspec/scripts/lib/discovery.mjs';

const argv = process.argv.slice(2);
const json = argv.includes('--json');
const schema = 'everspec/cli@1';
const flags = ['--json','--headless','--unattended','--no-open','--standalone','--init','--stdin','--help','--schema','--examples','--example','--follow','--stream'];
const options = new Set();
const positional = [];
const values=new Map();
let command, root, topic;
let projects=path.join(installedHere,'.everspec-projects');

function parse() {
  let input;
  for (let i=0;i<argv.length;i++) {
    const arg = argv[i];
    if (arg==='--root') {
      input = argv[++i];
      if (!input || input.startsWith('--')) throw Error('Supply a folder after --root.');
    } else if (flags.includes(arg)) options.add(arg);
    else if (arg.startsWith('--')) {
      const key=arg.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
      const value=argv[++i];
      if (value===undefined || value.startsWith('--')) throw Error('Supply a value for '+arg+'.');
      if (key==='projectsDir') projects=path.resolve(value);
      else {
        if (values.has(key)) throw Error('Duplicate option '+arg+'.');
        values.set(key,value);
      }
    }
    else if (arg.startsWith('-')) throw Error('Unknown option. See everspec --help.');
    else positional.push(arg);
  }
  const assisting=positional[0]==='help' || ['--help','--schema','--example','--examples'].some(flag=>options.has(flag));
  if (positional[0]==='help') positional.shift();
  command=positional.shift();
  if (positional.length && Object.hasOwn(operations,command+'.'+positional[0])) command+='.'+positional.shift();
  if (assisting) { topic=command; command='help'; return; }
  command ||= 'status';
  if (!Object.hasOwn(operations,command) && (values.size || options.has('--stdin'))) throw Error('Unknown option. See everspec --help.');
  if (options.has('--follow') && command!=='validation.watch' || options.has('--stream') && command!=='validate')
    throw Error('Use --follow with validation.watch or --stream with validate.');
  if (positional.length > (input ? 0 : 1)) throw Error('Expected one project folder.');
  if (options.has('--unattended') || options.has('--headless')) process.env.EVERSPEC_UNATTENDED='1';
  if (command!=='open' && ['--init','--no-open','--standalone'].some(flag=>options.has(flag)))
    throw Error('Use launch options with open.');
  return input || positional[0];
}

async function input(limit) {
  if (!options.has('--stdin')) return {};
  let bytes=0, raw='';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    bytes+=Buffer.byteLength(chunk);
    if (bytes>limit) throw Error('Input too large.');
    raw+=chunk;
  }
  let body;
  try { body=JSON.parse(raw); } catch {}
  if (!body || typeof body!=='object' || Array.isArray(body)) throw Error('Expected one JSON object on stdin.');
  return body;
}

function launch(setup) {
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[path.join(installedHere,'tools/start.mjs'),setup?'--setup':'--repository',root,
      '--projects-dir',projects,'--no-open','--background','--port','0'],
      {cwd:installedHere,detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
    const timeout=setTimeout(()=>{child.kill(); reject(Error('Timed out opening the viewer.'));},30000);
    child.once('error',reject);
    child.once('exit',()=>{clearTimeout(timeout); reject(Error('The launcher stopped before opening the viewer.'));});
    child.once('message',message=>{
      clearTimeout(timeout);
      child.disconnect();
      child.unref();
      if (message.error) reject(Error(message.error));
      else resolve(message.url);
    });
  });
}

function portable() {
  return new Promise((resolve,reject)=>{
    const script=path.join(installedHere,'skills/everspec/scripts/open.mjs');
    const child=spawn(process.execPath,[script,root,'--standalone','--json',
      ...(options.has('--no-open')?['--no-open']:[])],{windowsHide:true,stdio:['ignore','pipe','inherit']});
    let output='';
    child.stdout.on('data',chunk=>{output+=chunk;});
    child.on('error',reject);
    child.on('close',code=>{
      try { if (!code) return resolve(JSON.parse(output)); } catch {}
      reject(Error('Could not open the portable map. Rebuild with the installed mapping tools.'));
    });
  });
}

function browser(url) {
  const [cmd,args] = process.platform==='win32' ? ['cmd',['/c','start','',url]] :
    process.platform==='darwin' ? ['open',[url]] : ['xdg-open',[url]];
  return new Promise(resolve=>{
    const child=spawn(cmd,args,{stdio:'ignore',detached:true,windowsHide:true});
    child.on('error',()=>resolve(false));
    child.on('spawn',()=>{child.unref();resolve(true);});
  });
}

async function execute() {
  const target=parse();
  const app=await installation(installedHere);
  if (command==='help') {
    const info=help(topic,app);
    if (options.has('--schema') && !topic) return {commands:Object.fromEntries(app.commands.map(k=>[k,help(k,app)]))};
    return {help:info,...(!topic?{app}:{})};
  }
  if (command==='capabilities') return {app};
  if (!app.commands.includes(command)) throw Error(app.reason || 'Unknown command. Run everspec capabilities --json.');
  const isAdapter=['agent.assign','agent.claim','agent.report','agent.status'].includes(command);
  let body;
  if (Object.hasOwn(operations,command)) {
    const limit=isAdapter?16384:1024*1024;
    body=parameters(command,values,await input(limit));
    if (Buffer.byteLength(JSON.stringify(body))>limit) throw Error('Input too large.');
    body.action=operations[command][0];
    if (body.action==='runner') body.request=command.split('.')[1];
  }
  if (command==='projects' || command==='project.create') {
    const {projectLibrary}=await import('./console/projects.mjs');
    const library=projectLibrary(projects);
    if (command==='projects') return {projects:library.list().map(p=>({...p,root:path.join(projects,p.id)}))};
    const id=await library.create(body);
    root=path.join(projects,id);
    return {project:library.project(id)};
  }
  root=findRoot(target);
  const status=await discover(root,app);
  if (command==='status' || (command==='open' && headless())) return {...status,
    ...(command==='open'?{mode:'headless',opened:false}: {})};
  if (command==='open' && (options.has('--standalone') || !app.available)) {
    if (!status.project.portable) throw Error((app.reason || '')+' Build a portable map first.');
    return {mode:'standalone',reason:app.reason,...await portable()};
  }

  const {initialize,projectGraph}=await import('./console/repository.mjs');
  if (command==='init' || options.has('--init')) {
    status.project=await initialize(root);
    if (command==='init') return {project:status.project};
  }
  const setup=command==='open' && status.project.canInitialize;
  if (!setup && status.project.state!=='ready') throw Error(status.project.canInitialize ?
    'Project setup required. Run everspec init for this folder with approval.' : status.project.next);
  if (command==='open') {
    const current=!setup && status.viewer?.mode==='full' ? status.viewer : null;
    const url=current?.url || await launch(setup);
    const opened=!options.has('--no-open') && !current?.tabs && await browser(url);
    return {mode:setup?'setup':'full',url,opened,reused:!!current,updateAvailable:current?.updateAvailable || false};
  }

  const {action}=body;
  if (isAdapter) {
    const {adapter}=await import('./console/adapter.mjs');
    return {result:adapter(root,body)};
  }
  if (action==='validate' && (!body.plan || !body.revision)) throw Error('Review and supply the current revision and an explicit validation plan.');
  const {projectService}=await import('./console/service.mjs');
  const events=[];
  const graph=projectGraph(root);
  const service=projectService(root);
  const control=new AbortController();
  const abort=()=>control.abort();
  const onEvent=event=>{
    events.push(event);
    if (options.has('--stream')) console.log(JSON.stringify({schema,command,event}));
  };
  if (action==='validate') for (const signal of ['SIGINT','SIGTERM']) process.once(signal,abort);
  let result;
  try { result=await service.dispatch(body,graph,{control,onEvent}); }
  finally { for (const signal of ['SIGINT','SIGTERM']) process.off(signal,abort); }
  if (options.has('--follow')) {
    const runId=result.id;
    while (result.active) {
      console.log(JSON.stringify({schema,command,result}));
      const previous=JSON.stringify(result);
      do {
        await delay(250);
        result=await service.dispatch(body,graph);
        if (result.id!==runId) throw Error('The active run changed. Refresh validation.watch.');
      } while (JSON.stringify(result)===previous);
    }
  }
  if (command==='releases') return {revision:result.revision,releases:result.product.releases};
  if (command==='features') {
    const slices=result.product.slices.filter(s=>!body.release || body.release===s.release);
    const features=result.product.features.filter(f=>slices.some(s=>s.feature===f.id));
    return {revision:result.revision,features,slices};
  }
  if (command==='product') result.targets=[...graph.nodes.map(n=>({id:'n:'+n.id,label:n.label})),
    ...(graph.infrastructure?.resources || []).map(r=>({id:r.id,label:r.name}))];
  if (command==='validate') return {result,events,passed:result.complete && events.every(e=>['passed','running'].includes(e.state))};
  return {result};
}

try {
  const data=await execute();
  if (json || options.has('--schema') || options.has('--stream') || options.has('--follow'))
    console.log(JSON.stringify({schema,command,root,ok:true,...data}));
  else if (data.url) console.log('Everspec ('+data.mode+'): '+data.url+(data.updateAvailable?' · Refresh Everspec is available.':''));
  else if (command==='help') console.log(helpText(data.help));
  else await printJson(data);
  if (data.passed===false) process.exitCode=2;
} catch (error) {
  const message=error instanceof SyntaxError ? 'Check the project JSON files.' : error.message;
  const code=/changed|stale|refresh|already running/i.test(message)?'CONFLICT':
    /setup|initialize|Node.js|mapping tools|existing map/i.test(message)?'PROJECT':'INVALID_INPUT';
  const retry=command?.startsWith('agent.')?'agents':command?.startsWith('validation.')?'validation.watch':
    command?.startsWith('intelligence.')?'intelligence':command?.startsWith('quality.')?'quality':'product';
  const recovery={help:'everspec help'+(Object.hasOwn(operations,command)?' '+command:''),
    inspect:'everspec '+(code==='PROJECT'?'status':retry)+' --json'};
  if (json || options.has('--schema') || options.has('--stream') || options.has('--follow'))
    console.log(JSON.stringify({schema,command,root,ok:false,error:message,code,recovery}));
  else console.error(message+'\n'+recovery.help);
  process.exitCode=1;
}
