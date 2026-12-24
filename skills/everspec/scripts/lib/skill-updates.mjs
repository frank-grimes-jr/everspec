// Recommendations are data. The builder reads the cache only. A trusted registry
// and skill files are opened only by the verifier or the explicit owner CLI.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';
import { improvements } from '../../assets/improvements.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = value => hash(JSON.stringify(value));
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const label = (s, max = 100) => typeof s === 'string' && s.trim() === s && s && s.length <= max &&
  !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s);
const names = s => label(s) && /^[a-z0-9][a-z0-9._-]*$/i.test(s);
const validTime = s => typeof s === 'string' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
const matches = (skill, item) => skill.checks.some(c => c.id === item.requirement && c.check === item.name);
const eligible = item => item?.closed && item.phase === 'Improved' && item.latest.complete &&
  item.latest.comparison === item.proof.after.comparison;
const keyFor = key => createPublicKey({ key: Buffer.from(key, 'hex'), format: 'der', type: 'spki' });
function ensure(ok, why = 'Invalid skill update record.') { if (!ok) throw Error(why); }

function regular(file, limit = 256 * 1024) {
  const stat = fs.lstatSync(file);
  ensure(stat.isFile() && stat.nlink === 1 && stat.size > 0 && stat.size <= limit && !path.relative(file, fs.realpathSync(file)),
    'Use a regular, non-linked file within the size limit.');
  return fs.readFileSync(file);
}

function checkSkill(s) {
  ensure(names(s.name) && label(s.owner) && /^[a-f0-9]{88}$/.test(s.publicKey) && keyFor(s.publicKey).asymmetricKeyType === 'ed25519' &&
    digest(s.target) && digest(s.version) && Array.isArray(s.checks) && s.checks.length && s.checks.length <= 100 &&
    s.checks.every(c => label(c.id, 64) && label(c.check, 500)), 'Invalid skill, owner key or check mapping.');
}

export function readRegistry(root, file) {
  root = fs.realpathSync(root);
  const full = path.resolve(file);
  const rel = path.relative(root, full);
  ensure((rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) && full.endsWith('.json'),
    'Select a trusted skills registry outside the mapped project.');
  const bytes = regular(full);
  const source = JSON.parse(bytes.toString().replace(/^\uFEFF/, ''));
  const resolve = name => path.resolve(path.dirname(full), name);
  const mode = source.mode ?? 'Recommend';
  ensure(source.version === 1 && ['Observe','Recommend'].includes(mode) &&
    !path.relative(root, fs.realpathSync(resolve(source.project))) &&
    Array.isArray(source.skills) && source.skills.length <= 100, 'Check the registry project, mode and skills.');
  const files = new Map(), targets = new Set(), aliases = new Map();
  const skills = source.skills.map(entry => {
    const file = resolve(entry.file);
    ensure(path.basename(file) === 'SKILL.md' && !files.has(entry.name), 'Use a unique name and an explicit SKILL.md.');
    const data = regular(file, 1024 * 1024);
    const text = data.toString();
    ensure(!text.includes('\0') && data.equals(Buffer.from(text)) && !targets.has(fs.realpathSync(file)),
      'Select a unique UTF-8 SKILL.md.');
    const { name, owner, publicKey } = entry;
    const s = { name, owner, publicKey, target: fingerprint([root, file]), version: hash(data),
      checks: entry.checks.map(({ id, check }) => ({ id, check })) };
    checkSkill(s);
    if (entry.invocations !== undefined) {
      ensure(entry.invocations && typeof entry.invocations === 'object' && !Array.isArray(entry.invocations));
      for (const [harness, alias] of Object.entries(entry.invocations)) {
        const id = harness + '/' + alias;
        ensure(['claude-code', 'copilot'].includes(harness) && label(alias) && !aliases.has(id),
          'Use a unique deployed skill name per harness.');
        aliases.set(id, name);
      }
    }
    files.set(name, { file, text });
    targets.add(fs.realpathSync(file));
    return s;
  });
  return { inventory: { mode, skills }, files, aliases, file: full, stamp: fingerprint([hash(bytes), skills]) };
}

// Post-build attestation by the caller. A BYOA request alone never proves use.
export function skillUsage(registry, used, agent) {
  if (used === undefined && agent === undefined) return [];
  ensure(typeof used === 'string' && label(agent), 'Supply --used-skills NAME[,NAME] with --skill-agent HARNESS/AGENT.');
  const ids = used.split(',');
  ensure(new Set(ids).size === ids.length, 'List each used skill once.');
  return ids.map(id => {
    const s = registry?.inventory.skills.find(entry => entry.name === id);
    ensure(s, 'A used skill is missing from the registry.');
    return { name: s.name, target: s.target, version: s.version, agent };
  });
}

function directory(out, create = false) {
  let dir = path.resolve(out);
  for (const name of ['', '.cache', 'skill-updates']) {
    dir = path.join(dir, name);
    if (create && name && !fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
    ensure(fs.lstatSync(dir).isDirectory(), 'Unsafe skill history directory.');
  }
  return dir;
}

export function atomicWrite(file, data, mode = 0o600) {
  const temp = path.join(path.dirname(file), '.everspec-' + randomUUID() + '.tmp');
  fs.writeFileSync(temp, data, { flag: 'wx', mode });
  try { fs.renameSync(temp, file); }
  catch (error) { fs.unlinkSync(temp); throw error; }
}

export function saveUpdate(out, record) {
  ensure(digest(record.id) && fingerprint(record.proposal) === record.id);
  atomicWrite(path.join(directory(out), record.id + '.json'), JSON.stringify(record, null, 2));
}

function propose(s, text, item) {
  const { key, requirement, title, name, proof } = item;
  const line = proof.decision.prevent;
  if (text.includes(line)) return;
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const addition = (text.endsWith('\n') ? nl : nl + nl) + '## Regression prevention' + nl + nl + '- ' + line + nl;
  const proposal = { skill: s, key, requirement, title, name, proof, addition, next: hash(text + addition) };
  return { id: fingerprint(proposal), proposal };
}

// The registry is kept separate from the test plan. Editing a skill must never
// change the verifier's test criteria, or invalidate an earlier failure receipt.
export function recommend(out, registry) {
  const { inventory, files } = registry;
  const dir = directory(out, true);
  const history = improvements(out);
  const current = records(dir);
  if (!history.incomplete && inventory.mode === 'Recommend') {
    for (const item of history.items) {
      if (!eligible(item)) continue;
      for (const s of inventory.skills.filter(s => matches(s, item))) {
        const record = propose(s, files.get(s.name).text, item);
        if (!record || current.some(r => r.id === record.id)) continue;
        ensure(current.length < 500, 'Archive completed skill updates before recommending more.');
        fs.writeFileSync(path.join(dir, record.id + '.json'), JSON.stringify(record, null, 2), { flag: 'wx', mode: 0o600 });
        current.push(record);
      }
    }
  }
  atomicWrite(path.join(dir, 'index.json'), JSON.stringify({ ...inventory, checked: new Date().toISOString() }));
}

export const payload = (id, action, at, reason) => Buffer.from(JSON.stringify(['everspec/skill-review@1', id, action, at, reason]));
function validReview(r, review, actions) {
  const { action, at, reason, signature } = review;
  return actions.includes(action) && validTime(at) && label(reason, 500) &&
    /^[a-f0-9]{128}$/.test(signature) &&
    verify(null, payload(r.id, action, at, reason), keyFor(r.proposal.skill.publicKey), Buffer.from(signature, 'hex'));
}

function records(dir) {
  const files = fs.readdirSync(dir).filter(name => name.endsWith('.json') && name !== 'index.json');
  ensure(files.length <= 500);
  return files.map(name => {
    const r = JSON.parse(regular(path.join(dir, name), 128 * 1024));
    const p = r.proposal;
    checkSkill(p.skill);
    ensure(digest(r.id) && name === r.id + '.json' && fingerprint(p) === r.id && digest(p.next) && digest(p.key) &&
      label(p.requirement, 64) && label(p.name, 500) && label(p.title, 500) && typeof p.addition === 'string' &&
      p.proof.phase === 'Improved' && p.proof.decision.prevent && validTime(p.proof.after.at));
    if (r.review) ensure(validReview(r, r.review, ['approve','reject']) && r.review.at >= p.proof.after.at);
    if (r.applied) ensure(r.review?.action === 'approve' && validTime(r.applied) && r.applied >= r.review.at);
    if (r.rollback) ensure(r.applied && validReview(r, r.rollback, ['rollback']) && r.rollback.at >= r.applied);
    return r;
  });
}

// Every privileged action reopens the external registry. Never follow a path
// or trust an owner key supplied by the local map, decision form or proposal.
export function ownerRecord(out, registry, id, action) {
  ensure(digest(id), 'Select the full proposal ID shown in Coverage.');
  const record = records(directory(out)).find(r => r.id === id);
  ensure(record, 'Unknown skill update.');
  const p = record.proposal;
  const rollingBack = action === 'rollback';
  const s = registry.inventory.skills.find(s => s.name === p.skill.name);
  ensure(s && fingerprint({ ...s, version: p.skill.version }) === fingerprint(p.skill) &&
    s.version === (rollingBack ? p.next : p.skill.version), 'Skill, owner or version changed. Review the current registry.');
  const { file, text } = registry.files.get(s.name);
  if (rollingBack) {
    ensure(record.applied && !record.rollback && text.endsWith(p.addition) &&
      hash(text.slice(0, -p.addition.length)) === p.skill.version, 'Cannot restore this version.');
  } else {
    ensure(registry.inventory.mode === 'Recommend' && !record.applied &&
      (action === 'apply' ? record.review?.action === 'approve' : !record.review),
      'This action requires a current recommendation and the appropriate owner review.');
    const history = improvements(out);
    const item = history.items.find(i => i.key === p.key);
    ensure(!history.incomplete && eligible(item) && matches(s, item) &&
      propose(s, text, item)?.id === id, 'Evidence changed or the failure returned. Review follow-up.');
  }
  return { record, file, text };
}

// Compare the first outcome on distinct tested inputs, within each agent.
// A repeated confirmation, an old build or an unlinked run cannot earn credit.
function measurements(record, runs, intact) {
  const { proposal: p, applied, rollback } = record;
  const seen = new Set(), groups = new Map();
  let excluded = 0;
  for (const { run, e } of runs) {
    if (rollback && run.started >= rollback.at) continue;
    if (run.attribution?.status === 'Turn in progress' && !run.skills) { excluded++; continue; }
    const after = applied && run.started > applied;
    const usage = run.skills?.find(u => u.name === p.skill.name && u.target === p.skill.target);
    if (!e.inputs || !e.comparison || e.comparison !== p.proof.before.comparison || !intact ||
        !['Failed','Passed'].includes(e.status) || run.errors.length || run.stale || run.blocked ||
        (e.status === 'Passed' ? !e.complete : !e.failed) || seen.has(e.inputs)) {
      excluded++;
      continue;
    }
    seen.add(e.inputs);
    if (!usage || !label(usage.agent) || usage.version !== (after ? p.next : p.skill.version) ||
        (run.attribution?.status === 'Observed' && !run.attribution.changed.includes(fingerprint([p.requirement, p.name]))) ||
        (!after && applied && run.finished >= applied)) { excluded++; continue; }
    if (!groups.has(usage.agent)) groups.set(usage.agent, { agent: usage.agent, before: [], after: [] });
    groups.get(usage.agent)[after ? 'after' : 'before'].push({ ...e, source: usage.source || 'Declared' });
  }
  const summarize = list => ({ total: list.length, passed: list.filter(e => e.status === 'Passed').length, runs: list });
  const agents = [...groups.values()].map(group => {
    const before = summarize(group.before), after = summarize(group.after);
    const delta = before.total >= 2 && after.total >= 2
      ? Math.round(1000 * (after.passed / after.total - before.passed / before.total)) / 10 : null;
    const result = delta == null ? 'More evidence needed' : delta > 0 ? 'Higher pass rate' :
      delta < 0 ? 'Lower pass rate' : 'Unchanged pass rate';
    return { agent: group.agent, before, after, delta, result };
  });
  return { agents, excluded };
}

export function skillReport(out) {
  const report = { mode: 'Recommend', skills: [], items: [], incomplete: false };
  try {
    let dir;
    try { dir = directory(out); } catch (e) { if (e.code === 'ENOENT') return report; throw e; }
    const index = JSON.parse(regular(path.join(dir, 'index.json'), 1024 * 1024));
    ensure(['Observe','Recommend'].includes(index.mode) && validTime(index.checked) && Array.isArray(index.skills));
    index.skills.forEach(checkSkill);
    report.mode = index.mode;
    report.checked = index.checked;
    report.skills = index.skills;
    const all = records(dir);
    if (!all.length) return report;
    const runs = new Map(all.map(r => [r.proposal.key, []]));
    const proofs = new Set();
    const history = improvements(out, (run, results, cases) => {
      for (const [key, item] of results) {
        if (!runs.has(key)) continue;
        runs.get(key).push({ run, e: item.evidence });
        const proof = cases.get(key)?.proof;
        if (proof?.after.run === run.id) proofs.add(fingerprint(proof));
      }
    });
    report.incomplete = history.incomplete;
    for (const r of all) {
      const p = r.proposal;
      const item = history.items.find(i => i.key === p.key);
      const intact = !history.incomplete && proofs.has(fingerprint(p.proof));
      const current = index.skills.find(s => s.name === p.skill.name);
      const expected = r.applied && !r.rollback ? p.next : p.skill.version;
      const drift = !current || fingerprint(current) !== fingerprint({ ...p.skill, version: expected });
      const stale = !item?.closed || item.proof?.decision.id !== p.proof.decision.id;
      const status = r.rollback ? 'Rolled back' : r.review?.action === 'reject' ? 'Rejected' :
        !intact ? 'Evidence unavailable' : drift ? 'Version changed' :
        r.applied && stale ? 'Review recurrence' : stale || !eligible(item) ? 'Evidence changed' :
        r.applied ? 'Monitoring' : report.mode === 'Observe' ? 'On hold' : r.review ? 'Approved' : 'Awaiting owner';
      report.items.push({ ...r, status, intact, drift, ...measurements(r, runs.get(p.key), intact) });
    }
    report.items.sort((a,b) => b.proposal.proof.after.at.localeCompare(a.proposal.proof.after.at));
  } catch { report.incomplete = true; report.items = []; }
  return report;
}
