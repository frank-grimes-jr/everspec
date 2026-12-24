import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeProject, cleanup, run, readGraph, readJson, writeJson, REPO } from './helpers.mjs';
import { recordDecision, improvements } from '../skills/everspec/assets/improvements.mjs';
import { readRegistry, skillReport, skillUsage } from '../skills/everspec/scripts/lib/skill-updates.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
const runner = { skip: major < 22 || major === 22 && minor < 13 };
const original = '# Draft review\r\n\r\nKeep private skill text local.\r\n';
const note = 'Exercise a conflicting edit from a second window before approving changes.';
const decision = { by: 'Editor team', cause: 'Saved values overwrite each other.', change: 'Keep both edits.',
  why: 'The test lost the first value.', prevent: note };

function fixture(t) {
  const base = makeProject({ 'app/editor.mjs': 'export const keep = false;', 'editing/SKILL.md': original,
    'test.mjs': "import test from 'node:test'; import assert from 'node:assert/strict'; import {keep} from './build/editor.mjs'; test('preserve',()=>assert.equal(keep,true));" });
  t.after(() => cleanup(base));
  const root = path.join(base, 'app'), out = path.join(root, 'everspec');
  const file = path.join(base, 'editing/SKILL.md'), key = path.join(base, 'owner.pem'), registry = path.join(base,'skills.json');
  const plan = path.join(base, 'plan.json'), id = 'DR-3', title = 'Keep both edits', check = 'Two writers';
  const publicKey = JSON.parse(run('skill-updates.mjs', 'keygen', '--key', key)).publicKey;
  const config = { version: 1, project: 'app', skills: [{ name: 'editing', file: 'editing/SKILL.md',
    owner: 'Review owner', publicKey, checks: [{ id, check }] }] };
  writeJson(registry, config);
  writeJson(plan, { version: 1, project: 'app', checks: [{ id, title, check, test: 'test.mjs', files: ['editor.mjs'] }] });
  writeJson(path.join(root,'.everspec/requirements.json'), { version: 1, requirements: [{ id, title, targets: ['n:build'],
    implementation: { by: 'agent', files: ['editor.mjs'] }, checks: [{ name: check, result: 'not-run' }] }] });
  const flags = ['--workflow','--arch',path.join(REPO,'examples/ai-dlc/architecture.json'),'--agent','none','--json','--artifact'];
  const verify = (value, suffix = '', agent = 'codex/editor') => {
    fs.writeFileSync(path.join(root, 'editor.mjs'), 'export const keep = ' + value + '; // ' + suffix);
    let stdout;
    try {
      stdout = run('verify.mjs',root,...flags,'--plan',plan,'--registry',registry,
        ...(agent ? ['--used-skills','editing','--skill-agent',agent] : []));
    } catch (e) { stdout = e.stdout; }
    const json = JSON.parse(stdout);
    assert.equal(json.verification.passed, Number(value), json.report);
    assert.equal(json.verification.failed, Number(!value), json.report);
    assert.equal(json.verification.skillWarning, undefined);
    return json;
  };
  const command = (action, proposal, secret = key) => JSON.parse(run('skill-updates.mjs',action,root,'--registry',registry,
    ...(proposal ? ['--proposal',proposal] : []), ...(secret ? ['--key',secret] : []), '--reason','Reviewed in isolation','--json'));
  const recommend = () => {
    verify(false);
    const item = improvements(out).items[0];
    assert.equal(skillReport(out).items.length,0);
    recordDecision(out,{ ...decision,key:item.key,version:item.version });
    verify(true);
    assert.equal(skillReport(out).items.length,0);
    verify(true);
    return skillReport(out).items[0];
  };
  return { base,root,out,file,key,registry,config,verify,command,recommend,flags,plan };
}

function bridge(t) {
  const f = fixture(t);
  f.config.skills[0].invocations = { 'claude-code':'team:editing', copilot:'editing' };
  writeJson(f.registry,f.config);
  const events = f.registry + '.everspec-events';
  function send(harness, phase, data = {}, session = 'private-session', logs) {
    const fields = harness === 'copilot' ? { sessionId: session, timestamp: Date.now(), stopReason:'end_turn' } :
      { session_id:session, turn_id:'unique-turn', hook_event_name: { start:'UserPromptSubmit',tool:'PostToolUse',
        stop:'Stop',expand:'UserPromptExpansion',cancel:'Interrupt' }[phase] };
    const raw = execFileSync(process.execPath,[path.join(REPO,'skills/everspec/scripts/skill-events.mjs'),phase,
      f.root,'--harness',harness,'--profile','review','--registry',f.registry,'--plan',f.plan,...(logs ? ['--session-root',logs] : [])],
      { encoding:'utf8',stdio:'pipe',input:JSON.stringify({cwd:f.root,...fields,prompt:'private-prompt',...data}) });
    return JSON.parse(raw);
  }
  function edit(label) { fs.writeFileSync(path.join(f.root,'editor.mjs'),'export const keep = true; // ' + label); }
  const check = label => f.verify(true,label,'').verification;
  const codex = { tool_name:'Bash', tool_input:{command:'Get-Content -Raw "' + f.file + '"'},
    tool_response:{exit_code:0,output:original} };
  const claude = { tool_name:'Skill', tool_input:{skill:'team:editing',args:'private-args'}, tool_response:{success:true} };
  const copilot = {toolName:'skill',toolArgs:JSON.stringify({skill:'editing'}),toolResult:{resultType:'success',textResultForLlm:original}};
  return {...f,events,send,edit,check,codex,claude,copilot};
}

test('native callbacks bind all three harnesses to changed, verified bytes without retaining conversation data',runner,t=>{
  const f = bridge(t);
  for (const [name,event,source] of [['codex',f.codex,'Full file read'],['claude-code',f.claude,'Mapped invocation'],
    ['copilot',f.copilot,'Skill invocation']]) {
    const config = f.send(name,'config');
    assert.ok(config.hooks.PostToolUse || config.hooks.postToolUse);
    f.send(name,'start');
    f.send(name,'tool',event);
    f.send(name,'tool',event);
    f.edit(name);
    f.send(name,'stop');
    const run = f.check(name);
    assert.equal(run.attribution.status,'Observed');
    assert.equal(run.skills.length,1);
    const skill = run.skills[0];
    assert.equal(skill.name,'editing');
    assert.equal(skill.version,readRegistry(f.root,f.registry).inventory.skills[0].version);
    assert.equal(skill.agent,name+'/review');
    assert.equal(skill.source,source);
    assert.deepEqual(readJson(path.join(f.out,run.receipt)).skills,run.skills);
    assert.doesNotMatch(fs.readFileSync(f.events,'utf8')+JSON.stringify(run),/private-session|private-prompt|private-args|Keep private|Get-Content/);
    assert.ok(!fs.readFileSync(path.join(f.out,'artifact.html'),'utf8').includes(run.attribution.id));
    const repeated = f.check(name);
    assert.equal(repeated.attribution.status,'Already linked');
    assert.equal(repeated.attribution.prior,run.id);
  }
});

test('optional current-turn event windows match native injections and ignore previous or substituted skill text',runner,t=>{
  const f = bridge(t);
  const logs = path.join(f.base,'sessions');
  fs.mkdirSync(path.join(logs,'demo'),{recursive:true});
  for (const name of ['codex','copilot']) {
    const file = name === 'codex' ? path.join(logs,'rollout-demo.jsonl') : path.join(logs,'demo','events.jsonl');
    const event = body => JSON.stringify(name === 'codex' ?
      {type:'response_item',payload:{type:'message',role:'user',content:[{type:'input_text',
        text:'<skill>\n<name>editing</name>\n<path>'+f.file+'</path>\n'+body+'\n</skill>'}]}} :
      {type:'skill.invoked',data:{name:'editing',path:f.file,content:body}})+'\n';
    const hook = phase=>f.send(name,phase,{transcript_path:file},'demo',logs);
    fs.writeFileSync(file,event(original));
    hook('start');
    fs.appendFileSync(file,event('other version'));
    f.edit(name);
    hook('stop');
    assert.equal(f.check(name).attribution.status,'No matched skills');
    hook('start');
    fs.appendFileSync(file,event(original));
    f.edit(name+'2');
    hook('stop');
    assert.equal(f.check(name+'2').skills[0].source,'Skill injection');
    assert.ok(!fs.readFileSync(f.events,'utf8').includes('private skill'));
  }
});

test('mentions, failed reads, partial files, wrong sessions and unmatched invocations receive no credit',runner,t=>{
  const f = bridge(t);
  f.send('codex','start');
  f.send('codex','tool',{...f.codex,tool_response:{exit_code:1,output:original}});
  f.send('codex','tool',{...f.codex,tool_response:'partial'});
  f.send('codex','tool',{...f.codex,tool_input:{command:'echo '+f.file}});
  f.send('codex','tool',f.codex,'another-session');
  f.send('codex','tool',{...f.codex,cwd:f.base});
  f.edit('test');
  f.send('codex','stop');
  assert.equal(f.check('test').attribution.status,'No matched skills');
  f.send('claude-code','start');
  f.send('claude-code','tool',{...f.claude,tool_response:{success:false}});
  f.send('claude-code','tool',{...f.claude,tool_input:{skill:'missing'}});
  f.send('claude-code','tool',{...f.claude,tool_response:{success:true,filePath:'wrong/SKILL.md'}});
  f.edit('none');
  f.send('claude-code','stop');
  assert.equal(f.check('none').skills,undefined);
  f.send('copilot','start');
  f.send('copilot','tool',{...f.copilot,toolResult:{resultType:'failure'}});
  f.edit('fail');
  f.send('copilot','stop');
  assert.equal(f.check('fail').skills,undefined);
});

test('in-flight, unchanged, overlapping and expired turns never leak onto another build',runner,t=>{
  const f = bridge(t);
  const begin = () => { f.send('codex','start'); f.send('codex','tool',f.codex); };
  begin();
  assert.equal(f.check('active').attribution.status,'Turn in progress');
  f.send('codex','stop');
  assert.equal(f.check('different').attribution.status,'Snapshot mismatch');
  begin();
  f.send('codex','stop');
  assert.equal(f.check('different').attribution.status,'No changed build inputs');
  begin();
  f.send('copilot','start');
  f.edit('mixed');
  f.send('copilot','stop');
  f.send('codex','stop');
  assert.equal(f.check('mixed').attribution.status,'Overlapping turns');
  begin();
  f.edit('new');
  f.send('codex','stop');
  const state = readJson(f.events);
  state.last.start -= 86400000;
  state.last.end -= 86400000;
  writeJson(f.events,state);
  assert.equal(f.check('new').attribution.status,'Expired');
  fs.writeFileSync(f.events,'invalid');
  assert.equal(f.check('new').attribution.status,'Invalid skill events');
});

test('skill drift during or after an invocation invalidates the observation. Explicit use still works independently',runner,t=>{
  const f = bridge(t);
  f.send('claude-code','start');
  f.send('claude-code','expand',{expansion_type:'slash_command',command_name:'team:editing',prompt:original});
  fs.appendFileSync(f.file,'changed');
  f.edit('a');
  f.send('claude-code','stop');
  assert.equal(f.check('a').attribution.status,'Inputs changed');
  f.send('claude-code','start');
  f.send('claude-code','tool',f.claude);
  f.edit('b');
  f.send('claude-code','stop');
  fs.writeFileSync(f.file,original);
  const skipped = f.check('b');
  assert.equal(skipped.attribution.status,'Snapshot mismatch');
  assert.equal(skipped.skills,undefined);
  assert.equal(f.verify(true,'c').verification.skills[0].agent,'codex/editor');
});

test('Recommend binds a minimal patch to independent evidence. Only a signed approval permits apply and versioned rollback',runner,t => {
  const f = fixture(t);
  const r = f.recommend();
  assert.equal(r.status,'Awaiting owner');
  assert.equal(r.proposal.proof.before.status,'Failed');
  assert.equal(r.proposal.proof.after.status,'Passed');
  assert.notEqual(r.proposal.proof.firstPass.run,r.proposal.proof.after.run);
  assert.ok(r.proposal.addition.includes(note));
  assert.equal(readGraph(f.root).requirements.skillUpdates.mode,'Recommend');
  assert.ok(!JSON.stringify(readGraph(f.root)).includes('Keep private skill text'));
  assert.ok(!fs.readFileSync(path.join(f.out,'artifact.html'),'utf8').includes(note));
  assert.throws(()=>f.command('apply',r.id));
  const wrong = path.join(f.base,'wrong.pem');
  run('skill-updates.mjs','keygen','--key',wrong);
  assert.throws(()=>f.command('approve',r.id,wrong));
  assert.throws(()=>f.command('approve',r.id,null));
  const approved = f.command('approve',r.id).items[0];
  assert.equal(approved.status,'Approved');
  assert.equal(approved.review.reason,'Reviewed in isolation');
  assert.equal(fs.readFileSync(f.file,'utf8'),original);
  assert.throws(()=>f.command('reject',r.id));
  const active = f.command('apply',r.id,null).items[0];
  assert.equal(active.status,'Monitoring');
  assert.equal(fs.readFileSync(f.file,'utf8'),original+r.proposal.addition);
  assert.throws(()=>f.command('apply',r.id));
  assert.throws(()=>f.command('rollback',r.id,wrong));
  fs.appendFileSync(f.file,'newer edit');
  assert.throws(()=>f.command('rollback',r.id));
  fs.writeFileSync(f.file,original+r.proposal.addition);
  assert.equal(f.command('rollback',r.id).items[0].status,'Rolled back');
  assert.equal(fs.readFileSync(f.file,'utf8'),original);
  assert.throws(()=>f.command('apply',r.id));
});

test('future effectiveness uses distinct, attributed inputs by agent. Retests, stale versions and regressions cannot inflate it',runner,t => {
  const f = fixture(t);
  const r = f.recommend();
  f.command('approve',r.id);
  f.command('apply',r.id);
  f.verify(true);
  f.verify(true,'unattributed','');
  f.verify(true,'other','claude/reviewer');
  f.verify(true,'new work');
  f.verify(true,'new work');
  let item = skillReport(f.out).items[0];
  assert.equal(item.agents[0].before.total,2);
  assert.equal(item.agents[0].after.total,1);
  assert.equal(item.agents[0].delta,null);
  assert.equal(item.agents[1].before.total,0);
  f.verify(true,'more work');
  item = readGraph(f.root).requirements.skillUpdates.items[0];
  assert.equal(item.agents[0].delta,50);
  assert.equal(item.agents[0].result,'Higher pass rate');
  f.verify(false,'regression');
  item = skillReport(f.out).items[0];
  assert.equal(item.status,'Review recurrence');
  assert.equal(item.agents[0].after.total,3);
  assert.equal(item.agents[0].after.passed,2);
  assert.equal(item.agents[0].after.runs.at(-1).status,'Failed');
  fs.appendFileSync(f.file,'different');
  f.verify(true,'new version');
  item = skillReport(f.out).items[0];
  assert.equal(item.status,'Version changed');
  assert.equal(item.agents[0].after.total,3);
});

test('observe only and rejection never apply a proposal or regenerate a declined recommendation',runner,t => {
  const f = fixture(t);
  f.config.mode = 'Observe';
  writeJson(f.registry,f.config);
  assert.equal(f.recommend(),undefined);
  delete f.config.mode;
  writeJson(f.registry,f.config);
  const r = f.command('sync').items[0];
  assert.equal(f.command('reject',r.id).items[0].status,'Rejected');
  assert.throws(()=>f.command('approve',r.id));
  assert.throws(()=>f.command('apply',r.id));
  assert.equal(f.command('sync').items.length,1);
  assert.equal(fs.readFileSync(f.file,'utf8'),original);
});

test('reviewed changes cannot be substituted or applied after drift, recurrence or missing evidence',runner,t => {
  const f = fixture(t), r = f.recommend();
  f.command('approve',r.id);
  const file = path.join(f.out,'.cache/skill-updates',r.id+'.json');
  const saved = readJson(file);
  writeJson(file,{...saved, review:{ ...saved.review,reason:'Forged' }});
  assert.throws(()=>f.command('apply',r.id));
  assert.equal(skillReport(f.out).incomplete,true);
  writeJson(file,saved);
  fs.appendFileSync(f.file,'drift');
  assert.throws(()=>f.command('apply',r.id));
  fs.writeFileSync(f.file,original);
  f.config.skills[0].owner = 'Someone else';
  writeJson(f.registry,f.config);
  assert.throws(()=>f.command('apply',r.id));
  f.config.skills[0].owner = 'Review owner';
  writeJson(f.registry,f.config);
  f.verify(false,'returned');
  assert.throws(()=>f.command('apply',r.id));
  assert.equal(skillReport(f.out).items[0].status,'Evidence changed');
  fs.unlinkSync(path.join(f.out,'.cache/verification',r.proposal.proof.firstPass.run+'.json'));
  assert.equal(skillReport(f.out).items[0].intact,false);
  assert.equal(fs.readFileSync(f.file,'utf8'),original);
});

test('skill registry requires an explicitly selected external policy and a unique safe skill file',t => {
  const f = fixture(t);
  const local = path.join(f.root,'skills.json');
  writeJson(local,{ ...f.config,project:'.' });
  assert.throws(()=>readRegistry(f.root,local));
  const policy = readRegistry(f.root,f.registry);
  assert.throws(()=>skillUsage(policy,'unknown','qa'));
  assert.throws(()=>skillUsage(policy,'editing'));
  assert.throws(()=>skillUsage(policy,'editing,editing','qa'));
  assert.throws(()=>run('skill-updates.mjs','keygen','--key',f.key));
  for (const patch of [{mode:'Autonomous'},{project:'.'},{skills:[{...f.config.skills[0],file:'plan.json'}]},
    {skills:[...f.config.skills,...f.config.skills]}]) {
    writeJson(f.registry,{ ...f.config,...patch });
    assert.throws(()=>readRegistry(f.root,f.registry));
  }
});

test('changed test code pauses approval even if the new test passes. Watch cannot attest to future skill use',runner,t => {
  const f = fixture(t), r = f.recommend();
  fs.appendFileSync(path.join(f.base,'test.mjs'),'\n// test changed');
  f.verify(true,'new work');
  const stale = skillReport(f.out).items[0];
  assert.equal(stale.status,'Evidence changed');
  assert.equal(stale.agents[0].before.total,2);
  assert.throws(()=>f.command('approve',r.id));
  assert.throws(()=>run('verify.mjs',f.root,'--workflow','--arch',path.join(REPO,'examples/ai-dlc/architecture.json'),
    '--plan',path.join(f.base,'plan.json'),'--registry',f.registry,'--watch','--used-skills','editing','--skill-agent','codex/editor'),
    /Attest skill use/);
  assert.equal(fs.readFileSync(f.file,'utf8'),original);
});
