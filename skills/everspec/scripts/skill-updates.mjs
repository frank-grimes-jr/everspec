#!/usr/bin/env node
// This command is never invoked by a map, viewer, or pre-approved plugin tool.
import fs from 'node:fs';
import path from 'node:path';
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { isUnattended, MAP_DIR, parseArgs } from './lib/common.mjs';
import { atomicWrite, ownerRecord, payload, readRegistry, recommend, saveUpdate, skillReport } from './lib/skill-updates.mjs';

const args = parseArgs(process.argv.slice(2));
const [action, root] = args._;
const publicId = key => key.export({ type: 'spki', format: 'der' }).toString('hex');
function signReview(record) {
  const { reason, key } = args;
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 500 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(reason))
    throw Error('Supply a single-line --reason of up to 500 characters.');
  if (typeof key !== 'string' || !fs.lstatSync(key).isFile() || fs.statSync(key).size > 4096)
    throw Error('Use --key with the owner’s private key file.');
  const privateKey = createPrivateKey(fs.readFileSync(key));
  if (privateKey.asymmetricKeyType !== 'ed25519' || publicId(createPublicKey(privateKey)) !== record.proposal.skill.publicKey)
    throw Error('Only the registered skill owner can sign this decision.');
  const at = new Date().toISOString();
  if (at < (record.applied || record.proposal.proof.after.at)) throw Error('Check the clock and evidence timestamps.');
  const signature = sign(null, payload(record.id, action, at, reason.trim()), privateKey).toString('hex');
  return { action, at, reason: reason.trim(), signature };
}

function main() {
  if ((args.unattended || isUnattended()) && action !== 'sync') throw Error('Owner commands require an interactive workflow.');
  if (action === 'keygen' && typeof args.key === 'string') {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    fs.writeFileSync(args.key, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
    console.log(JSON.stringify({ publicKey: publicId(publicKey) }));
    return;
  }
  if (!['sync','approve','reject','apply','rollback'].includes(action) || !root || typeof args.registry !== 'string')
    throw Error('Use keygen --key FILE, or sync|approve|reject|apply|rollback ROOT --registry FILE [--proposal ID] [--key FILE --reason TEXT].');
  const out = path.resolve(args.out || path.join(root, MAP_DIR));
  const registry = readRegistry(root, args.registry);
  if (action !== 'sync') {
    const { record, file, text } = ownerRecord(out, registry, args.proposal, action);
    if (action === 'approve' || action === 'reject') {
      record.review = signReview(record);
      saveUpdate(out, record);
    } else {
      const addition = record.proposal.addition;
      if (action === 'rollback') record.rollback = signReview(record);
      else {
        record.applied = new Date().toISOString();
        if (record.applied < record.review.at) throw Error('Check review and system clocks.');
      }
      const next = action === 'apply' ? text + addition : text.slice(0, -addition.length);
      const stat = fs.lstatSync(file);
      fs.accessSync(file, fs.constants.W_OK);
      if (!stat.isFile() || stat.nlink !== 1 || fs.readFileSync(file, 'utf8') !== text)
        throw Error('The skill changed. Review the current version.');
      const mode = stat.mode & 0o777;
      atomicWrite(file, next, mode);
      try { saveUpdate(out, record); }
      catch (error) {
        if (fs.readFileSync(file, 'utf8') === next) atomicWrite(file, text, mode);
        throw error;
      }
    }
  }
  recommend(out, readRegistry(root, args.registry));
  const report = skillReport(out);
  if (report.incomplete) throw Error('History incomplete. Check the local receipts before relying on a recommendation.');
  if (args.json) console.log(JSON.stringify(report));
  else {
    console.log('Skill updates · ' + report.mode + ' · ' + report.skills.length + ' registered');
    for (const r of report.items) {
      const p = r.proposal;
      console.log(r.id + ' · ' + p.skill.name + ' · ' + p.skill.owner + ' · ' + r.status);
      console.log(p.requirement + ' · ' + p.name + ' · ' + p.proof.decision.why);
      console.log(p.proof.before.run + ' → ' + p.proof.firstPass.run + ' → ' + p.proof.after.run);
      console.log(p.skill.version + ' → ' + p.next + p.addition);
      for (const a of r.agents)
        console.log(a.agent + ' · ' + a.before.passed + '/' + a.before.total + ' → ' + a.after.passed + '/' + a.after.total + ' · ' + a.result);
    }
    console.log('Rebuild the local map to refresh Coverage → Skills.');
  }
}

try { main(); }
catch (e) {
  console.error(e.code ? 'Skill command failed (' + e.code + '). Check paths, permissions and key format.' : e.message);
  process.exitCode = 1;
}
