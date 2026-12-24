// Static evidence only. Never evaluate a template, load a stack, or keep configuration values.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { discover, listGitFiles, HARD_IGNORE_DIRS, isMapDir, MAP_DIR } from './common.mjs';
import { maskSecrets } from './health.mjs';
import { parseYaml } from './serverless.mjs';

const DOC = /\.(?:md|mdx|markdown|rst|txt)$/i;
const CDK = /\.(?:[cm]?[jt]sx?|py)$/i;
const NAME = /^[a-zA-Z_][\w.-]{0,119}$/;
const TYPE = /^[a-zA-Z_][\w. ·:/-]{0,139}$/;

export function infrastructureFile(p) {
  if (/(^|\/)(?:\.terraform|cdk\.out|vendor|__tests__|tests?|fixtures?|node_modules)(\/|$)|\.(?:spec|test)\.[^.]+$/i.test(p)) return false;
  return DOC.test(p) || CDK.test(p) || /\.(?:tf|tf\.json|bicep|ya?ml|template\.json|cfn\.json)$/i.test(p);
}

// A small lexer keeps braces in strings, comments and nested blocks out of declaration matching.
// Quoted tokens are eligible as names only in the declaration slots below.
function lex(src, hashComments, startLine) {
  const out = [];
  const re = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|#[^\n]*|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|[\w$-]+|[^\s]/g;
  let line = startLine, pos = 0;
  for (const m of src.matchAll(re)) {
    while (pos < m.index) if (src[pos++] === '\n') line++;
    const t = m[0];
    if (t.startsWith('//') || t.startsWith('/*') || (hashComments && t.startsWith('#'))) continue;
    out.push({ t, line });
  }
  return out;
}
const unquote = (v = '') => /^['"]/.test(v) ? v.slice(1, -1) : v;
const identifier = (v) => typeof v === 'string' && NAME.test(v);
function matching(tokens, i, open, close) {
  let depth = 0;
  for (; i < tokens.length; i++) {
    if (tokens[i].t === open) depth++;
    if (tokens[i].t === close && !--depth) return i;
  }
  return -1;
}

// Find only symbolic references, including references inside interpolated strings.
// Resolution is deferred so forward declarations and Terraform's multi-file modules work.
function references(body, tf) {
  const refs = new Set();
  const add = (s) => {
    if (tf) {
      for (const m of s.matchAll(/\b(?:data\.)?[\w-]+\.[\w-]+/g)) refs.add(m[0]);
    } else {
      for (const m of s.matchAll(/\b[\w-]+/g)) refs.add(m[0]);
    }
  };
  for (let i = 0; i < body.length; i++) {
    const { t } = body[i];
    if (/^["'\x60]/.test(t)) {
      for (const m of t.matchAll(/\$\{([^{}]+)\}/g)) add(m[1]);
    } else if (identifier(t) && (body[i - 1]?.t !== '.' || ['self', 'this'].includes(body[i - 2]?.t))
        && ![':', '='].includes(body[i + 1]?.t)) {
      if (!tf) refs.add(t);
      else if (body[i + 1]?.t === '.') add(body.slice(i, i + (t === 'data' ? 5 : 3)).map((x) => x.t).join(''));
    }
  }
  return refs;
}

function declarations(src, lang, line, emit) {
  const tf = lang === 'tf';
  const tokens = lex(src, tf || lang === 'py', line);
  const at = (i) => tokens[i]?.t;
  let stack = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = at(i);
    if (tf || lang === 'bicep') {
      if (t !== 'resource' && t !== 'module' && !(tf && t === 'data')) continue;
      const module = t === 'module';
      const name = unquote(at(i + (tf && !module ? 2 : 1)));
      const type = module ? 'Module' : unquote(at(i + (tf ? 1 : 2))).split('@')[0];
      let j = i + (tf && module ? 2 : 3);
      if (!tf) {
        if (at(j) === 'existing') j++;
        if (at(j++) !== '=') continue;
        if (at(j) === 'if' && at(j + 1) === '(') j = matching(tokens, j + 1, '(', ')') + 1;
      }
      if (at(j) !== '{' && (tf || at(j) !== '[')) continue;
      const end = matching(tokens, j, at(j), at(j) === '{' ? '}' : ']');
      if (end < 0) break;
      const key = !tf ? name : module ? 'module.' + name : (t === 'data' ? 'data.' : '') + type + '.' + name;
      emit(tf ? 'Terraform' : 'Bicep', key, name, t === 'data' ? 'Data · ' + type : type,
        references(tokens.slice(j + 1, end), tf), tokens[i].line);
      i = end;
      continue;
    }
    // CDK construct calls have a scope and a literal construct ID. Restrict them to stack sources.
    if (t === 'class') stack = at(i + 1);
    if (t !== '(' || !['this', 'self'].includes(at(i + 1)) || at(i + 2) !== ',') continue;
    const name = at(i + 3);
    if (!/^['"]/.test(name) || !/^[A-Z]/.test(at(i - 1))) continue;
    let j = i - 1;
    while (j >= 2 && at(j - 1) === '.' && identifier(at(j - 2))) j -= 2;
    const type = tokens.slice(j, i).map((x) => x.t).join('');
    if (lang !== 'py' && at(--j) !== 'new') continue;
    const variable = at(j - 1) === '=' && identifier(at(j - 2)) ? at(j - 2) : null;
    const end = matching(tokens, i, '(', ')');
    if (end < 0) break;
    emit('CDK', unquote(name), unquote(name), type, references(tokens.slice(i + 4, end), false),
      tokens[j].line, stack, variable);
    i = end;
  }
}

function template(obj, emit) {
  if (!obj || typeof obj !== 'object') return;
  for (const [name, r] of Object.entries(obj.Resources || {})) {
    if (typeof r?.Type !== 'string' || !r.Type.includes('::')) continue;
    const refs = new Set([r.DependsOn].flat());
    // YAML aliases can share subtrees. Visit each object only once.
    const seen = new Set(), todo = [r.Properties];
    while (todo.length) {
      const v = todo.pop();
      if (typeof v === 'string') {
        for (const m of v.matchAll(/(?:!(?:Ref|GetAtt)\s+|\$\{)([\w-]+)/g)) refs.add(m[1]);
      } else if (v && typeof v === 'object' && !seen.has(v)) {
        seen.add(v);
        if (v.Ref) refs.add(v.Ref);
        const attr = v['Fn::GetAtt'];
        if (attr) refs.add(Array.isArray(attr) ? attr[0] : String(attr).split('.')[0]);
        for (const child of Object.values(v)) todo.push(child);
      }
    }
    emit('CloudFormation', name, name, r.Type, refs);
  }
  if (obj.apiVersion && obj.kind && obj.metadata?.name) {
    const name = obj.metadata.name;
    emit('Kubernetes', obj.kind + '/' + name, name, obj.kind, [], null, obj.metadata.namespace || '');
  }
}

function manifests(src, lang, emit) {
  if (lang === 'tf.json') {
    const obj = JSON.parse(src);
    for (const section of ['resource', 'data', 'module']) {
      const groups = section === 'module' ? { module: obj.module } : obj[section];
      for (const [type, entries] of Object.entries(groups || {})) {
        for (const [name, body] of Object.entries(entries || {})) {
          const key = (section === 'data' ? 'data.' : '') + type + '.' + name;
          const refs = new Set();
          for (const expr of JSON.stringify(body).matchAll(/\$\{([^{}]+)\}/g)) {
            for (const ref of expr[1].matchAll(/\b(?:data\.)?[\w-]+\.[\w-]+/g)) refs.add(ref[0]);
          }
          if (Array.isArray(body?.depends_on)) for (const ref of body.depends_on) refs.add(ref);
          emit('Terraform', key, name, section === 'data' ? 'Data · ' + type : type, refs);
        }
      }
    }
  } else if (lang === 'json') template(JSON.parse(src), emit);
  else for (const doc of src.split(/^---[ \t]*\r?$/m)) {
    if (!/^(?:services|Resources|apiVersion):/m.test(doc)) continue;
    const obj = parseYaml(doc);
    if (lang !== 'compose') template(obj, emit);
    if (lang === 'compose' && obj?.services) {
      for (const [name, service] of Object.entries(obj.services)) {
        if (!service || typeof service !== 'object') continue;
        const deps = service.depends_on;
        emit('Compose', name, name, 'Service', Array.isArray(deps) ? deps : Object.keys(deps || {}));
      }
    }
  }
}

// Only an explicit Infrastructure section counts. Ordinary prose and unrelated examples are not a topology.
function documentation(src, read, emit) {
  let heading = 0, fence = '', start, lang;
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].trim();
    if (fence) {
      if (text.startsWith(fence)) {
        if (heading && lang) read(lines.slice(start, i).join('\n'), lang, start + 1);
        fence = '';
      }
      continue;
    }
    const block = /^(\x60{3,}|~{3,})\s*([\w.-]*)/.exec(text);
    if (block) { fence = block[1]; lang = block[2].toLowerCase(); start = i + 1; continue; }
    const title = /^(#{1,6})\s+(.+)$/.exec(text);
    if (title && title[1].length <= heading) heading = 0;
    if (title && /^(?:infrastructure|deployment architecture)\b/i.test(title[2])) heading = title[1].length;
    if (/^(?:infrastructure|deployment architecture|infrastructure as code)\s*:?$/i.test(text)) heading = 1;
    if (!heading) continue;
    const bullet = /^[-*]\s+([\w.-]+)\s+\(([^)]+)\)(?:\s*->\s*(.+))?$/.exec(text);
    const cells = text.startsWith('|') ? text.slice(1).split('|').map((s) => s.trim().replace(/\x60/g, '')) : [];
    const [name, type, deps] = bullet ? bullet.slice(1) : cells;
    if (!name || !type || (/^(?:resource|name|service)$/i.test(name) && /^type$/i.test(type))) continue;
    emit('Documentation', name, name, type, (deps || '').split(',').map((s) => s.trim()), i + 1);
  }
}

export function createInfrastructure() {
  const resources = new Map(), symbols = new Map(), pending = [];
  function add(file, src) {
    if (!src || !infrastructureFile(file) || src.includes('\0')) return;
    const documented = DOC.test(file);
    const emit = (tool, key, name, type, refs, line, stack = '', variable) => {
      if (!identifier(name) || typeof type !== 'string' || !TYPE.test(type)) return;
      if (maskSecrets(name) !== name || maskSecrets(type) !== type) return;
      const scope = JSON.stringify([tool, tool === 'Terraform' && !documented ? path.posix.dirname(file) : file, stack]);
      const id = 'i:' + createHash('sha256').update(scope + ':' + key).digest('hex').slice(0, 16);
      if (!resources.has(id)) resources.set(id, { id, name, type, tool, path: file, ...(line ? { line } : {}), ...(documented ? { documented } : {}) });
      if (!symbols.has(scope)) symbols.set(scope, new Map());
      const table = symbols.get(scope);
      table.set(variable || key, id);
      pending.push({ id, table, refs });
    };
    const read = (text, lang, line) => {
      if (lang === 'terraform' || lang === 'hcl') lang = 'tf';
      if (lang === 'python') lang = 'py';
      if (lang === 'tf' || lang === 'bicep') declarations(text, lang, line, emit);
      else if (/^(?:[cm]?[jt]sx?|typescript|javascript|py|cdk)$/.test(lang)) {
        if (lang === 'cdk' || /(?:['"](?:aws-cdk(?:-lib)?|cdktf|@aws-cdk\/)|\b(?:from|import)\s+(?:aws_cdk|cdktf)\b)/.test(text)) declarations(text, lang, line, emit);
      } else if (/^(?:ya?ml|compose|json|tf\.json)$/.test(lang)) {
        try { manifests(text, lang, emit); } catch { /* Incomplete or unsupported template. */ }
      }
    };
    if (documented) documentation(src, read, emit);
    else read(src, /(?:^|\/)(?:docker-)?compose(?:[.-][\w.-]+)?\.ya?ml$/i.test(file) ? 'compose'
      : /\.tf\.json$/i.test(file) ? 'tf.json' : file.split('.').pop().toLowerCase(), 1);
  }
  function finish() {
    const links = new Map();
    for (const { id: a, table, refs } of pending) for (const ref of refs) {
      const b = table.get(ref);
      if (b && a !== b) links.set(a + '>' + b, { a, b });
    }
    return { resources: [...resources.values()], links: [...links.values()] };
  }
  return { add, finish };
}

// Workflow builds need only supported inputs. Reuse the scanner's local project boundaries
// and Git ignore rules without running the application scanner or writing a scan cache.
export function workflowInfrastructure(root, outDir, ignore) {
  const result = createInfrastructure();
  const { repos, loose } = discover(root);
  const paths = new Set(loose);
  for (const r of repos) {
    for (const file of listGitFiles(r.abs).files || []) paths.add(r.path === '.' ? file : r.path + '/' + file);
  }
  for (const file of paths) {
    if (!infrastructureFile(file) || ignore.some((g) => g.test(file))) continue;
    if (file.split('/').some((s, i, parts) => HARD_IGNORE_DIRS.has(s) ||
      (s === MAP_DIR && isMapDir(path.join(root, ...parts.slice(0, i + 1)))))) continue;
    const abs = path.join(root, file);
    if (abs.startsWith(outDir + path.sep)) continue;
    let src;
    try {
      const st = fs.lstatSync(abs);
      if (!st.isFile() || st.size > 2 * 1024 * 1024) continue;
      src = fs.readFileSync(abs, 'utf8');
    } catch { continue; }
    result.add(file, src);
  }
  return result.finish();
}
