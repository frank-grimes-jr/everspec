#!/usr/bin/env node
// Run explicitly to print hook configuration. The plugin never installs hooks.
// All callbacks are observers. They must not rewrite a prompt or block a turn.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/common.mjs';
import { readRegistry } from './lib/skill-updates.mjs';
import { collect, harnesses } from './lib/skill-events.mjs';
import { capture, readPlan } from './lib/verifier.mjs';

const args = parseArgs(process.argv.slice(2));
const [phase, project] = args._;
const { harness, profile = 'default' } = args;
const config = phase === 'config';

function template(root, plan, registry, sessionRoot) {
  const entry = fs.realpathSync(process.argv[1]);
  const hooks = {};
  const copilot = harness === 'copilot';
  for (const [action, name] of Object.entries(copilot ?
    { start: 'userPromptSubmitted', tool: 'postToolUse', stop: 'agentStop' } :
    { start: 'UserPromptSubmit', tool: 'PostToolUse', stop: 'Stop',
      ...(harness === 'codex' ? { cancel: 'Interrupt' } : { expand: 'UserPromptExpansion' }) })) {
    const argv = [entry, action, root, '--harness', harness, '--profile', profile, '--registry', registry, '--plan', plan];
    if (sessionRoot) argv.push('--session-root', sessionRoot);
    if (copilot) {
      hooks[name] = [{ type: 'command', exec: process.execPath, args: argv, timeoutSec: 10 }];
    } else {
      const command = 'node ' + argv.map(s => {
        if (/[\x00-\x1f"$`%]/.test(s) || process.platform !== 'win32' && s.includes('\\'))
          throw Error('Use simple local paths for hook commands.');
        return '"' + s.replaceAll('\\', '/') + '"';
      }).join(' ');
      const matcher = harness === 'codex' ? '^(Bash|Read|skills[.]read|skills__read)$' : '^(Read|Skill)$';
      hooks[name] = [{ ...(action === 'tool' ? { matcher } : {}), hooks: [{ type: 'command', command }] }];
    }
  }
  return { ...(copilot ? { version: 1 } : {}), hooks };
}

async function input() {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    if ((bytes += chunk.length) <= 4 * 1024 * 1024) chunks.push(chunk);
  }
  if (bytes > 4 * 1024 * 1024) throw Error('Large event.');
  return JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''));
}

try {
  if (!harnesses.includes(harness) || typeof profile !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(profile) ||
      !project || typeof args.registry !== 'string' || typeof args.plan !== 'string') throw Error('Invalid options.');
  const root = fs.realpathSync(project);
  const event = config ? null : await input();
  if (config || typeof event?.cwd === 'string' && path.isAbsolute(event.cwd) && !path.relative(root, event.cwd)) {
    const registry = readRegistry(root, args.registry);
    const plan = config || phase === 'start' || phase === 'stop' ? readPlan(root, args.plan) : null;
    let sessionRoot;
    if (args['session-root'] !== undefined) {
      sessionRoot = fs.realpathSync(args['session-root']);
      if (harness === 'claude-code' || !fs.statSync(sessionRoot).isDirectory() || !path.relative(path.parse(sessionRoot).root,sessionRoot))
        throw Error('Select a scoped session directory.');
    }
    if (config) console.log(JSON.stringify(template(root, fs.realpathSync(args.plan), registry.file, sessionRoot), null, 2));
    else collect({ registry, root, harness, profile, phase, event, plan, snapshot: plan && capture(root, plan), sessionRoot });
  }
} catch {
  if (config) {
    console.error('Check project, trusted plan, registry and local paths. Use config ROOT --harness codex|claude-code|copilot --plan FILE --registry FILE [--profile NAME].');
    process.exitCode = 1;
  } else console.error('Everspec could not record this skill event. Check the configured paths, permissions and event state.');
}
if (!config) console.log('{}');
