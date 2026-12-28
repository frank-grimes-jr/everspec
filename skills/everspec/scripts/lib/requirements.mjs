// Local traceability only. A matching record attests to unchanged inputs, never to test execution.
import { createHash } from 'node:crypto';
import { projectReader } from './documentation.mjs';
import { maskSecrets } from './health.mjs';

const manifest = '.everspec/requirements.json';
const text = value => typeof value === 'string' && value.length <= 500 && value.trim() === value &&
  !!value && !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value) && maskSecrets(value) === value;
const list = (a, valid) => Array.isArray(a) && a.length <= 50 && a.every(valid) && new Set(a).size === a.length;
const fields = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every(k => keys.includes(k));

function valid(r) {
  if (!fields(r, ['id', 'title', 'targets', 'implementation', 'review', 'checks', 'digest']) ||
      !text(r.id) || !/^[\w][\w.-]{0,63}$/.test(r.id) || !text(r.title) ||
      !list(r.targets, id => text(id) && /^(n|i):.+$/.test(id)) ||
      (r.digest !== undefined && (typeof r.digest !== 'string' || !/^[a-f0-9]{64}$/.test(r.digest)))) return false;
  const { implementation: impl, review, checks = [] } = r;
  if (impl !== undefined && (!fields(impl, ['by', 'files']) || !text(impl.by) || !list(impl.files, text) || !impl.files.length)) return false;
  if (review !== undefined && (!fields(review, ['by', 'outcome', 'note']) || !text(review.by) ||
      !['reviewed', 'changes-requested'].includes(review.outcome) || !text(review.note))) return false;
  return list(checks, c => fields(c, ['name', 'result', 'evidence']) && text(c.name) &&
    ['passed', 'failed', 'not-run'].includes(c.result) && (c.evidence === undefined || text(c.evidence))) &&
    new Set(checks.map(c => c.name)).size === checks.length;
}

function assess(row, ids, reader, report) {
  const { id, title, targets, implementation, review, checks = [], digest: recorded } = row;
  const issues = [];
  const missing = targets.filter(t => !ids.has(t));
  const paths = new Set([...(implementation?.files || []), ...checks.map(c => c.evidence).filter(Boolean)]);
  const files = [...paths].sort().map(file => {
    try {
      if (file === manifest) throw Error();
      return [file, reader.fileDigest(file)];
    } catch { return [file, null]; }
  });
  const unavailable = files.filter(([, hash]) => !hash).map(([file]) => file);
  // Fixed field order ignores JSON formatting. A changed requirement, review or check invalidates its record.
  const inputs = [report.sample, id, title, [...targets].sort(), implementation && [implementation.by, [...implementation.files].sort()],
    review && [review.by, review.outcome, review.note], checks.map(c => [c.name, c.result, c.evidence]), files];
  const digest = !missing.length && targets.length && !unavailable.length
    ? createHash('sha256').update(JSON.stringify(inputs)).digest('hex') : null;
  const stale = !!recorded && recorded !== digest;
  // Share the same document opt-in, redaction and size limits as the Docs panel.
  for (const { evidence } of checks) {
    if (!evidence?.startsWith('docs/') || unavailable.includes(evidence)) continue;
    try {
      const doc = reader.document(evidence);
      if (doc.body && files.some(([file, hash]) => file === evidence && hash === doc.digest)) report.bodies[evidence] = doc.body;
    } catch { /* non-previewable evidence still has its path and fingerprint */ }
  }
  const failed = checks.some(c => c.result === 'failed');
  const changes = review?.outcome === 'changes-requested';
  const same = implementation && review && implementation.by.toLowerCase() === review.by.toLowerCase();
  const incomplete = !checks.length || checks.some(c => c.result === 'not-run' || !c.evidence);
  if (failed) issues.push('Investigate the reported failure before relying on this change.');
  if (changes) issues.push('Resolve the reviewer’s finding and repeat the affected checks.');
  if (!targets.length || missing.length) issues.push('Map the requirement to existing cards in .everspec/requirements.json.');
  if (unavailable.length) issues.push('Restore missing files or fix unsafe, empty or oversized paths.');
  if (stale) issues.push('The recorded inputs no longer match. Review the change and repeat the relevant checks.');
  if (!implementation) issues.push('Identify the builder and implementation files.');
  if (!review || same) issues.push(same ? 'The builder is also the reviewer. Ask a second reviewer.' : 'Request a review of this requirement.');
  if (incomplete) issues.push('Record a result and evidence file for each required check.');
  if (!issues.length && !recorded) issues.push('Inspect the evidence before recording the current digest.');
  const status = failed ? 'Failed' : changes ? 'Changes requested' : !targets.length || missing.length ? 'Unmapped'
    : unavailable.length ? 'Missing files' : stale ? 'Stale' : !implementation ? 'Planned'
    : !review || same ? 'Needs review' : incomplete ? 'Needs evidence' : !recorded ? 'Unconfirmed' : 'Recorded';
  return { id, title, targets, implementation, review, checks, digest, recorded, stale, unavailable, issues, status };
}

export function requirementCoverage(root, graph) {
  const reader = projectReader(root, manifest);
  const items = [], errors = [];
  const result = { version: 1, items, errors, bodies: {} };
  let data;
  try { data = reader.manifest(); }
  catch (e) {
    if (e.code === 'ENOENT') return null;
    errors.push('Check .everspec/requirements.json for invalid JSON, unsafe links or a file over 256 KiB.');
    return result;
  }
  // Product planning metadata stays local to the launcher. Never include it in graph exports.
  if (!fields(data, ['version', 'requirements', 'sample', 'product']) || data.version !== 1 ||
      (data.sample !== undefined && typeof data.sample !== 'boolean') ||
      !Array.isArray(data.requirements) || data.requirements.length > 500) {
    errors.push('Expected version 1 and a requirements array with at most 500 entries.');
    return result;
  }
  result.sample = data.sample === true;
  const ids = new Set([...graph.nodes.map(n => 'n:' + n.id), ...(graph.infrastructure?.resources || []).map(r => r.id)]);
  const seen = new Set(), duplicates = new Set();
  for (const r of data.requirements) {
    if (seen.has(r?.id)) duplicates.add(r?.id);
    seen.add(r?.id);
  }
  for (const [index, row] of data.requirements.entries()) {
    const where = 'Requirement ' + (index + 1);
    if (!valid(row)) errors.push(where + ' has invalid fields. Check the ID, title, targets, participants and check records.');
    else if (duplicates.has(row.id)) errors.push(where + ' has duplicate ID ' + row.id + '. Use a distinct ID.');
    else items.push(assess(row, ids, reader, result));
  }
  return result;
}
