import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { REPO, makeProject, run, scanAndBuild, readGraph, cleanup, FAKE_PASSWORD } from './helpers.mjs';
import { createInfrastructure } from '../skills/everspec/scripts/lib/infrastructure.mjs';

function infer(files) {
  const builder = createInfrastructure();
  for (const [file, text] of Object.entries(files)) builder.add(file, text);
  return builder.finish();
}
const names = (map) => map.resources.map((r) => r.name).sort();
function edges(map) {
  const index = new Map(map.resources.map((r) => [r.id, r.name]));
  return map.links.map(({ a, b }) => index.get(a) + ' -> ' + index.get(b)).sort();
}

test('Terraform references resolve across files in one directory, including data, modules and JSON', () => {
  const inputs = {
    'dev/main.tf': [
      '# resource "server" "comment" {}',
      '/* resource "server" "disabled" {} */',
      'resource "server" "api" {',
      '  nested { password = "' + FAKE_PASSWORD + '" }',
      '  db = "$' + '{db.primary.endpoint}:443"',
      '  depends_on = [module.net, db.primary]',
      '  image = data.image.latest.id',
      '}',
    ].join('\n'),
    'dev/deps.tf': 'data "image" "latest" {}\nmodule "net" { source = "./vpc" }',
    'dev/db.tf.json': JSON.stringify({ resource: { db: { primary: { network: '$' + '{module.net.id}' } } } }),
    'prod/main.tf': 'resource "db" "primary" {}',
  };
  const map = infer(inputs);
  assert.deepEqual(names(map), ['api', 'latest', 'net', 'primary', 'primary']);
  assert.deepEqual(edges(map), ['api -> latest', 'api -> net', 'api -> primary', 'primary -> net']);
  assert.equal(map.resources.find((r) => r.name === 'api').line, 3);
  assert.doesNotMatch(JSON.stringify(map), new RegExp(FAKE_PASSWORD + '|vpc|:443'));
  const prod = map.resources.find((r) => r.path === 'prod/main.tf');
  assert.ok(map.links.every((l) => l.a !== prod.id && l.b !== prod.id));
  assert.equal(infer({ 'prod/main.tf': inputs['prod/main.tf'] }).resources[0].id, prod.id);
});

test('Bicep declarations support existing resources, modules, nested properties and explicit dependencies', () => {
  const map = infer({ 'infra/main.bicep': [
    "resource store 'Microsoft.Storage/storageAccounts@2023-01-01' existing = {}",
    "resource site 'Microsoft.Web/sites@2023-12-01' = {",
    "  properties: { key: store.id }",
    "  dependsOn: [ network ]",
    "}",
    "module network './vnet.bicep' = { name: 'store' }",
  ].join('\n') });
  assert.deepEqual(names(map), ['network', 'site', 'store']);
  assert.equal(map.resources[0].type, 'Microsoft.Storage/storageAccounts');
  assert.deepEqual(edges(map), ['site -> network', 'site -> store']);
});

test('CDK infers TypeScript and Python construct arguments within their stack, never executes a stack', () => {
  const map = infer({
    'src/stack.ts': [
      "import * as cdk from 'aws-cdk-lib';",
      "class AppStack extends cdk.Stack {",
      "  const uploads = new s3.Bucket(this, 'Uploads');",
      "  new lambda.Function(this, 'Processor', { environment: { DEST: uploads.bucketName } });",
      "  // new s3.Bucket(this, 'Example');",
      "}",
      "throw Error('do not execute');",
    ].join('\n'),
    'lib/data_stack.py': [
      'from aws_cdk import aws_sqs as sqs',
      'class DataStack(Stack):',
      '  jobs = sqs.Queue(self, "Jobs")',
      '  consumer = tasks.Worker(self, "Consumer", queue=jobs)',
    ].join('\n'),
    'ui.ts': "const panel = new Button(this, 'Control')",
    'test/stack.ts': "import 'aws-cdk-lib'; new Queue(this,'Fixture')",
  });
  assert.deepEqual(names(map), ['Consumer', 'Jobs', 'Processor', 'Uploads']);
  assert.deepEqual(edges(map), ['Consumer -> Jobs', 'Processor -> Uploads']);
  assert.ok(map.resources.every((r) => r.tool === 'CDK'));
});

test('documentation requires a scoped inventory or code block, carries original line numbers, and ignores prose', () => {
  const map = infer({ 'README.md': [
    'We considered a cloud database.', '## Infrastructure', '| Resource | Type | Depends on |', '| --- | --- | --- |',
    '| jobs | Queue | |', '- api (Service) -> jobs', '### Design', '~~~hcl', 'resource "db" "users" {}', '~~~',
    '## Unrelated', '- notes (Book)', '~~~terraform', 'resource "db" "example" {}', '~~~',
  ].join('\n') });
  assert.deepEqual(names(map), ['api', 'jobs', 'users']);
  assert.deepEqual(edges(map), ['api -> jobs']);
  assert.deepEqual(map.resources.map((r) => r.line), [5, 6, 9]);
  assert.ok(map.resources.every((r) => r.documented));
});

test('Compose, Kubernetes and CloudFormation templates keep names and dependencies without configuration values', () => {
  const map = infer({
    'compose.yaml': 'services:\n  store:\n    image: private.example/store\n  api:\n    depends_on: [store]\n',
    'deploy/app.yml': 'apiVersion: v1\nkind: Service\nmetadata:\n  name: public-api\n',
    'infra/template.yaml': 'Resources:\n  Bucket:\n    Type: AWS::S3::Bucket\n  Job:\n    Type: AWS::Lambda::Function\n    Properties:\n      Code: !Ref Bucket\n',
    'bad.tf.json': '{',
  });
  assert.deepEqual(names(map), ['Bucket', 'Job', 'api', 'public-api', 'store']);
  assert.deepEqual(edges(map), ['Job -> Bucket', 'api -> store']);
  assert.doesNotMatch(JSON.stringify(map), /private.example/);
});

test('scan and workflow builds both infer resources outside component paths, respect ignores, and retain them on export', (t) => {
  const root = makeProject({
    'app.js': 'export const app = 1;',
    'infra/main.bicep': "resource logs 'Microsoft.Storage/storageAccounts@2023-01-01' = {}",
    'infra/deploy.tf': 'resource "store" "drafts" { password = "' + FAKE_PASSWORD + '" }',
    'secret.tf': 'resource "store" "ignored" {}',
    'node_modules/stack/main.tf': 'resource "store" "vendor" {}',
    'README.md': '## Infrastructure\n- workers (Background worker)',
  }, { repos: ['.'], arch: {
    project: { name: 'Demo' }, ignore: ['secret.tf'],
    nodes: [{ id: 'app', kind: 'service', label: 'App', paths: ['app.js'] }],
  } });
  t.after(() => cleanup(root));
  scanAndBuild(root);
  const graph = readGraph(root);
  assert.deepEqual(names(graph.infrastructure), ['drafts', 'logs', 'workers']);
  assert.ok(graph.files.every((f) => f.p !== 'infra/main.bicep'));
  run('build.mjs', root, '--workflow');
  const workflow = readGraph(root);
  assert.deepEqual(workflow.infrastructure, graph.infrastructure);
  assert.deepEqual(workflow.files, []);
  const file = path.join(root, 'map.html');
  execFileSync(process.execPath, [path.join(root, 'everspec/serve.mjs'), '--export', file]);
  const page = fs.readFileSync(file, 'utf8');
  assert.ok(page.includes('"name":"drafts"') && page.includes('infra/main.bicep'));
  assert.ok(!page.includes(FAKE_PASSWORD));
  assert.match(page, /id="view-components" aria-label="Components" aria-pressed="true"/);
  assert.match(page, /id="view-infrastructure" aria-label="Infrastructure" aria-pressed="false"/);
});

// Run the built viewer and ELK together with only DOM and canvas primitives stubbed.
async function viewerFor(t, files, hash = '') {
  const root = makeProject(files);
  t.after(() => cleanup(root));
  run('build.mjs', root, '--workflow', '--arch', path.join(REPO, 'examples/ai-dlc/architecture.json'));
  const page = fs.readFileSync(path.join(root, 'everspec/index.html'), 'utf8');
  const elements = new Map(), handlers = {}, keydowns = [];
  function element(key) {
    const classes = new Set(), attrs = new Map(), children = [];
    let html = '';
    return {
      children,
      get innerHTML() { return html; },
      set innerHTML(text) { html = text; children.length = 0; },
      insertAdjacentHTML(_, text) { html += text; },
      id: key, style: { setProperty() {} }, dataset: {}, hidden: true, offsetWidth: 280, offsetHeight: 60,
      classList: {
        add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
        toggle: (c, on) => on ? classes.add(c) : classes.delete(c),
      },
      setAttribute: (k, v) => attrs.set(k, v), getAttribute: (k) => attrs.get(k), removeAttribute: (k) => attrs.delete(k),
      addEventListener: (name, fn) => { handlers[key + ':' + name] = fn; },
      parentNode: { insertBefore() {} }, appendChild(c) { children.push(c); return c; }, append() {}, insertBefore() {}, remove() {}, focus() {},
      querySelectorAll: () => [], querySelector: (s) => ref(key + ' ' + s), closest: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1366, height: 768, bottom: 768, right: 1366 }),
      getContext: () => ({ measureText: (s) => ({ width: s.length * 9 }) }),
    };
  }
  function ref(s) { if (!elements.has(s)) elements.set(s, element(s)); return elements.get(s); }
  const document = {
    ...element('document'), documentElement: ref('html'), body: ref('body'), head: ref('head'),
    querySelector: ref, getElementById: (s) => ref('#' + s), createElement: element, createElementNS: (_, k) => element(k),
  };
  const location = { hash, protocol: 'file:' };
  const ctx = vm.createContext({
    document, console, location, navigator: { userAgent: 'test' }, history: { pushState(_, __, url) { location.hash = url; } },
    Event, URLSearchParams, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1366, innerHeight: 768,
    addEventListener(type, fn) { if (type === 'keydown') keydowns.push(fn); }, dispatchEvent() {}, setTimeout, clearTimeout, performance, queueMicrotask,
    requestAnimationFrame: (fn) => setTimeout(fn, 1), cancelAnimationFrame: clearTimeout,
    ResizeObserver: class { observe() {} }, MutationObserver: class { observe() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  vm.runInContext('globalThis.self = globalThis.window = globalThis.parent = globalThis', ctx);
  for (const [, script] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(script, ctx);
  const api = ctx.Everspec;
  await new Promise((resolve) => api.on('ready', resolve));
  const toggle = (mode) => new Promise((resolve) => {
    api.on('render', resolve);
    ref('#view-' + mode).onclick();
  });
  const keydown = key => keydowns.forEach(fn => fn({ key, target: { tagName: 'BUTTON' } }));
  return { api, ref, handlers, toggle, location, keydown };
}

test('the legend previews and pins visible connections without changing selection, layout or filters', async (t) => {
  const { api, ref, toggle, keydown } = await viewerFor(t, { 'infra.md': '## Infrastructure\n- jobs (Queue)\n- sender (Worker) -> jobs' });
  const items = ref('#key-items');
  const button = label => items.children.flatMap(g => g.children).find(b => b.innerHTML.endsWith(label));
  assert.ok(button('Stage') && button('Handoffs'));
  assert.equal(button('Review step'), undefined);
  await api.go('n:construction', { select: 'n:verify' });
  const { state } = api, original = state.layout;
  const feedback = button('Decisions and feedback'), work = button('Work step');
  const verify = state.chipEls.get('n:verify'), build = state.chipEls.get('n:build');
  const event = [...state.edgeEls.values()].find(x => x.e.k === 'event');
  const trace = event.g.children.find(c => c.getAttribute('class') === 'trace');
  assert.equal(trace.getAttribute('marker-end'), 'url(#event-arrow)');
  assert.ok(event.g.children.some(c => c.textContent === 'Failed check'));
  assert.match(feedback.innerHTML, /line-sample k-event/);
  feedback.onpointerenter({ pointerType: 'mouse' });
  assert.ok(event.g.classList.contains('key-match') && event.pg.classList.contains('key-match'));
  assert.ok(verify.classList.contains('key-peer') && build.classList.contains('key-peer'));
  feedback.onclick();
  feedback.onpointerleave();
  assert.equal(feedback.getAttribute('aria-pressed'), 'true');
  keydown('Tab');
  work.onfocus();
  assert.ok(build.classList.contains('key-match') && !verify.classList.contains('key-match'));
  work.onblur();
  assert.ok(event.g.classList.contains('key-match'));
  keydown('Escape');
  assert.equal(feedback.getAttribute('aria-pressed'), 'false');
  assert.ok(!ref('#svg').classList.contains('keyed'));
  assert.equal(state.selected, 'n:verify');
  assert.equal(state.layout, original);
  assert.equal(state.kinds.event, true);
  state.kinds.event = false;
  await api.render();
  assert.equal(button('Decisions and feedback'), undefined);
  button('Work step').onclick();
  await toggle('infrastructure');
  assert.ok(!ref('#svg').classList.contains('keyed'));
  assert.ok(button('Dependencies') && button('Worker') && button('Message queue'));
  assert.equal(button('Work step'), undefined);
  const collapse = ref('#key-toggle');
  collapse.onclick();
  assert.equal(collapse.getAttribute('aria-expanded'), 'false');
  assert.ok(items.hidden);
  assert.equal(api.store.get('legendOpen', true), false);
  collapse.onclick();
  assert.equal(items.hidden, false);
});

test('switching maps changes the cards, search and inspector and restores the last component', async (t) => {
  const files = { 'infra.md': '## Infrastructure\n- jobs (Queue)\n- sender (Worker) -> jobs' };
  const { api, ref, handlers, toggle, location } = await viewerFor(t, files);
  await api.go('n:construction', { select: 'n:verify' });
  await toggle('infrastructure');
  assert.equal(ref('#view-infrastructure').getAttribute('aria-pressed'), 'true');
  assert.equal(api.state.chipEls.size, 2);
  assert.equal(api.state.edgeEls.size, 1);
  assert.match(ref('#context').innerHTML, /2 resources · 1 dependency/);
  ref('#search').value = 'queue';
  handlers['#search:input']();
  assert.match(ref('#results').innerHTML, /jobs/);
  const sender = api.graph.infrastructure.resources.find((r) => r.name === 'sender');
  api.select(sender.id);
  assert.match(ref('#panel').innerHTML, /infra\.md:3/);
  assert.match(ref('#panel').innerHTML, /Depends on[\s\S]+jobs/);
  assert.match(location.hash, /v=infra&s=i%3A/);
  await toggle('components');
  assert.equal(api.state.container, 'n:construction');
  assert.equal(api.state.selected, 'n:verify');
  assert.equal(ref('#view-components').getAttribute('aria-pressed'), 'true');
  await toggle('infrastructure');
  assert.equal(api.state.selected, sender.id);
});

test('an infrastructure deep link without evidence has useful guidance and no fabricated resources', async (t) => {
  const { api, ref, toggle } = await viewerFor(t, {}, '#v=infra&s=i:stale');
  assert.equal(api.state.selected, null);
  assert.equal(api.state.chipEls.size, 0);
  assert.equal(ref('#map-key').hidden, true);
  assert.equal(ref('#empty').hidden, false);
  assert.match(ref('#empty').textContent, /No infrastructure/);
  assert.match(ref('#context').innerHTML, /Terraform, Bicep, CDK/);
  await toggle('components');
  assert.equal(api.state.chipEls.size, 3);
});
