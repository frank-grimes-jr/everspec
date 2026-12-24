import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { REPO, SKILL, makeProject, run, readGraph, cleanup } from './helpers.mjs';

const example = path.join(REPO, 'examples', 'ai-dlc', 'architecture.json');

test('a fresh workflow builds and exports without a scan, code checks or an agent', (t) => {
  const root = makeProject({});
  t.after(() => cleanup(root));
  const dir = path.join(root, 'everspec');
  const out = run('build.mjs', root, '--workflow', '--arch', example, '--agent', 'none');
  assert.match(out, /WORKFLOW  3 stages/);
  assert.doesNotMatch(out, /Claude|Codex|Supabase|Firebase|Stripe|HEALTH/i);
  const g = readGraph(root);
  assert.equal(g.meta.workflow, true);
  assert.equal(g.meta.agent, 'none');
  assert.equal(g.health, undefined);
  assert.equal(g.meta.root, null);
  assert.deepEqual(g.nodes.filter((n) => !n.parent).map((n) => n.label), ['Inception', 'Construction', 'Operations']);
  assert.equal(g.flows[0].steps.length, 6);
  assert.ok(g.links.some((l) => l.a === 'n:learn' && l.b === 'n:intent'));
  assert.equal(fs.existsSync(path.join(dir, '.cache', 'scan.json')), false);
  const file = path.join(root, 'export.html');
  execFileSync(process.execPath, [path.join(dir, 'serve.mjs'), '--export', file]);
  for (const f of [path.join(dir, 'index.html'), file]) {
    const page = fs.readFileSync(f, 'utf8');
    assert.match(page, /"workflow":true/);
    assert.match(page, /<div id="ask" hidden>/);
    assert.doesNotMatch(page, /cloud-card|waitlist|\/api\/cloud\/|Install the <b>|Install it|issues\/new/i);
    for (const [, source] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(source);
  }
});

test('a workflow with a broken connection fails validation before writing a map', (t) => {
  const root = makeProject({}, { arch: {
    project: { name: 'Draft' }, nodes: [{ id: 'review', label: 'Review', kind: 'test' }],
    edges: [{ from: 'review', to: 'missing', kind: 'event' }],
  } });
  t.after(() => cleanup(root));
  assert.throws(() => run('build.mjs', root, '--workflow'), (e) => e.status === 1 && /missing/.test(e.stdout));
  assert.equal(fs.existsSync(path.join(root, 'everspec', 'index.html')), false);
});

test('the workflow lays out stages and steps in order even with feedback loops', async (t) => {
  const root = makeProject({});
  t.after(() => cleanup(root));
  run('build.mjs', root, '--workflow', '--arch', example);
  const html = fs.readFileSync(path.join(root, 'everspec', 'index.html'), 'utf8');
  const section = (from, to) => {
    const a = html.indexOf(from), b = html.indexOf(to, a);
    assert.ok(a >= 0 && b > a, from);
    return html.slice(a, b);
  };
  // Run the actual projection, card templates and bundled layout engine together.
  // Only the canvas text measurement and DOM references are stand-ins.
  const ctx = vm.createContext({
    EVERSPEC: readGraph(root), setTimeout, clearTimeout, askState: { engine: null },
    document: {
      querySelector: () => null, body: { classList: { toggle() {} } },
      createElement: () => ({ getContext: () => ({ measureText: (s) => ({ width: s.length * 9 }) }) }),
    },
  });
  vm.runInContext('globalThis.window = globalThis.self = globalThis', ctx);
  vm.runInContext(fs.readFileSync(path.join(SKILL, 'assets/vendor/elk.bundled.js'), 'utf8'), ctx);
  const viewer = vm.runInContext(`(() => {
    ${section('const G = window.EVERSPEC;', '// ======================= render')}
    ${section('function askMenuItem(', 'function edgeMenu(')}
    return { buildView, layout, cardHTML, itemMenu, state };
  })()`, ctx);
  for (const id of ['root', 'n:inception', 'n:construction', 'n:operations']) {
    viewer.state.container = id;
    const view = viewer.buildView(id);
    const { children, edges } = await viewer.layout(view);
    assert.equal(view.visible.length, id === 'root' ? 3 : 2);
    assert.ok(edges.every((e) => e.sections?.length), 'connections have a route');
    let right = 0;
    for (const item of view.visible) {
      const card = children.find((c) => c.id === item);
      assert.ok(card.x >= right, item + ' should follow the preceding card');
      right = card.x + card.width;
      assert.doesNotMatch(viewer.cardHTML(item), /0 files/);
      assert.ok(!viewer.itemMenu(item).some((m) => m?.label?.startsWith('Ask')));
    }
  }
});

test('ordinary pages ignore host AI APIs and only an enabled server turns on Ask', async () => {
  const html = fs.readFileSync(path.join(REPO, 'skills/everspec/assets/viewer.html'), 'utf8');
  const detect = html.match(/async function detectEngine\(\) \{[\s\S]*?\n\}/)[0];
  for (const server of [undefined, { cli: false, want: 'none' }, { cli: false, want: 'codex' }, { cli: true }]) {
    const calls = [];
    const window = { EVERSPEC_SERVER: server, get claude() { throw Error('unexpected host probe'); } };
    await vm.runInNewContext(detect + '\ndetectEngine()', {
      window, G: { meta: { agent: 'claude' } }, AGENT: { app: 'Test' }, setEngine: (e) => calls.push(e),
    });
    assert.deepEqual(calls, server?.cli ? ['cli'] : []);
  }
});
