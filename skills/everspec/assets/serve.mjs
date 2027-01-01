#!/usr/bin/env node
// Serve this map on loopback with Node 18+. Ask is optional and off by default.
// usage: node everspec/serve.mjs [--port 4378] [--engine none|claude|codex] [--model <model>] [--claude <path>] [--codex <path>]
//                                 [--editor <name or link>] [--no-open] [--idle-exit <minutes>]
//        node everspec/serve.mjs --stop
//        node everspec/serve.mjs --export [<file>] [--include flows,notes,recent,health]   (a copy to share; default flows,notes)
//
// The server listens on 127.0.0.1 only. Each question runs in the codebase root, on your own account:
// `claude -p` with read-only tools (Read, Grep, Glob, and Bash limited to everspec/query.mjs), or
// `codex exec` in its read-only sandbox. Only the explicitly selected engine is checked.
// When the map is rebuilt, open tabs reload in place. The running server is recorded in .cache/server.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// written next to this file by the build: how data goes into the page, and the page's Content-Security-Policy
import { scriptJson, scriptCode, withPolicy, editorTemplate } from './page-safety.mjs';
import { improvements, recordDecision, recordBuildEvent } from './improvements.mjs';

const argv = process.argv.slice(2);
// a JSON file in this folder; one a person or an agent saved with a byte order mark at the start (Windows PowerShell does) reads the same
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const opt = (name, dflt) => { const i = argv.indexOf('--' + name); return i < 0 ? dflt : argv[i + 1]; };
const has = (name) => argv.includes('--' + name);
// The checkout launcher runs this trusted server from the selected map's directory.
const homePort = process.send && Number(opt('home-port', 0));
const here = homePort ? process.cwd() : path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
if (homePort) process.on('disconnect', () => process.exit(0));
const external = homePort && has('repository');
const stateFile = path.join(here, '.cache', external ? 'console-server.json' : 'server.json');
const readState = () => { try { return readJson(stateFile); } catch { return null; } };
if (has('stop')) {
  const s = readState();
  let stopped = false;
  if (s?.pid) { try { process.kill(s.pid); stopped = true; } catch {} }
  try { fs.unlinkSync(stateFile); } catch {}
  console.log(stopped ? `Stopped the map server (${s.url}).` : 'The map server was not running.');
  process.exit(0);
}

// Health issues marked "not a problem" on the map; build.mjs folds them into graph.json
const dismissedFile = path.join(here, 'health-dismissed.json');
const readDismissed = () => { try { const { dismissed } = readJson(dismissedFile); return Array.isArray(dismissed) ? dismissed : []; } catch { return []; } };
const cleanDismissal = (d) => ({
  id: String(d.id).slice(0, 2000),
  locations: (Array.isArray(d.locations) ? d.locations : []).slice(0, 500).map((l) => String(l).slice(0, 1000)),
  ...(d.severity ? { severity: String(d.severity).slice(0, 20) } : {}),
  ...(d.reason ? { reason: String(d.reason).slice(0, 1000) } : {}),
  at: new Date().toISOString(),
});

// ---------- export: a copy of the map to share ----------
// The same self-contained page, marked as exported: no Ask bar, no requests for Claude or Codex, no links into
// this computer, and only the extras asked for. Used by the map's Export button and by --export.
const EXPORT_PARTS = ['flows', 'notes', 'recent', 'health'];
const EXPORT_DEFAULT = ['flows', 'notes'];
const DATA_START = '<script>window.EVERSPEC = ';
function exportMap(include, extraFlows = []) {
  const html = homePort ? projectConsole.page(G) : fs.readFileSync(path.join(here, 'index.html'), 'utf8');
  const a = html.indexOf(DATA_START), b = html.indexOf(';</script>', a);
  if (a < 0 || b < 0) throw Object.assign(new Error('This map is too old to export. Rebuild the map first.'), { plain: true });
  const g = JSON.parse(html.slice(a + DATA_START.length, b));
  const on = EXPORT_PARTS.filter((p) => include.includes(p));
  const out = {
    ...g,
    // the remote can carry a sign-in token; the folder path is this computer's
    meta: { ...g.meta, root: null, repos: (g.meta.repos || []).map(({ remote, ...r }) => r), exported: { at: new Date().toISOString(), include: on } },
    flows: on.includes('flows') ? [...g.flows, ...extraFlows.filter((f) => !g.flows.some((x) => x.id === f.id))] : [],
    tour: on.includes('flows') ? g.tour : [],
    files: on.includes('notes') ? g.files : g.files.map(({ note, ...f }) => f),
  };
  delete out.documentation;
  delete out.requirements;
  if (!on.includes('recent')) delete out.recent;
  if (!on.includes('health')) delete out.health;
  // dismissals made since the last build travel with the copy (the page applies them; no reasons, which are notes to self)
  else if (out.health) { const list = readDismissed().map(({ reason, ...d }) => d); if (list.length) out.health = { ...out.health, dismissed: list }; else delete out.health.dismissed; }
  const json = scriptJson(out);
  const slug = String(g.project?.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'everspec';
  // a copy to share talks to nothing: only its own scripts run (by hash), and it can't send anything anywhere
  return { html: withPolicy(html.slice(0, a + DATA_START.length) + json + html.slice(b), 'export'), name: `${slug}-map.html`, include: on, plan: !!g.meta?.blueprint };
}
/** Flows requested from the map since it was last built, as the page sends them: checked and trimmed. */
const cleanFlows = (list) => (Array.isArray(list) ? list : []).slice(0, 50)
  .filter((f) => f && typeof f.id === 'string' && Array.isArray(f.steps))
  .map((f) => ({
    id: f.id.slice(0, 100), title: String(f.title || 'Flow').slice(0, 200), description: String(f.description || '').slice(0, 1000), custom: true,
    steps: f.steps.slice(0, 60).filter((s) => s && typeof s.ref === 'string').map((s) => ({ ref: s.ref.slice(0, 300), note: String(s.note || '').slice(0, 2000) })),
  }))
  .filter((f) => f.steps.length >= 2);
if (has('export')) {
  const dest = opt('export');
  const include = String(opt('include', EXPORT_DEFAULT.join(','))).split(',').map((s) => s.trim().toLowerCase());
  try {
    const x = exportMap(include);
    const file = path.resolve(dest && !dest.startsWith('--') ? dest : path.join(here, x.name));
    fs.writeFileSync(file, x.html);
    console.log(`Exported the map to ${file}`);
    const label = { flows: 'flows and the tour', notes: 'notes', recent: 'recent work', health: x.plan ? 'the design review' : 'the health check' };
    console.log(`Includes: the map${x.include.map((p) => ', ' + label[p]).join('')}. One file that opens in any browser, with no Ask bar.`);
    if (x.include.includes('health') && !x.plan) console.log('It includes the health check: which endpoints are open and where secrets sit in the code (never their values). Share it only with people you trust.');
    process.exit(0);
  } catch (e) { console.error(`✗ Couldn't export the map: ${e.message}`); process.exit(1); }
}
const wantPort = Number(opt('port', 4378));
const idleExit = Number(opt('idle-exit', 0)) * 60000; // stop this long after the last tab closes (0 = never)
const selfHash = crypto.createHash('sha1').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 12);
const model = opt('model', process.env.EVERSPEC_MODEL || '');
// the editor "Open in editor" opens, for every map this server shows: a preset's name (cursor, zed…) or a link
// template; it wins over architecture.json's "editor". Checked like that one: only editors' own link schemes.
const editorSetting = editorTemplate(opt('editor', process.env.EVERSPEC_EDITOR || ''));
if (editorSetting.error) { console.error(`✗ ${has('editor') ? '--editor' : 'EVERSPEC_EDITOR'} ${editorSetting.error}`); process.exit(1); }
const editor = editorSetting.template;
// Only a replacement viewer of the same launcher project inherits a session.
// The token stays on the private process channel, off the command line and URL.
const replacing = homePort && has('replace-viewer');
const token = replacing ? await new Promise(resolve => process.once('message', resolve)) : crypto.randomBytes(16).toString('hex');
if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token)) throw Error('Invalid viewer session');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

// ---------- find the CLI that answers: Claude Code or Codex ----------
function which(cmd) {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  } catch { return []; }
}
/** Returns { cmd, args, path } to spawn, or null. Handles native installs, npm shims on Windows, and .js entry points. */
function resolveCli(candidates, npmEntry) {
  for (const c of candidates) {
    if (!c || !fs.existsSync(c)) continue;
    if (/\.(m?js)$/i.test(c)) return { cmd: process.execPath, args: [c], path: c };
    if (/\.(cmd|bat|ps1)$/i.test(c) || (process.platform === 'win32' && !path.extname(c))) {
      // npm shim: run its JS entry point with node directly (spawning .cmd files needs a shell)
      const cli = path.join(path.dirname(c), 'node_modules', ...npmEntry);
      if (fs.existsSync(cli)) return { cmd: process.execPath, args: [cli], path: c };
      const exe = c.replace(/\.(cmd|bat|ps1)$/i, '.exe');
      if (exe !== c && fs.existsSync(exe)) return { cmd: exe, args: [], path: exe };
      // newer npm installs ship a real program inside the package (bin/claude.exe) and no JS entry point; the shim beside it can't be spawned
      const pkgExe = path.join(path.dirname(c), 'node_modules', ...npmEntry.slice(0, 2), 'bin', path.basename(c).replace(/\.[^.]*$/, '') + '.exe');
      if (fs.existsSync(pkgExe)) return { cmd: pkgExe, args: [], path: pkgExe };
      continue;
    }
    return { cmd: c, args: [], path: c };
  }
  return null;
}
const HOME = process.env.HOME || process.env.USERPROFILE || '';
const given = (name) => { const p = opt(name, process.env['EVERSPEC_' + name.toUpperCase()]); return p ? [p] : null; };
/** The Codex desktop app keeps its CLI in a versioned folder; newest first. */
function codexApp() {
  if (process.platform === 'darwin') return ['/Applications/Codex.app/Contents/Resources/codex'];
  if (process.platform !== 'win32') return [];
  const base = path.join(process.env.LOCALAPPDATA || '', 'OpenAI', 'Codex', 'bin');
  try {
    return fs.readdirSync(base).map((d) => path.join(base, d, 'codex.exe')).filter((f) => fs.existsSync(f))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  } catch { return []; }
}
// The agents that can answer, one entry each: what it's called, how to find its CLI, how to
// run one request (run, below), and whether its answers are held to a schema (structured). Changing a
// blueprint from the map needs that, so Change is offered only with a structured engine. schemaFile: the
// CLI reads its schema from a file rather than the command line.
const ENGINES = {
  claude: {
    name: 'Claude Code CLI', structured: true,
    find: () => resolveCli(given('claude') || [
      ...which('claude'),
      path.join(HOME, '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude'),
      ...(process.platform === 'win32' ? [path.join(process.env.APPDATA || '', 'npm', 'claude.cmd')] : []),
    ], ['@anthropic-ai', 'claude-code', 'cli.js']),
    run: claudeRun,
  },
  codex: {
    name: 'Codex', structured: true, schemaFile: true,
    find: () => resolveCli(given('codex') || [...which('codex'), ...codexApp()], ['@openai', 'codex', 'bin', 'codex.js']),
    run: codexRun,
  },
};
// A build label, a path override or a parent session never opts a user into Ask.
const want = opt('engine', process.env.EVERSPEC_ENGINE || 'none');
if (want !== 'none' && !Object.hasOwn(ENGINES, want)) {
  console.error('✗ Unknown --engine or EVERSPEC_ENGINE.');
  process.exit(1);
}
const cli = ENGINES[want]?.find() || null;
const engine = cli ? want : null;
const canChange = !!ENGINES[engine]?.structured;
// Started from inside a Claude Code or Codex session? Don't let the CLI think it's nested in it.
function cliEnv() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^CLAUDE_?CODE_(SESSION|ENTRYPOINT|CHILD|MESSAGING|HOST|SDK)|^CLAUDECODE$|^CODEX_(THREAD_ID|SESSION_ID|TOOL_CALL_ID|CI$|SANDBOX)/.test(k)) delete env[k];
  return env;
}
let version = null;
if (cli) { try { version = execFileSync(cli.cmd, [...cli.args, '--version'], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim(); } catch {} }

// The page, the graph, and the instructions and answer schema (from query.mjs's inlined graph-query
// code). Loaded at start and again whenever the map is rebuilt.
// Build asks the same read-only engine for a proposed patch. It cannot apply it or run it.
const buildMode = {
  instructions: [
    'Produce a small reviewable implementation and tests for the accepted specification in this checkout.',
    'Inspect the relevant project files first. Return a unified git diff as patch, with relative paths and diff --git headers.',
    'Assess documentation impact for every affected component and resource. Include relevant changes to existing guides, contracts, architecture, engineering playbooks, operational runbooks and verification evidence in this patch. Explain any unchanged guidance in decisions.',
    'Respect .everspec/documentation.json. Propose ADRs or EDRs for significant tradeoffs. Link incidents to regression tests and recovery updates. Never invent rationale, mark a review accepted, change policy, or claim a recovery drill ran.',
    'Never edit files, execute generated code, deploy, install packages or commit. Omit credentials and private data.',
    'Return short, user-facing decisions tied to requirements and observable evidence, plus proposed checks.',
    'Do not include internal reasoning or tool transcripts. If blocked, explain the blocker and leave patch empty.',
  ].join(' '),
  schema: { type: 'object', additionalProperties: false, required: ['patch', 'decisions', 'checks', 'blocker'], properties: {
    patch: { type: 'string' }, decisions: { type: 'array', items: { type: 'string' } },
    checks: { type: 'array', items: { type: 'string' } }, blocker: { type: 'string' },
  } },
  file: path.join(here, '.cache', 'build-schema.json'),
};
const launcher = homePort ? { home: 'http://127.0.0.1:' + homePort, demo: has('demo') } : {};
if (homePort && !launcher.demo) launcher.spec = external ? '' : fs.readFileSync(path.join(root, 'spec.md'), 'utf8');
const inject = `<script>window.EVERSPEC_SERVER=${scriptJson({ token, cli: !!cli, engine, want, version, model: model || null, change: canChange, build: canChange, editor, ...launcher })};</script>`;
let page, G, core, MODES, projectConsole;
// Only the checkout entry point supplies these capabilities. Generated maps and exports stay standalone.
export function attachConsole(extension) {
  if (!homePort || projectConsole) throw Error('Expected a launcher session');
  projectConsole = extension;
  load();
  return {
    refresh: load,
    async restart() {
      if (!has('managed-viewer') || !process.connected || running.size) return false;
      // Keep existing connections (including the refresh response) until the
      // launcher has a working replacement on this exact loopback port.
      server.close();
      const ready = await new Promise(resolve => {
        process.once('message', result => resolve(result === 'replaced'));
        process.send({ type:'replace-viewer', token });
      });
      if (!ready) await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
      return ready;
    }
  };
}
function load() {
  const g = readJson(path.join(here, 'graph.json'));
  let html = projectConsole ? projectConsole.page(g) : fs.readFileSync(path.join(here, 'index.html'), 'utf8');
  if (projectConsole) html = html.replace('</body>', () => '<script>' + scriptCode(projectConsole.script) + '</script></body>');
  // Local viewing, reload and export need neither a model nor the agent's query code.
  page = withPolicy(html.replace('</head>', () => inject + '</head>'), 'local');
  G = g;
  if (!cli) return;
  const coreSrc = fs.readFileSync(path.join(here, 'query.mjs'), 'utf8').split('// ---- cli ----')[0];
  const c = new Function(`${coreSrc.replace(/^import .*$/gm, '')}; return { EVERSPEC_ANSWER_SCHEMA, EVERSPEC_FLOW_SCHEMA, EVERSPEC_CHANGE_SCHEMA, everspecAskInstructions, everspecFlowInstructions, everspecChangeInstructions, createGraphQuery };`)();
  c.q = c.createGraphQuery(g);
  core = c;
  // kinds of request: a question (answer + board), a new guided flow, and for a blueprint, a change to the
  // plan. Codex reads its schema from a file.
  MODES = {
    build: buildMode,
    ask: { instructions: core.everspecAskInstructions(G, 'cli'), schema: core.EVERSPEC_ANSWER_SCHEMA, file: path.join(here, '.cache', 'answer-schema.json') },
    flow: { instructions: core.everspecFlowInstructions(G, 'cli'), schema: core.EVERSPEC_FLOW_SCHEMA, file: path.join(here, '.cache', 'flow-schema.json') },
    ...(G.meta?.blueprint && canChange ? { change: { instructions: core.everspecChangeInstructions(G), schema: core.EVERSPEC_CHANGE_SCHEMA, file: path.join(here, '.cache', 'change-schema.json') } } : {}),
  };
  if (ENGINES[engine]?.schemaFile) {
    fs.mkdirSync(path.join(here, '.cache'), { recursive: true });
    for (const m of Object.values(MODES)) fs.writeFileSync(m.file, JSON.stringify(strict(m.schema)));
  }
}
/** OpenAI structured outputs want every property required and nothing extra; optional lists just come back empty. */
function strict(s) {
  if (s?.type === 'object' && s.properties) return { ...s, properties: Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, strict(v)])), required: Object.keys(s.properties), additionalProperties: false };
  if (s?.type === 'array') return { ...s, items: strict(s.items) };
  return s;
}
if (!homePort) load();

// ---------- open tabs: live reload, and idle shutdown ----------
const tabs = new Set();
let lastTab = Date.now();
const broadcast = (event, data = {}) => { for (const t of tabs) t.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
let reloadTimer = null;
fs.watchFile(path.join(here, homePort ? 'graph.json' : 'index.html'), { interval: 1000 }, (cur, prev) => {
  if (cur.mtimeMs === prev.mtimeMs) return;
  // build writes several files; wait for it to finish, and keep serving the old map if the new one is half-written
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => { try { load(); broadcast('reload'); console.log('map rebuilt: reloaded open tabs'); } catch {} }, 800);
});
if (idleExit) setInterval(() => { if (!tabs.size && !running.size && Date.now() - lastTab > idleExit) process.exit(0); }, 60000).unref();
const flowsFile = path.join(here, 'custom-flows.json');
const readFlows = () => { try { return readJson(flowsFile).flows || []; } catch { return []; } };

// ---------- asking ----------
const nameFor = (id) => { try { return core.q.brief(id)?.name || id; } catch { return id; } };
const running = new Map();
const rel = (p) => String(p || '').replace(/\\/g, '/').replace(root.replace(/\\/g, '/') + '/', '');
/** A shell command, in words: map lookups by name, then searches, file reads and listings. */
function describeCommand(command) {
  let c = String(command || '');
  // Codex wraps each command in a shell: bash -lc '…' or powershell.exe -Command "…"
  const wrapped = /\s-(?:l?c|Command)\s+(["'])([\s\S]*)\1\s*$/i.exec(c);
  if (wrapped) c = wrapped[2].replace(/\\(["'])/g, '$1');
  const cmds = c.split(/\s*(?:&&|;|\|\|?)\s*/).filter(Boolean);
  // agents often chain several lookups in one command; describe each one, by name
  const parts = cmds.map((x) => /query\.mjs\s+(\w+)\s*(.*)$/.exec(x)).filter(Boolean);
  if (parts.length) {
    const one = ([, cmd, rest]) => {
      const a = rest.replace(/--\w+\s+\S+/g, '').replace(/["']/g, '').trim();
      return { overview: 'Reading the map overview', find: a ? `Searching the map for "${a}"` : 'Searching the map', show: `Looking at ${a.split(/\s+/).map(nameFor).join(', ')}`, path: `Tracing a path ${a.split(/\s+/).map(nameFor).join(' → ')}` }[cmd] || 'Querying the map';
    };
    return parts.slice(0, 2).map(one).join(' · ') + (parts.length > 2 ? ` (+${parts.length - 2} more)` : '');
  }
  const first = cmds[0] || '';
  if (/^(rg|grep|git grep|Select-String|findstr)\b/i.test(first) && !/\s--files\b/.test(first)) {
    const pat = /\s(["'])(.+?)\1/.exec(first)?.[2] || /\s(?:-Pattern\s+)?([^\s-][^\s]*)/i.exec(first.replace(/^\S+(\s+-\S+)*/, ''))?.[1];
    return pat ? `Searching code for "${pat}"` : 'Searching code';
  }
  if (/^(rg\s.*--files|ls|dir|Get-ChildItem|gci|find|tree)\b/i.test(first)) return 'Listing files';
  if (/^(cat|type|Get-Content|gc|sed|head|tail|nl|more|less)\b/i.test(first)) {
    const file = [...first.matchAll(/[\w@.\\/-]+\.\w{1,6}\b/g)].map((m) => m[0]).pop();
    return file ? `Reading ${rel(file)}` : 'Reading a file';
  }
  return 'Running a command';
}
function describeTool(name, input = {}) {
  if (name === 'Bash') return describeCommand(input.command);
  // a long result the CLI saved to read back in parts lives outside the project
  if (name === 'Read') return /[\\/]tool-results[\\/]/.test(input.file_path || '') ? 'Reading the rest of a long file' : `Reading ${rel(input.file_path)}`;
  if (name === 'Grep') return `Searching code for "${input.pattern}"`;
  if (name === 'Glob') return `Listing ${input.pattern}`;
  return name;
}
function parseAnswer(ev) {
  if (ev.structured_output && typeof ev.structured_output === 'object') return ev.structured_output;
  const t = String(ev.result || '');
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  for (const cand of [t, fence?.[1], t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)]) { try { const v = JSON.parse(cand); if (v && typeof v === 'object') return v; } catch {} }
  return { title: 'Answer', answer: t, items: [] };
}
const failCode = (msg) => /not logged in|logged out|\/login|log ?in again|sign in|authenticat|unauthori[sz]ed|\b401\b/i.test(msg) ? 'not_logged_in'
  : /usage limit|rate limit|too many requests|\b429\b/i.test(msg) ? 'rate_limited' : 'cli_error';
// Claude Code: `claude -p` with read-only tools, answering in the schema; follow-ups resume its session
function claudeRun(body, mode) {
  const args = [...cli.args, '-p', '--output-format', 'stream-json', '--verbose',
    '--json-schema', JSON.stringify(mode.schema), '--append-system-prompt', mode.instructions,
    // Keep the agent out of the map's own generated files. everspec/index.html inlines the layout engine and
    // fonts (about 2 MB on one line), and reading it can push a single question past the context limit.
    '--disallowedTools', 'Read(everspec/index.html)', 'Read(everspec/serve.mjs)', 'Read(everspec/page-safety.mjs)', 'Read(everspec/.cache/**)',
    // No MCP servers: answers only read files and query the map, and the person's own servers (connectors,
    // plugins) would otherwise load every tool's description into each question, enough to make it
    // "Prompt is too long" before the question is read. The empty config is one argument, so no shell quoting.
    '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--tools', 'Read,Grep,Glob,Bash', '--allowedTools', 'Bash(node everspec/query.mjs:*)', 'Read', 'Grep', 'Glob'];
  if (body.session) args.push('--resume', String(body.session));
  if (model) args.push('--model', model);
  return {
    args, input: mode === buildMode ? body.question : String(body.question || '').slice(0, 4000),
    onEvent(ev, out) {
      if (ev.type === 'assistant') for (const c of ev.message?.content || []) if (c.type === 'tool_use') out.progress(describeTool(c.name, c.input));
      if (ev.type !== 'result') return;
      if (ev.is_error) out.fail(String(ev.result || ev.subtype || 'Claude Code reported an error'));
      else out.answer({ ...parseAnswer(ev), session: ev.session_id });
    },
  };
}
// Codex: `codex exec` in its read-only sandbox, answering in the schema. Runs are ephemeral (nothing lands
// in the person's Codex history), so a follow-up carries the last few questions and answers with it.
const convos = new Map();
function codexRun(body, mode) {
  const session = convos.has(body.session) ? body.session : crypto.randomBytes(8).toString('hex');
  const turns = convos.get(session) || [];
  const question = mode === buildMode ? body.question : String(body.question || '').slice(0, 4000);
  const earlier = turns.length ? `\n\nEarlier in this conversation:\n${turns.map((t) => `Q: ${t.q}\nA: ${t.a}`).join('\n\n')}` : '';
  const args = [...cli.args, 'exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral',
    '--output-schema', mode.file, '-C', root];
  if (model) args.push('--model', model);
  args.push('-');
  let last = '', error = '';
  return {
    args, input: `${mode.instructions}${earlier}\n\nThe question:\n${question}`,
    onEvent(ev, out) {
      if (ev.type === 'item.started' && ev.item?.type === 'command_execution') out.progress(describeCommand(ev.item.command));
      if (ev.type === 'item.completed' && ev.item?.type === 'agent_message') last = String(ev.item.text || '');
      if (ev.type === 'error') error = String(ev.message || error);
      if (ev.type === 'turn.failed') out.fail(String(ev.error?.message || error || 'Codex reported an error'));
      if (ev.type === 'turn.completed') {
        const a = parseAnswer({ result: last });
        if (mode !== buildMode) convos.set(session, [...turns, { q: question.slice(0, 500), a: String(a.answer || '').slice(0, 1500) }].slice(-4));
        out.answer({ ...a, session });
      }
    },
    lastError: () => error,
  };
}
const CLOSED = Symbol('closed'); // the browser went away mid-request
/** Runs the agent once for a request and resolves with its answer, streaming progress through `send`. */
function runAgent(res, send, body) {
  return new Promise((resolve, reject) => {
    const run = ENGINES[engine].run(body, MODES[body.mode] || MODES.ask);
    const child = spawn(cli.cmd, run.args, { cwd: root, env: cliEnv(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const id = crypto.randomBytes(6).toString('hex');
    running.set(id, child);
    send('start', { id });
    child.stdin.on('error', () => {}); // early CLI exit is reported by close
    child.stdin.end(run.input);
    child.stdout.setEncoding('utf8');
    let buf = '', stderr = '', done = false;
    // working out and writing a whole updated plan has long stretches with nothing to report: say so after a quiet spell
    let quiet = null, said = '';
    const say = (text) => { if (!done && text !== said) { said = text; send('progress', { text }); } };
    const hush = () => { clearTimeout(quiet); if (body.mode === 'change' && !done) quiet = setTimeout(() => say('Working on the updated plan'), 12000); };
    const out = {
      progress: (text) => { if (!done) { say(text); hush(); } },
      answer: (data) => { if (!done) { done = true; clearTimeout(quiet); resolve(data); } },
      fail: (message) => { if (!done) { done = true; clearTimeout(quiet); reject(new Error(message)); } },
    };
    hush();
    child.stdout.on('data', (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line) continue;
        let ev; try { ev = JSON.parse(line); } catch { continue; }
        run.onEvent(ev, out);
      }
    });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
    child.on('error', (e) => out.fail(e.message));
    child.on('close', (code) => {
      running.delete(id);
      out.fail(run.lastError?.() || stderr.trim() || `${engine} exited with code ${code}`);
    });
    // the browser went away (closed tab, Stop): don't leave the CLI working. Note req 'close' fires as soon as
    // the body is read, so watch the response instead.
    res.on('close', () => { if (!done) { done = true; clearTimeout(quiet); child.kill(); reject(CLOSED); } });
  });
}
// Only publish action categories. Search terms, raw tool arguments and stderr can contain secrets.
async function proposeBuild(res, send, body) {
  const reject = (message) => send('failure', { code: 'build_error', message });
  try {
    if (!canChange || body.accepted !== true || typeof body.question !== 'string' ||
        !body.question.trim() || body.question.length > 64000) return reject('Review and accept a valid specification first.');
    if (body.mapAt !== G.meta.generatedAt) return reject('The map changed. Reload and review the new specification.');
    const progress = (event, data) => {
      if (event !== 'progress') return;
      const text = /^Reading /.test(data.text) ? 'Reading project context' : /^Searching /.test(data.text) ? 'Searching for related code'
        : /^Listing /.test(data.text) ? 'Listing project files' : 'Inspecting the local project';
      send(event, { text });
    };
    const answer = await runAgent(res, progress, { question: body.question, mode: 'build' });
    if (body.mapAt !== G.meta.generatedAt) return reject('The map changed during the build. Review the new specification.');
    const lines = (list) => Array.isArray(list) && list.length <= 40 && list.every((s) => typeof s === 'string' && s.length <= 1000);
    if (typeof answer.patch !== 'string' || answer.patch.length > 1000000 || !lines(answer.decisions) ||
        !lines(answer.checks) || typeof answer.blocker !== 'string' || answer.blocker.length > 1000) {
      return reject('The harness did not return a valid build proposal.');
    }
    const { patch, decisions, checks, blocker } = answer;
    send('answer', { patch, decisions, checks, blocker });
  } catch (e) {
    if (e !== CLOSED) reject('The local harness stopped before returning a proposal. Check its configuration and retry.');
  } finally { res.end(); }
}
function ask(req, res, body) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  if (!cli) { send('failure', { code: 'cli_missing', message: `${ENGINES[want].name} not found.` }); return res.end(); }
  if (body.mode === 'change') return changePlan(res, send, body);
  if (body.mode === 'build') return proposeBuild(res, send, body);
  runAgent(res, send, body)
    .then((a) => send('answer', a), (e) => { if (e !== CLOSED) send('failure', { code: failCode(e.message), message: e.message }); })
    .finally(() => res.end());
}

// ---------- changing a blueprint from the map ----------
// The agent stays read-only: it returns the whole updated plan.json and architecture.json, and this server
// checks them with the skill's plan.mjs and build.mjs (build.mjs records where they are), saves them and
// redraws the map, which reloads every open tab. Each change keeps the files it replaced, for Undo.
const historyDir = path.join(here, '.cache', 'history');
const PLAN_FILES = ['plan.json', 'architecture.json', 'recent-work.json'];
let changing = false;
function snapshot() {
  const dir = path.join(historyDir, Date.now().toString(36));
  fs.mkdirSync(dir, { recursive: true });
  for (const f of PLAN_FILES) if (fs.existsSync(path.join(here, f))) fs.copyFileSync(path.join(here, f), path.join(dir, f));
  for (const old of fs.readdirSync(historyDir).sort().slice(0, -20)) fs.rmSync(path.join(historyDir, old), { recursive: true, force: true });
  return dir;
}
function restore(dir) {
  for (const f of PLAN_FILES) { const from = path.join(dir, f), to = path.join(here, f); if (fs.existsSync(from)) fs.copyFileSync(from, to); else fs.rmSync(to, { force: true }); }
}
/** Runs one of the skill's scripts on this project; throws with its output when it fails. */
function skillScript(name, ...args) {
  let dir;
  try { dir = readJson(path.join(here, '.cache', 'skill.json')).dir; } catch {}
  if (!dir || !fs.existsSync(path.join(dir, 'scripts', name))) throw new Error('This map’s server can’t find the Everspec scripts. Rebuild the map, then try again.');
  try { return execFileSync(process.execPath, [path.join(dir, 'scripts', name), root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 120000 }); }
  catch (e) { throw Object.assign(new Error(String(e.stdout || '') + String(e.stderr || '') || e.message), { checks: true }); }
}
/** The "  - …" lines under the scripts' "✗ N error(s)" heading (warnings follow under "!"). */
function problems(text) {
  const out = [];
  let inErrors = false;
  for (const l of String(text || '').split('\n')) {
    if (/^✗/.test(l)) inErrors = true;
    else if (/^\S/.test(l)) inErrors = false;
    else if (inErrors && /^\s+- /.test(l)) out.push(l.trim().slice(2));
  }
  return out;
}
/** Checks and saves an updated plan. Returns { ok, undo } or { errors } with nothing changed. */
function applyChange(data, request, lastTry) {
  const parse = (name, text) => { try { const v = JSON.parse(String(text || '')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } };
  const plan = parse('plan', data.plan), arch = parse('architecture', data.architecture);
  if (!plan || !arch) return { errors: [`${!plan ? 'plan' : 'architecture'} isn't a complete JSON object`] };
  const snap = snapshot();
  const write = (f, v) => fs.writeFileSync(path.join(here, f), JSON.stringify(v, null, 2) + '\n');
  try {
    write('plan.json', plan);
    write('architecture.json', arch);
    const items = (Array.isArray(data.changes) ? data.changes : []).filter((c) => c && typeof c.ref === 'string').map((c) => ({ ref: c.ref, change: c.change === 'changed' ? 'changed' : 'new', note: String(c.note || '') }));
    // the Recent work panel shows plain text: the summary's first paragraph, without Markdown marks
    const plain = String(data.summary || '').split(/\n\s*\n/)[0].replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
    write('recent-work.json', { updatedAt: new Date().toISOString(), tasks: [{ title: String(data.title || 'Changed the plan').slice(0, 80), request, summary: plain, status: 'planned, not built', items }] });
    skillScript('plan.mjs');
    const check = skillScript('build.mjs', '--check');
    const unassigned = +(/(\d+) unassigned/.exec(check)?.[1] || 0);
    if (unassigned && !lastTry) throw Object.assign(new Error(''), { checks: true, list: [`${unassigned} planned file(s) fall under no node's paths in architecture.json (add or widen globs)`] });
    skillScript('build.mjs', '--no-claude-md');
    return { ok: true, undo: path.basename(snap) };
  } catch (e) {
    restore(snap);
    fs.rmSync(snap, { recursive: true, force: true });
    try { skillScript('plan.mjs'); } catch {}
    if (!e.checks) throw e;
    return { errors: e.list || problems(e.message).slice(0, 12).concat(problems(e.message).length ? [] : [e.message.trim().split('\n').pop()]) };
  }
}
async function changePlan(res, send, body) {
  const request = String(body.question || '').slice(0, 4000);
  if (!MODES.change) { send('failure', { code: 'cli_error', message: G.meta?.blueprint ? `${ENGINES[engine].name} can't change a plan from the map.` : 'Only a blueprint can be changed from the map.' }); return res.end(); }
  if (changing) { send('failure', { code: 'busy', message: 'Another change to this plan is still being made. Try again when it’s done.' }); return res.end(); }
  changing = true;
  let session, errors = null;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const question = errors
        ? `Your updated plan didn't pass the checks, so nothing was saved:\n${errors.map((e) => `- ${e}`).join('\n')}\n\nFix these and reply again with the complete files. The request was: ${request}`
        : request;
      const data = await runAgent(res, send, { question, session, mode: 'change' });
      session = data.session || session;
      send('progress', { text: 'Checking the updated plan' });
      const r = applyChange(data, request, attempt === 1);
      if (r.ok) {
        console.log(`plan changed: ${data.title || request.slice(0, 60)}`);
        send('answer', { title: String(data.title || ''), summary: String(data.summary || ''), changes: (data.changes || []).length, followups: Array.isArray(data.followups) ? data.followups.map(String).slice(0, 3) : [], undo: r.undo });
        return;
      }
      errors = r.errors;
      send('progress', { text: `Fixing ${errors.length === 1 ? 'a problem' : `${errors.length} problems`} the checks found` });
    }
    send('failure', { code: 'change_invalid', message: `The updated plan didn't pass the checks, so nothing changed:\n${errors.slice(0, 6).map((e) => `- ${e}`).join('\n')}` });
  } catch (e) {
    if (e !== CLOSED) send('failure', { code: failCode(String(e.message || e)), message: String(e.message || e) });
  } finally { changing = false; res.end(); }
}
/** Puts back the files a change replaced (the newest first), and redraws. */
function undoChange() {
  const all = fs.existsSync(historyDir) ? fs.readdirSync(historyDir).sort() : [];
  if (!all.length) return { ok: false, error: 'Nothing to undo.' };
  const dir = path.join(historyDir, all[all.length - 1]);
  restore(dir);
  try { skillScript('plan.mjs'); skillScript('build.mjs', '--no-claude-md'); } catch (e) {
    console.error(`✗ Undo couldn't redraw the plan: ${e.message || e}`);
    return { ok: false, error: 'Couldn’t redraw the previous plan. The details are in the map server’s output.' };
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return { ok: true, left: all.length - 1 };
}

// ---------- http ----------
const server = http.createServer((req, res) => {
  // only this machine's own names: a website that points its domain at 127.0.0.1 (DNS rebinding) would
  // otherwise count as the same origin as the map, and could read its token from the page
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(String(req.headers.host || '').toLowerCase())) { res.writeHead(403); return res.end('unknown host'); }
  const url = new URL(req.url, `http://${req.headers.host}`);
  const sameOrigin = !req.headers.origin || req.headers.origin === `http://${req.headers.host}`;
  if (url.pathname.startsWith('/api/')) {
    // EventSource can't send headers, so the events stream takes the token in the query string
    const given = req.headers['x-everspec-token'] || (url.pathname === '/api/events' ? url.searchParams.get('token') : null);
    if (!sameOrigin || given !== token) { res.writeHead(403); return res.end(); }
    if (projectConsole && url.pathname === '/api/console') return projectConsole.handle(req, res, G);
    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 1000\n\n'); // reconnect quickly after a restart
      tabs.add(res);
      req.on('close', () => { tabs.delete(res); lastTab = Date.now(); });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/status') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ tabs: tabs.size, pid: process.pid, hash: selfHash, root, editor, want, console:projectConsole?.status })); }
    if (req.method === 'GET' && url.pathname === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ cli: !!cli, engine, want, version, path: cli?.path || null })); }
    // requested flows are saved next to the map; build.mjs folds them into graph.json
    if (url.pathname === '/api/improvements' || url.pathname === '/api/build-outcome') {
      const outcome = url.pathname === '/api/build-outcome';
      const send = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(body));
      };
      if (!outcome && req.method === 'GET') return send(200, improvements(here));
      if (req.method !== 'POST') return send(405, {});
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', data => { if (raw.length <= 12000) raw += data; });
      req.on('end', () => {
        if (raw.length > 12000) return send(413, {});
        let body;
        try { body = JSON.parse(raw); } catch { return send(400, {}); }
        if (outcome) {
          if (!['starter', 'implementation'].includes(body?.mode) || typeof body.ok !== 'boolean') return send(400, {});
          try { recordBuildEvent(here, body.mode, body.ok); return send(201, improvements(here)); }
          catch { return send(500, {}); }
        }
        try { send(201, recordDecision(here, body)); }
        catch { send(409, { error: 'Check the fields, refresh the latest evidence and retry. Nothing can be saved to an unavailable or closed case.' }); }
      });
      return;
    }
    if (url.pathname === '/api/flows') {
      if (req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ flows: readFlows() })); }
      if (req.method === 'POST' || req.method === 'DELETE') {
        let raw = '';
        req.on('data', (d) => { raw += d; if (raw.length > 50000) req.destroy(); });
        req.on('end', () => {
          let body = {}; try { body = JSON.parse(raw); } catch {}
          let flows = readFlows().filter((x) => x.id !== body.id && x.id !== body.flow?.id);
          if (req.method === 'POST' && body.flow?.id && Array.isArray(body.flow.steps)) flows.push({ ...body.flow, createdAt: new Date().toISOString() });
          fs.writeFileSync(flowsFile, JSON.stringify({ flows }, null, 2) + '\n');
          res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ flows }));
        });
        return;
      }
    }
    if (url.pathname === '/api/health/dismissed') {
      if (req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ dismissed: readDismissed() })); }
      if (req.method === 'POST' || req.method === 'DELETE') {
        let raw = '';
        req.on('data', (d) => { raw += d; if (raw.length > 100000) req.destroy(); });
        req.on('end', () => {
          let body = {}; try { body = JSON.parse(raw); } catch {}
          if (typeof body.id !== 'string') { res.writeHead(400); return res.end(); }
          const dismissed = readDismissed().filter((x) => x.id !== body.id);
          if (req.method === 'POST') dismissed.push(cleanDismissal(body));
          fs.writeFileSync(dismissedFile, JSON.stringify({ dismissed }, null, 2) + '\n');
          res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ dismissed }));
        });
        return;
      }
    }
    if (canChange && req.method === 'POST' && url.pathname === '/api/plan/undo') {
      const r = changing ? { ok: false, error: 'A change is still being made.' } : undoChange();
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (req.method === 'POST' && url.pathname === '/api/cancel') { for (const c of running.values()) c.kill(); res.writeHead(204); return res.end(); }
    if (req.method === 'POST' && url.pathname === '/api/export') {
      let raw = '';
      req.on('data', (d) => { raw += d; if (raw.length > 500000) req.destroy(); });
      req.on('end', () => {
        let body = {}; try { body = JSON.parse(raw); } catch {}
        try {
          const x = exportMap(Array.isArray(body.include) ? body.include.map(String) : EXPORT_DEFAULT, cleanFlows(body.flows));
          res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Content-Disposition': `attachment; filename="${x.name}"`, 'Cache-Control': 'no-store' });
          res.end(x.html);
        } catch (e) {
          console.error(`✗ Couldn't export the map: ${e.message}`);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.plain ? e.message : 'The map’s server couldn’t export it. The details are in its output.' }));
        }
      });
      return;
    }
    if (want !== 'none' && req.method === 'POST' && url.pathname === '/api/ask') {
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (d) => { raw += d; if (raw.length > 400000) req.destroy(); });
      req.on('end', () => {
        let body;
        try { body = JSON.parse(raw); } catch {}
        if (!body || typeof body !== 'object' || Array.isArray(body) || (body.mode !== 'build' && raw.length > 20000)) {
          res.writeHead(400); return res.end();
        }
        ask(req, res, body);
      });
      return;
    }
    res.writeHead(404); return res.end();
  }
  if (url.pathname === '/' || url.pathname === '/index.html') { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' }); return res.end(page); }
  if (homePort) {
    if (url.pathname === '/graph.json') { res.writeHead(200, { 'Content-Type':'application/json' }); return res.end(JSON.stringify(G)); }
    res.writeHead(404); return res.end();
  }
  let file;
  try { file = path.join(here, decodeURIComponent(url.pathname)); } catch { res.writeHead(400); return res.end('bad address'); }
  // inside this folder only: a neighbour like ../everspec-old/ also starts with this folder's path
  if (!file.startsWith(here + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
// another map (or anything else) on the port: take the next free one
let port = wantPort;
server.on('error', (e) => {
  // Windows may reserve a whole port range. Let the OS select an available port.
  if (e.code === 'EACCES' && !replacing && port && !has('port')) { port=0; server.listen(port,'127.0.0.1'); return; }
  if (e.code === 'EADDRINUSE' && !replacing && port < wantPort + 20) { port++; server.listen(port, '127.0.0.1'); return; }
  console.error(`✗ Couldn't start the map server: ${e.message}`);
  process.exit(1);
});
server.listen(port, '127.0.0.1');
server.once('listening', () => {
  port = server.address().port;
  const u = `http://127.0.0.1:${port}`;
  try {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    const tmp = stateFile + '.' + crypto.randomUUID();
    fs.writeFileSync(tmp, JSON.stringify({ pid: process.pid, port, url: u, token, hash: selfHash, startedAt: new Date().toISOString() }, null, 2), {flag:'wx',mode:0o600});
    fs.renameSync(tmp,stateFile);
  } catch {}
  const forget = () => { try { if (readState()?.pid === process.pid) fs.unlinkSync(stateFile); } catch {} };
  process.on('exit', forget);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));
  console.log(`Everspec: ${u}`);
  if (homePort) process.send(u);
  if (want !== 'none') console.log(cli
    ? `asking via ${ENGINES[engine].name} ${version || ''} (${cli.path})${model ? `, model ${model}` : ''}`
    : `${ENGINES[want].name} not found. Ask is disabled.`);
  if (!has('no-open')) {
    const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
    spawn(opener[0], opener[1], { stdio: 'ignore', detached: true, windowsHide: true })
      .on('error', () => console.warn('Open the map using the URL above.')).unref();
  }
});
