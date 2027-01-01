// A review binds the declared implementation, guidance and exceptions together.
// No timestamps, Git history, generated output, shell commands or network access required.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { maskSecrets } from './health.mjs';
import { listGitFiles } from './common.mjs';

const policy = '.everspec/documentation.json';
const required = ['overview', 'technical', 'architecture', 'playbook', 'runbook', 'verification'];
const record = /^(ADR|EDR|INC)-\d+$/;
const states = ['Missing', 'Stale', 'Proposed', 'Unverified', 'Current', 'Not applicable'];
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 500 && maskSecrets(v) === v;
const hash = data => createHash('sha256').update(data).digest('hex');
const fingerprint = parts => hash(JSON.stringify(parts));
const validId = id => text(id) && /^(n|i):[\w.-]+$/.test(id);
const useful = s => s.split('\n').some(line => /[\p{L}\p{N}]/u.test(line) && !/^\s*(?:#|Status:|TODO\b|TBD\b|Pending\b|FIXME\b)/i.test(line));
const explained = v => text(v) && useful(v);

// Reject links in *every* segment before walking a directory or reading a file.
// Bound work even for untrusted manifests discovered during an ordinary build.
export function projectReader(root, manifestPath = policy) {
  let bytes = 0, entries = 0, preview = 0;
  const cache = new Map(), sources = new Map();
  function inspect(file) {
    if (typeof file !== 'string' || file.length > 512 || /[\\:\x00-\x1f]/.test(file)) throw Error();
    let current = root, stat;
    for (const part of file.split('/')) {
      if (!part || /[. ]$/.test(part) || /^(?:\.git|node_modules|\.env(?:\..*)?)$/i.test(part)) throw Error();
      current = path.join(current, part);
      stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) throw Error();
    }
    return stat;
  }
  function read(file, stat, limit) {
    if (!stat.isFile() || stat.size > limit || (bytes += stat.size) > 128 * 1024 * 1024) throw Error();
    const data = fs.readFileSync(path.join(root, file));
    if (data.includes(0)) return data;
    const decoded = data.toString('utf8');
    return decoded.includes('\uFFFD') && !Buffer.from(decoded).equals(data) ? data : decoded.replace(/\r\n/g, '\n');
  }
  function tree(file, depth = 0) {
    if (++entries > 20000 || depth > 32) throw Error();
    if (sources.has(file)) return sources.get(file);
    const stat = inspect(file);
    const value = stat.isDirectory()
      ? fingerprint(fs.readdirSync(path.join(root, file)).sort().map(name => [name, tree(file + '/' + name, depth + 1)]))
      : hash(read(file, stat, 16 * 1024 * 1024));
    if (stat.isDirectory() && value === fingerprint([])) throw Error();
    sources.set(file, value);
    return value;
  }
  function document(file) {
    if (!text(file) || !/^docs\/.+\.md$/.test(file) || /[\r\n]/.test(file)) throw Error();
    if (!cache.has(file)) {
      const raw = read(file, inspect(file), 128 * 1024);
      if (typeof raw !== 'string') throw Error();
      const content = raw.replace(/<!--[\s\S]*?-->/g, '').trim();
      const visible = raw.includes('<!-- everspec:local -->') && (preview += raw.length) <= 1024 * 1024;
      cache.set(file, { digest: hash(raw), content, body: visible ? maskSecrets(content) : undefined });
    }
    return cache.get(file);
  }
  function fileDigest(file) {
    const stat = inspect(file);
    if (!stat.isFile() || !stat.size) throw Error();
    return tree(file);
  }
  function snapshot(file) {
    const stat = inspect(file);
    if (!stat.isFile() || !stat.size || stat.size > 16 * 1024 * 1024 || (bytes += stat.size) > 128 * 1024 * 1024) throw Error();
    return fs.readFileSync(path.join(root, file));
  }
  function fileVersion(file) {
    const s = inspect(file);
    return [s.ino,s.size,s.mtimeMs,s.ctimeMs,s.isFile()];
  }
  return { tree, document, fileDigest, fileVersion, snapshot, manifest: () => JSON.parse(read(manifestPath, inspect(manifestPath), 256 * 1024).replace(/^\uFEFF/, '')) };
}

function validate(kind, content) {
  if (!useful(content) || /^\s*(?:TODO|TBD|FIXME)\b/im.test(content)) return 'Replace placeholders with reviewed guidance.';
  const headings = kind === 'runbook' ? ['Diagnose', 'Recover', 'Verify']
    : kind.startsWith('INC-') ? ['Observation', 'Recovery', 'Regression']
    : record.test(kind) ? ['Context', 'Decision', 'Alternatives', 'Consequences'] : [];
  const parts = content.split(/^##\s+(.+)$/gm);
  for (const name of headings) {
    const i = parts.findIndex((p, j) => j % 2 && p.trim().toLowerCase() === name.toLowerCase());
    if (i < 0 || !useful(parts[i + 1])) return 'Complete the “' + name + '” section.';
  }
  if (/^(ADR|EDR)-/.test(kind) && !/^Status: (Accepted|Proposed|Superseded by (?:ADR|EDR)-\d+)$/m.test(content))
    return 'Record the decision status and any successor.';
}

export function documentation(root, { local = false, allFiles = false } = {}) {
  const result = { schema: 'everspec/documentation@1', ok: false, units: [], errors: [] };
  const { units, errors } = result;
  const reader = projectReader(root);
  const bodies = {};
  let manifest;
  try { manifest = reader.manifest(); }
  catch (e) {
    if (e.code === 'ENOENT' && local) return null;
    errors.push('Add a readable, valid .everspec/documentation.json without symbolic links.');
    return result;
  }
  if (manifest?.version !== 1 || !Array.isArray(manifest.units) || !manifest.units.length || manifest.units.length > 500) {
    errors.push('Expected documentation version 1 and 1–500 units.');
    return result;
  }
  const ids = new Set();
  for (const [index, unit] of manifest.units.entries()) {
    const { id, covers = [], sources, docs, exceptions = {}, review, drill } = unit || {};
    if (!validId(id) || !Array.isArray(covers) || !covers.every(validId) ||
        !Array.isArray(sources) || !sources.length || sources.length > 100 || !sources.every(text) ||
        !object(docs) || !object(exceptions) || Object.keys(docs).length > 100 ||
        Object.keys(docs).some(k => !required.includes(k) && !record.test(k)) ||
        Object.keys(exceptions).some(k => !required.includes(k) || ['overview', 'verification'].includes(k) || k in docs || !explained(exceptions[k]))) {
      errors.push('Check the ID, sources, documents and exceptions of unit ' + (index + 1) + '.');
      continue;
    }
    for (const key of [id, ...covers]) {
      if (ids.has(key)) errors.push('Duplicate documentation owner for ' + key + '.');
      ids.add(key);
    }
    const issues = [], rows = [], inputs = [], files = [];
    for (const file of [...sources].sort()) {
      try { inputs.push([file, reader.tree(file)]); }
      catch { issues.push('Check missing, unsafe or oversized source ' + maskSecrets(file) + '.'); }
    }
    const kinds = [...required, ...Object.keys(docs).filter(k => record.test(k)).sort()];
    for (const kind of kinds) {
      if (exceptions[kind]) {
        rows.push({ kind, status: 'Not applicable', reason: exceptions[kind] });
        files.push([kind, null, exceptions[kind]]);
        continue;
      }
      const row = { kind, status: 'Missing' };
      rows.push(row);
      const file = docs[kind];
      try {
        const { digest, content, body } = reader.document(file);
        row.file = file;
        if (local && body) bodies[file] = body;
        files.push([kind, file, digest]);
        const issue = validate(kind, content);
        if (issue) { row.reason = issue; continue; }
        if (record.test(kind)) {
          row.title = /^# (.+)$/m.exec(content)?.[1];
          if (!text(row.title)) delete row.title;
          const next = /^Status: Superseded by ((?:ADR|EDR)-\d+)$/m.exec(content)?.[1];
          if (next) {
            row.successor = next;
            if (!Object.hasOwn(docs, next)) { row.reason = 'Link to an existing replacement decision.'; continue; }
          }
        }
        row.status = /^Status: Proposed$/m.test(content) ? 'Proposed' : 'Current';
        if (row.status === 'Proposed') row.reason = 'Resolve the proposed document before release.';
      } catch {
        row.reason = 'Supply a readable Markdown document under docs/.';
      }
    }
    for (const row of rows.filter(r => r.successor)) {
      const visited = new Set();
      let cursor = row;
      while (cursor?.successor) {
        if (visited.has(cursor)) { row.status = 'Missing'; row.reason = 'Circular decision history.'; break; }
        visited.add(cursor);
        cursor = rows.find(r => r.kind === cursor.successor);
      }
    }
    const digest = fingerprint([1, id, covers, inputs, files]);
    const drillDigest = fingerprint([1, id, inputs, files.find(([k]) => k === 'runbook'), files.find(([k]) => k === 'verification')]);
    const reviewStatus = !review?.digest || !explained(review.assessment) ? 'Proposed' : review.digest !== digest ? 'Stale' : 'Current';
    const rehearsed = drill?.result === 'passed' && drill.digest === drillDigest && explained(drill.environment) &&
      drill.evidence === docs.verification && rows.some(r => r.kind === 'verification' && r.status === 'Current');
    for (const row of rows) {
      if (row.status !== 'Current') continue;
      if (reviewStatus !== 'Current') row.status = reviewStatus;
      else if (row.kind === 'runbook' && !rehearsed) {
        row.status = 'Unverified';
        row.reason = 'Rehearse recovery and record the outcome against these inputs.';
      }
    }
    if (issues.length) for (const row of rows) if (row.status !== 'Not applicable') row.status = 'Missing';
    const status = states.find(s => rows.some(r => r.status === s));
    units.push({ id, covers, sources, status, rows, issues, digest, drillDigest, reviewStatus,
      ...(text(unit.label) ? { label: unit.label } : {}),
      ...(text(review?.assessment) ? { assessment: review.assessment } : {}),
      ...(rehearsed ? { environment: drill.environment } : {}) });
  }
  if (allFiles) {
    const { files: gitFiles, error } = listGitFiles(root);
    if (error) errors.push('Cannot verify coverage. Run --all-files from a Git working tree.');
    else {
      const owned = new Set([policy, ...units.flatMap(u => [...u.sources, ...u.rows.map(r => r.file)])]);
      const unowned = gitFiles.filter(file => {
        let p = file;
        while (p) {
          if (owned.has(p)) return false;
          p = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
        }
        return true;
      });
      if (unowned.length) errors.push('Assign documentation ownership for ' + unowned.length + ' file(s) including ' +
        unowned.slice(0, 10).map(p => JSON.stringify(maskSecrets(p))).join(', ') + '.');
    }
  }
  if (local) result.bodies = bodies;
  result.ok = !errors.length && units.length > 0 && units.every(u => u.status === 'Current');
  return result;
}

export function documentationReport(result) {
  const lines = [result.ok ? 'Documentation checks passed.' : 'Documentation review required.', ...result.errors];
  for (const u of result.units) {
    lines.push(u.id + ' · ' + u.status, ...u.issues);
    if (u.reviewStatus !== 'Current') lines.push('  Assess this change and record review.assessment and review.digest.');
    for (const r of u.rows) if (r.reason) lines.push('  ' + r.kind + ' · ' + r.status + ' · ' + r.reason);
    if (u.status !== 'Current') lines.push('  Review digest ' + u.digest, '  Drill digest  ' + u.drillDigest);
  }
  return lines.join('\n');
}
