// This catalog is also read by standalone plugin discovery. Keep it usable
// without a checkout, running viewer, project, SQLite, or a provider.
import { readJsonFile } from '../../skills/everspec/scripts/lib/common.mjs';
export const {operations}=readJsonFile(new URL('./capabilities.json',import.meta.url));
const base={
  status:'Discover the project, installed features and current viewer',
  capabilities:'List supported commands and their inputs for this installation',
  open:'Open a project or inspect it with --headless. Options include --init, --standalone and --no-open',
  init:'Initialize an approved folder without opening a viewer',
  help:'Show commands or inspect one command with help <command> --json'
};
const sample={
  offset:0,agent:'Builder',harness:'codex',session:'review-1',outcome:'Restore saved work',title:'Recover a draft',
  instruction:'Check recovery after reload',name:'Recovery',scope:'One local draft',audience:'Writers',
  spec:'Save a local draft',type:'General',phase:'Build',state:'running',detail:'Checking recovery',
  choice:'snooze',request:'pause',reason:'Restore original scope',repo:'owner/project',release:'first',
  evidence:'Reviewed release notes',seq:1,target:1,confirm:true,clear:false,clearHistory:false,
  paths:[],targets:['<id>'],checks:[],dependencies:[],additions:[],evaluation:{},finding:{},quality:{},
  product:{},config:{},shipment:{},plan:{url:'http://127.0.0.1:3000',checks:[]}
};
const oneScope=/^(story\.|criterion\.|feature\.(update|delete)$)/;
const anyScope=/^(starter$|handoff\.)/;
const flags=field=>'--'+field.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
export function describe(name) {
  const entry=Object.hasOwn(operations,name) && operations[name];
  if (!entry && !Object.hasOwn(base,name)) throw Error('Unknown command. Run everspec help.');
  const [,fields='',description=base[name]]=entry || [];
  const names=fields.match(/\w+/g) || [];
  const required=fields.split('[')[0].match(/\w+/g) || [];
  const properties=Object.fromEntries(names.map(field=>{
    const v=sample[field] ?? '<'+field+'>';
    return [field,{type:Array.isArray(v)?'array':typeof v==='number'?'integer':typeof v,example:v,flag:flags(field)}];
  }));
  const alternatives=oneScope.test(name)?['slice','feature']:anyScope.test(name)?['release','slice','feature']:[];
  const input={type:'object',properties,required,additionalProperties:false};
  if (alternatives.length) input.anyOf=alternatives.map(field=>({required:[field]}));
  if (name==='feature.add') input.anyOf=[{required:['feature']},{required:['name','audience','outcome']}];
  const keys=[...required];
  if (alternatives.length) keys.push(alternatives[0]);
  if (name==='feature.add') keys.push('name','audience','outcome');
  if (['agent.assign','agent.queue'].includes(name)) keys.push('outcome');
  if (['agent.report','agent.update'].includes(name)) keys.push('detail');
  if (['feature.update','release.update'].includes(name)) keys.push('name');
  if (name==='story.update') keys.push('title');
  if (!keys.length && names.includes('release')) keys.push('release');
  const body=Object.fromEntries(keys.map(k=>[k,properties[k].example]));
  const complex=keys.some(k=>typeof body[k]==='object' || String(body[k]).includes(' '));
  const example='everspec '+name+(complex?' --stdin':keys.map(k=>' '+flags(k)+' '+body[k]).join(''))+' --json';
  return {name,description,fields,input,example,...(complex?{stdin:body}:{})};
}
export function help(topic,app) {
  if (topic) return describe(topic);
  return {usage:'everspec <command> [folder] [--root folder] [--headless] [--json] [--stdin]',
    commands:Object.fromEntries(app.commands.map(name=>[name,describe(name).description]))};
}
export function helpText(info) {
  if (info.usage) return [info.usage,'Use everspec help <command> or <command> --help --json for fields and examples.',
    'Use dots or spaces between command names. Brackets mark optional inputs.',
    ...Object.entries(info.commands).map(([k,v])=>'  '+k.padEnd(24)+v)].join('\n');
  const {name,description,fields,input,example,stdin}=info;
  return ['everspec '+name+'  '+description, fields && 'Inputs  '+fields,
    input.anyOf && 'Supply '+input.anyOf.map(a=>a.required.join(' + ')).join(' or '),
    fields && 'Use --field value or --stdin with one JSON object. Review IDs and versions before writing.',
    example,stdin && JSON.stringify(stdin),'Use --schema for machine-readable input.'].filter(Boolean).join('\n');
}
export function parameters(name,values,body) {
  const {input}=describe(name);
  const check=k=>{
    if (!Object.hasOwn(input.properties,k)) throw Error('Unknown input '+k+'. See everspec help '+name+'.');
    return input.properties[k].type;
  };
  // Queue receipts include their next action. Never let input override dispatch.
  if (body.action===operations[name][0]) delete body.action;
  for (const [key,value] of values) {
    const type=check(key);
    if (Object.hasOwn(body,key)) throw Error('Duplicate input '+key+'.');
    if (type==='string') body[key]=value;
    else try { body[key]=JSON.parse(value); } catch { throw Error('Expected '+type+' for '+key+'.'); }
  }
  for (const [k,v] of Object.entries(body)) {
    const type=check(k);
    if (type==='integer'?!Number.isSafeInteger(v):type==='array'?!Array.isArray(v):v===null || Array.isArray(v) || typeof v!==type)
      throw Error('Expected '+type+' for '+k+'.');
  }
  const missing=input.required.filter(k=>!Object.hasOwn(body,k));
  if (missing.length) throw Error('Supply '+missing.join(', ')+' with flags or --stdin.');
  if (input.anyOf && !input.anyOf.some(a=>a.required.every(k=>body[k])))
    throw Error('Supply '+input.anyOf.map(a=>a.required.join(', ')).join(' or ')+'.');
  if (name==='agent.seal' && !body.confirm) throw Error('Review agents and confirm immutable mode explicitly.');
  return body;
}
