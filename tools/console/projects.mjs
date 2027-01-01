import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { maskSecrets } from '../../skills/everspec/scripts/lib/health.mjs';
import { initialProduct } from './product.mjs';
import { InputError } from './github.mjs';
import { run } from './repository.mjs';

export function projectLibrary(projects) {
  function directory(file) {
    try { return fs.lstatSync(file).isDirectory(); } catch { return false; }
  }
  function project(id) {
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,48}-[a-f0-9]{16}$/.test(id) || !directory(projects)) return;
    const root = path.join(projects, id);
    const map = path.join(root, 'everspec');
    if (!directory(root) || !directory(map)) return;
    try {
      for (const file of ['spec.md', 'everspec/index.html', 'everspec/graph.json', 'everspec/architecture.json']) {
        if (!fs.lstatSync(path.join(root, file)).isFile()) return;
      }
      const arch = path.join(map, 'architecture.json');
      const { name } = JSON.parse(fs.readFileSync(arch, 'utf8')).project;
      if (typeof name === 'string') return { id, name, modified: Math.max(fs.statSync(arch).mtimeMs,
        fs.lstatSync(path.join(root,'.everspec/requirements.json'), { throwIfNoEntry:false })?.mtimeMs || 0) };
    } catch { /* A damaged or unfinished project must not block the other projects. */ }
  }
  function list() {
    if (!directory(projects)) return [];
    return fs.readdirSync(projects).map(project).filter(Boolean).sort((a, b) => b.modified - a.modified);
  }

  async function create({ name, spec, releaseName, releaseType, mvp }) {
    if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\x00-\x1f]/.test(name))
      throw new InputError('Enter a project name of up to 80 characters.');
    if (typeof spec !== 'string' || spec.length > 64000 || /[\0\u202a-\u202e\u2066-\u2069]/.test(spec + name))
      throw new InputError('Use plain text up to 64,000 characters without hidden direction or null characters.');
    name = name.trim();
    spec = spec.replace(/\r\n?/g, '\n');
    if (maskSecrets(spec) !== spec || maskSecrets(name) !== name)
      throw new InputError('Remove possible credentials from the name or specification before saving.');
    // Match the offline Build console. Keep the entire input in spec.md even for long criteria.
    const lines = spec.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    const bullets = lines.filter(s => /^(?:[-*+] |\d+[.)] |[A-Z]+-\d+\b)/.test(s));
    const criteria = bullets.length || releaseName !== undefined || releaseType !== undefined || mvp !== undefined ? bullets : lines;
    if (!lines.length) throw new InputError('Describe the outcome below the heading.');
    if (criteria.length > 500) throw new InputError('Use up to 500 requirements. Use bullets to separate them from background text.');
    const title = s => {
      const text = s.replace(/\s+/g, ' ');
      return text.length > 500 ? text.slice(0, 499).trimEnd() + '…' : text;
    };
    const requirements = criteria.map((s, i) => ({
      id: 'AC-' + (i + 1), title: title(s.replace(/^(?:[-*+] |\d+[.)] )\s*/, '')), targets: ['n:feature', 'n:tests'],
    }));
    const vision = lines.filter(line => !bullets.includes(line)).join(' ').slice(0,500);
    const legacy = mvp !== undefined && releaseName === undefined;
    const product = initialProduct(vision, legacy ? mvp : releaseName, legacy ? 'MVP' : releaseType);
    const manifest = JSON.stringify({ version: 1, requirements, product });
    if (Buffer.byteLength(manifest) > 256 * 1024)
      throw new InputError('Shorten the requirement list so it fits in Coverage.');
    const summary = title(lines[0]);
    const files = [
      { path: 'everspec-starter/feature.mjs', name, description: summary },
      { path: 'everspec-starter/acceptance.test.mjs', name: 'Acceptance tests',
        description: 'Check each requirement in spec.md.', uses: ['everspec-starter/feature.mjs'] },
    ];
    const arch = { project: { name, summary }, nodes: [
      { id: 'feature', label: name, kind: 'feature', summary, paths: [files[0].path] },
      { id: 'tests', label: 'Acceptance tests', kind: 'test', summary: criteria.length + ' planned ' +
        (criteria.length === 1 ? 'check' : 'checks') + '. Open Coverage to review the requirements.', paths: [files[1].path] },
    ] };
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-|-$/g, '') || 'project';
    const id = slug + '-' + randomBytes(8).toString('hex');
    fs.mkdirSync(projects, { recursive: true, mode: 0o700 });
    if (!directory(projects)) throw Error('Invalid projects directory');
    const root = path.join(projects, id);
    fs.mkdirSync(root, { mode: 0o700 });
    fs.mkdirSync(path.join(root, 'everspec'));
    fs.mkdirSync(path.join(root, '.everspec'));
    fs.writeFileSync(path.join(root, 'spec.md'), spec);
    fs.writeFileSync(path.join(root, '.everspec/requirements.json'), manifest);
    fs.writeFileSync(path.join(root, 'everspec/architecture.json'), JSON.stringify(arch, null, 2));
    fs.writeFileSync(path.join(root, 'everspec/plan.json'), JSON.stringify({ source: 'spec.md', files }, null, 2));
    await run('plan.mjs', root);
    await run('build.mjs', root, '--agent', 'none');
    return id;
  }
  return {project,list,create};
}
