// Opt-in local harness events. No prompts, commands, paths, tool output or raw
// session identifiers are written. Only the trusted registry supplies file paths.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { atomicWrite } from './skill-updates.mjs';

export const harnesses = ['codex', 'claude-code', 'copilot'];
const sources = ['Full file read', 'Skill invocation', 'Mapped invocation', 'Skill expansion', 'Skill injection'];
const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const hex = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const uuid = s => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s);
const validProfile = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,60}$/.test(s);
const ttl = 6 * 60 * 60 * 1000;
const clean = s => typeof s === 'string' ? s.replace(/\r\n/g, '\n').trim() : '';
const same = (s, t) => !!clean(t) && clean(s) === clean(t);
const samePath = (cwd, s, t) => typeof s === 'string' && !!s && !path.relative(path.resolve(cwd, s), t);
const present = (s, t) => !!clean(t) && ('\n' + clean(s) + '\n').includes('\n' + clean(t) + '\n');
const idOf = (id, check) => hash([id, check]);

function object(value) {
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
}

function shellRead(input, response, cwd, file, text) {
  if (typeof input?.command !== 'string' || input.command.length > 4096) return false;
  const match = /^(?:cat(?:\s+--)?|Get-Content(?:\s+-(?:Raw|LiteralPath|Path))*)\s+(?:"([^"]+)"|'([^']+)'|([^\s'"|;&]+))(?:\s+-Raw)?$/i.exec(input.command.trim());
  if (!match || !samePath(cwd, match[1] || match[2] || match[3], file)) return false;
  const output = object(response) ?? response;
  const body = typeof output === 'string' ? output : output?.output ?? output?.stdout;
  const code = output?.exit_code ?? output?.metadata?.exit_code ?? output?.exitCode;
  if (code != null && code !== 0) return false;
  if (typeof body !== 'string' || /^(?:Process exited with code |Exit code:\s*)[1-9]/im.test(body)) return false;
  // A matching command alone may have exited unsuccessfully or returned only
  // part of a file. Require the actual contents, allowing Codex output headers.
  return same(body, text) || (present(body, text) && (code === 0 || /^(?:Process exited with code |Exit code:\s*)0\b/im.test(body)));
}

export function identify(registry, harness, event) {
  const copilot = harness === 'copilot';
  const tool = copilot ? event.toolName ?? event.tool_name : event.tool_name;
  const input = object(copilot ? event.toolArgs ?? event.tool_input : event.tool_input);
  const result = copilot ? event.toolResult ?? event.tool_result : event.tool_response;
  const expansion = harness === 'claude-code' && event.hook_event_name === 'UserPromptExpansion';
  if (event.agent_id || event.agentId || event.is_error || event.error) return;
  if (!expansion) {
    if (event.hook_event_name && event.hook_event_name !== 'PostToolUse') return;
    if (!input || result == null || result === false || result?.success === false || result?.is_error || result?.error) return;
    if (copilot && (result.resultType ?? result.result_type) !== 'success') return;
  }
  const skill = (copilot && tool === 'skill') || (harness === 'claude-code' && tool === 'Skill');
  const alias = expansion ? event.command_name : input?.skill ?? input?.name ?? input?.skill_name;
  const mapped = typeof alias === 'string' && registry.aliases.get(harness + '/' + alias);
  const output = copilot ? result?.textResultForLlm ?? result?.text_result_for_llm : result;
  for (const [name, { file, text }] of registry.files) {
    if (expansion) {
      const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
      if (mapped === name && event.expansion_type === 'slash_command' && present(event.prompt, body))
        return { name, source: 'Skill expansion' };
    } else if (skill) {
      const target = result.skillPath ?? result.filePath ?? result.path ?? input.path;
      const contents = result.content ?? result.contents;
      if (target && !samePath(event.cwd, target, file)) continue;
      if (typeof contents === 'string' && !same(contents, text)) continue;
      if (target && (!mapped || mapped === name)) return { name, source: 'Skill invocation' };
      if (mapped === name && (result.success === true || copilot || typeof output === 'string' && /^Launching skill:/i.test(output))) {
        const exact = same(contents, text) || present(output, text);
        return { name, source: exact ? 'Skill invocation' : 'Mapped invocation' };
      }
    } else if (harness === 'codex' && tool === 'Bash' && shellRead(input, output, event.cwd, file, text)) {
      return { name, source: 'Full file read' };
    } else if (harness === 'codex' && ['skills.read','skills__read'].includes(tool)) {
      const data = object(output);
      const base = typeof data?.skill_root === 'string' && path.isAbsolute(data.skill_root) ? data.skill_root : event.cwd;
      if (samePath(base, data?.resource, file) && same(data.contents, text))
        return { name, source: 'Full file read' };
    } else if ((tool === 'Read' && !copilot) || (tool === 'view' && copilot)) {
      const content = output?.file?.content ?? output?.content ?? output;
      if (samePath(event.cwd, input.file_path ?? input.path, file) && same(content, text))
        return { name, source: 'Full file read' };
    }
  }
}

// Optional coverage for native injections that bypass tool hooks. Seek directly
// to the position recorded at prompt submission. Never enumerate sessions.
function windowFile(sessionRoot, harness, event, session) {
  if (!sessionRoot || !/^[\w-]{1,128}$/.test(session)) return;
  const file = harness === 'copilot' ? path.join(sessionRoot, session, 'events.jsonl') :
    harness === 'codex' ? event.transcript_path : null;
  if (!file || !path.isAbsolute(file) || !file.endsWith('.jsonl')) return;
  const relative = path.relative(sessionRoot, file);
  if (relative.startsWith('..') || path.isAbsolute(relative) || !path.basename(file).endsWith(
    harness === 'codex' ? session + '.jsonl' : 'events.jsonl')) return;
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || path.relative(fs.realpathSync(file),file)) return;
  return { file, offset: stat.size, identity: hash([file,stat.dev,stat.ino,stat.birthtimeMs]) };
}

function injectionHits(registry, harness, root, current, file) {
  const hits = [];
  if (!file || !current.window || file.identity !== current.window.identity) return hits;
  const from = current.window.offset, length = file.offset - from;
  if (!Number.isSafeInteger(from) || from < 0 || !length || length < 0 || length > 8 * 1024 * 1024) return hits;
  const bytes = Buffer.alloc(length);
  const fd = fs.openSync(file.file,'r');
  try { if (fs.readSync(fd, bytes, 0, length, from) !== length) return hits; }
  finally { fs.closeSync(fd); }
  for (const line of bytes.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line);
    let target, body;
    if (harness === 'codex' && entry.type === 'response_item' && entry.payload?.type === 'message' &&
        entry.payload.role === 'user' && entry.payload.content?.length === 1) {
      const part = entry.payload.content[0];
      if (part.type !== 'input_text') continue;
      const match = /^<skill>\s*<name>[^<\n]+<\/name>\s*<path>([^<\n]+)<\/path>(?:\s*<resource_access>[^\n]*<\/resource_access>)?\s*([\s\S]+?)\s*<\/skill>$/.exec(clean(part.text));
      if (!match) continue;
      [,target,body] = match;
    } else if (harness === 'copilot' && entry.type === 'skill.invoked' && !entry.agentId) {
      target = entry.data?.path;
      body = entry.data?.content;
    } else continue;
    for (const [name, { file, text }] of registry.files) {
      if (!samePath(root,target,file)) continue;
      const markdown = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
      if (body != null && !same(body,text) && !same(body,markdown)) continue;
      hits.push({ name, source: body == null ? 'Skill invocation' : 'Skill injection' });
    }
  }
  return hits;
}

function stateFile(registry) { return registry.file + '.everspec-events'; }
function state(registry) {
  const file = stateFile(registry);
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (e) { if (e.code === 'ENOENT') return { active: {} }; throw e; }
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 512 * 1024) throw Error('Unsafe event file.');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.version !== 1 || !data.active || typeof data.active !== 'object' || Array.isArray(data.active)) throw Error();
  for (const [k, turn] of Object.entries(data.active)) {
    if (!hex(k) || !Number.isSafeInteger(turn.start) || turn.start > Date.now()) throw Error();
    if (Date.now() - turn.start > ttl) delete data.active[k];
  }
  return data;
}

function withState(registry, fn) {
  const file = stateFile(registry);
  const lock = file + '.lock';
  // Parallel tool callbacks must merge their observations without losing one.
  for (let i = 0; ; i++) {
    try { fs.writeFileSync(lock, '', { flag: 'wx', mode: 0o600 }); break; }
    catch (e) {
      if (e.code !== 'EEXIST' || i === 50) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 20);
    }
  }
  try {
    const data = state(registry);
    if (fn(data) === false) return;
    const bytes = JSON.stringify({ ...data, version: 1 });
    if (Buffer.byteLength(bytes) > 512 * 1024) throw Error('Too many simultaneous observations.');
    atomicWrite(file, bytes);
  } finally { fs.unlinkSync(lock); }
}

function checks(plan, snapshot) {
  return [...plan.checks.values()].map(c => [idOf(c.id,c.check), hash(c.files.map(f => snapshot.sources.get(f)?.hash ?? null))]);
}

// One start and stop per top-level turn. Any overlap is ambiguous. Only a
// completed turn can publish observations and no later turn inherits them.
export function collect({ registry, root, harness, profile, phase, event, plan, snapshot, sessionRoot }) {
  if (!harnesses.includes(harness) || !validProfile(profile) || typeof event?.cwd !== 'string' ||
      !path.isAbsolute(event.cwd) || path.relative(root, event.cwd)) return;
  const native = harness === 'copilot' && event.sessionId != null;
  const session = native ? event.sessionId : event.session_id;
  const turn = harness === 'codex' ? event.turn_id : '';
  if (typeof session !== 'string' || !session || (harness === 'codex' && (typeof turn !== 'string' || !turn))) return;
  const allowed = { start: 'UserPromptSubmit', tool: 'PostToolUse', expand: 'UserPromptExpansion', stop: 'Stop', cancel: 'Interrupt' };
  if (!Object.hasOwn(allowed,phase) || (!native && event.hook_event_name !== allowed[phase])) return;
  if (native && phase === 'stop' && event.stopReason !== 'end_turn') phase = 'cancel';
  const key = hash([root,harness,profile,session,turn]);
  const hit = phase === 'tool' || phase === 'expand' ? identify(registry, harness, event) : null;
  if (!hit && (phase === 'tool' || phase === 'expand')) return;
  let file;
  if (phase === 'start' || phase === 'stop') {
    try { file = windowFile(sessionRoot, harness, event, session); }
    catch { /* Missing session logs do not disable tool evidence. */ }
  }
  withState(registry, data => {
    const current = data.active[key];
    if (phase === 'start') {
      const others = Object.values(data.active);
      for (const other of others) other.overlap = true;
      const start = Date.now();
      data.active[key] = { start, overlap: !!others.length, stamp: registry.stamp, suite: snapshot.suite,
        before: checks(plan, snapshot), hits: [] };
      if (file && !(harness === 'codex' && String(event.prompt).includes('<skill>')))
        data.active[key].window = { identity: file.identity, offset: file.offset };
      delete data.last;
      return;
    }
    if (!current) return false;
    if (current.stamp !== registry.stamp) current.drift = true;
    if (hit) {
      if (!current.hits.some(h => h.name === hit.name)) current.hits.push(hit);
      return;
    }
    delete data.active[key];
    if (phase !== 'stop') return;
    try {
      for (const hit of injectionHits(registry, harness, root, current, file)) {
        const previous = current.hits.find(h => h.name === hit.name);
        if (!previous) current.hits.push(hit);
        else if (hit.source === 'Skill injection') previous.source = hit.source;
      }
    } catch { /* A partial or incompatible event stream supplies no evidence. */ }
    const changed = checks(plan, snapshot).filter(([k, v]) => !current.before.some(([id, old]) => k === id && v === old)).map(([k]) => k);
    const status = current.overlap ? 'Overlapping turns' : current.drift || current.suite !== snapshot.suite ? 'Inputs changed' :
      !current.hits.length ? 'No matched skills' : !changed.length ? 'No changed build inputs' : 'Observed';
    data.last = { id: randomUUID(), start: current.start, end: Date.now(), harness, profile, status,
      stamp: registry.stamp, suite: snapshot.suite, build: snapshot.build, changed,
      hits: status === 'Observed' ? current.hits : [] };
  });
}

export function eventMarker(registry) {
  try {
    const { active, last } = state(registry);
    return { active: !!Object.keys(active).length, id: last?.status === 'Observed' ? last.id : null };
  } catch { return {}; }
}

// A map claims an observation at most once. Rechecking the same build never
// pretends another agent turn happened. No writes outside the map by verify.
export function automaticUsage(registry, snapshot, out, started, manual, runId) {
  try {
    const { active, last } = state(registry);
    if (Object.keys(active).length) return { status: 'Turn in progress' };
    if (!last) return;
    const { id, harness, profile, end, start, status, hits, changed } = last;
    if (!uuid(id) || !harnesses.includes(harness) || !validProfile(profile) ||
        !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start || end - start > ttl || end > started ||
        !Array.isArray(changed) || changed.length > 100 || !changed.every(hex)) throw Error();
    if (started - end > ttl) return { status: 'Expired' };
    if (last.stamp !== registry.stamp || last.suite !== snapshot.suite || last.build !== snapshot.build)
      return { status: 'Snapshot mismatch' };
    if (['Overlapping turns','No matched skills','No changed build inputs','Inputs changed'].includes(status)) return { status };
    if (status !== 'Observed' || !changed.length || !Array.isArray(hits) || !hits.length ||
        new Set(hits.map(h => h.name)).size !== hits.length) throw Error();
    const agent = harness + '/' + profile;
    const skills = hits.map(hit => {
      const s = registry.inventory.skills.find(s => s.name === hit.name);
      if (!s || !sources.includes(hit.source)) throw Error();
      return { name: s.name, target: s.target, version: s.version, agent, source: hit.source };
    });
    let dir = out;
    for (const part of ['', '.cache', 'skill-events']) {
      dir = path.join(dir, part);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
      if (!fs.lstatSync(dir).isDirectory()) throw Error();
    }
    const claim = path.join(dir, id);
    try { fs.writeFileSync(claim, runId, { flag: 'wx', mode: 0o600 }); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const stat = fs.lstatSync(claim);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size !== 36) throw Error();
      const prior = fs.readFileSync(claim, 'utf8');
      if (!uuid(prior)) throw Error();
      return { status: 'Already linked', prior, id };
    }
    if (manual) return { status: 'Manual override' };
    return { status, id, harness, started: new Date(start).toISOString(), finished: new Date(end).toISOString(), changed, skills };
  } catch { return { status: 'Invalid skill events' }; }
}
