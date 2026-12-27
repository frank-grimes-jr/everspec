// Check the Everspec release identity separately from the original project's attribution.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, SKILL, readJson } from './helpers.mjs';

const plugin = readJson(path.join(REPO, '.claude-plugin', 'plugin.json'));
const marketplace = readJson(path.join(REPO, '.claude-plugin', 'marketplace.json'));
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

test('the plugin version is a semantic version', () => {
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
});

test('the marketplace lists this plugin, from this repo', () => {
  assert.equal(plugin.name, 'everspec');
  assert.equal(readJson(path.join(REPO, 'package.json')).name, plugin.name);
  assert.equal(marketplace.name, plugin.name);
  const entry = marketplace.plugins.find((p) => p.name === plugin.name);
  assert.ok(entry, `marketplace.json lists ${plugin.name}`);
  assert.equal(entry.source, './');
});

test('the Codex plugin matches the Claude Code plugin and points at the same skill', () => {
  const codex = readJson(path.join(REPO, '.codex-plugin', 'plugin.json'));
  const repo = 'https://github.com/frank-grimes-jr/everspec';
  for (const manifest of [plugin, codex]) {
    assert.equal(manifest.repository, repo);
    assert.equal(manifest.homepage, repo);
  }
  assert.equal(codex.interface.websiteURL, repo);
  assert.equal(codex.interface.privacyPolicyURL, repo + '/blob/main/docs/privacy-and-security.md');
  assert.equal(codex.name, plugin.name);
  assert.equal(codex.interface.displayName, 'Everspec');
  assert.equal(codex.version, plugin.version, '.codex-plugin/plugin.json version');
  assert.equal(codex.skills, './skills/');
  assert.ok(fs.existsSync(path.join(REPO, 'skills', plugin.name, 'SKILL.md')));
  for (const k of ['composerIcon', 'logo']) assert.ok(fs.existsSync(path.join(REPO, codex.interface[k])), `${k}: ${codex.interface[k]}`);
});

test('the Codex marketplace lists this plugin, from this repo', () => {
  const codexMarket = readJson(path.join(REPO, '.agents', 'plugins', 'marketplace.json'));
  assert.equal(codexMarket.name, plugin.name);
  assert.equal(codexMarket.interface.displayName, 'Everspec');
  const entry = codexMarket.plugins.find((p) => p.name === plugin.name);
  assert.ok(entry, `.agents/plugins/marketplace.json lists ${plugin.name}`);
  assert.deepEqual(entry.source, { source: 'local', path: './' });
});

test('the README names Everspec and credits the original author and base version', () => {
  const readme = read('README.md');
  assert.match(readme, /^# Everspec\b/);
  const acknowledgments = readme.split('## Acknowledgments')[1] ?? '';
  assert.match(acknowledgments, /\[Floorplan\]\([^)]+\) 0\.11\.0 by Hayden Smith\b/);
});

test('the MIT license retains the upstream and Everspec copyright notices', () => {
  const license = read('LICENSE');
  assert.match(license, /^MIT License$/m);
  assert.match(license, /^Copyright \(c\) 2026 Hayden Smith$/m);
  assert.match(license, /^Copyright \(c\) 2026 Everspec contributors$/m);
});

test('the changelog has an entry for this version', () => {
  assert.match(read('CHANGELOG.md'), new RegExp(`^## ${plugin.version.replaceAll('.', '\\.')} \\(\\d{4}-\\d{2}-\\d{2}\\)$`, 'm'));
});

test('the skill has a name and description, and every file it points to exists', () => {
  const skill = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: everspec\ndescription: .{50,}/);
  for (const [, ref] of skill.matchAll(/\]\((references\/[\w.-]+\.md)/g)) assert.ok(fs.existsSync(path.join(SKILL, ref)), ref);
  for (const [, script] of skill.matchAll(/scripts\/(\w+\.mjs)/g)) assert.ok(fs.existsSync(path.join(SKILL, 'scripts', script)), script);
});

test('CHECKSUMS.txt is for this version, so each release ships its fingerprints', () => {
  assert.match(read('CHECKSUMS.txt'), new RegExp(`^# Everspec ${plugin.version.replaceAll('.', '\\.')}:`), 'run node tools/checksums.mjs when bumping the version');
});
