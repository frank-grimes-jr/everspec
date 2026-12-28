import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProject, cleanup } from './helpers.mjs';
import { readProduct, saveProduct, productFor, initialProduct } from '../tools/console/product.mjs';

const graph = { project:{ summary:'A shared world' }, nodes:[{ id:'market' }] };
const requirements = [{ id:'AC-1',title:'Buy a map',targets:['n:market'] }];
const slice = { id:'one', feature:'hunt', release:'first', scope:'Shop',
  stories:[{ id:'buy', title:'Visit shop',checks:['AC-1'] }], dependencies:[],
  delivery:'built',priority:'High',result:'unknown',metric:'',evidence:'',deferred:'' };
const product = { ...initialProduct('A shared world'), features:[{ id:'hunt', name:'Treasure hunt',
  audience:'Players', outcome:'Revisit old zones' }], slices:[slice] };

test('legacy criteria survive product planning, and stale tabs cannot replace a newer plan', t => {
  const root = makeProject({ '.everspec/requirements.json':JSON.stringify({version:1,requirements}) });
  t.after(() => cleanup(root));
  const { revision,items } = readProduct(root,graph);
  const updated = saveProduct(root,graph,{ revision,product });
  assert.deepEqual(updated.items,items);
  assert.notEqual(updated.revision,revision);
  assert.throws(() => saveProduct(root,graph,{revision,product}),/another window/);
  const added = { id:'P-2f8a32db-7331-4005-b742-1fa35b103df9', title:'Claim a chest', targets:['n:market'] };
  const next = structuredClone(product);
  next.slices[0].stories[0].checks.push(added.id);
  assert.throws(() => saveProduct(root,graph,{ revision:updated.revision,product:next,additions:[{...added,targets:['n:missing']}] }));
  assert.deepEqual(readProduct(root,graph),updated);
  const result = saveProduct(root,graph,{ revision:updated.revision,product:next,additions:[added] });
  assert.equal(result.items[1].status,'Planned');
  assert.deepEqual(result,readProduct(root,graph));
});

test('progress belongs to one feature in one release, with distinct evidence for outcomes', () => {
  const parse = changes => productFor({ ...product,slices:[{...slice,...changes}] },requirements);
  assert.throws(() => parse({result:'met'}),/observation/);
  assert.throws(() => parse({paths:['../src']}));
  assert.throws(() => parse({dependencies:['hunt']}));
  assert.throws(() => parse({stories:[{id:'story',title:'Broken',checks:['missing']}]}));
  assert.throws(() => parse({release:'missing'}));
  assert.throws(() => parse({delivery:'green'}));
  const next = { ...product, slices:[slice,{ ...slice,id:'two',delivery:'planned' }] };
  assert.throws(() => productFor(next,requirements),/once per release/);
  next.releases = [...product.releases,{id:'second',name:'Group play',goal:''}];
  next.slices[1].release = 'second';
  assert.deepEqual(productFor(next,requirements).slices.map(s => s.delivery),['built','planned']);
});

test('release types persist, old MVPs retain their scope, and outdated clients cannot reset a type',t => {
  const legacy = structuredClone(product);
  delete legacy.releases[0].type;
  const root = makeProject({ '.everspec/requirements.json':JSON.stringify({ version:1,requirements,product:legacy }) });
  t.after(() => cleanup(root));
  const before = readProduct(root,graph);
  assert.equal(before.product.releases[0].type,'MVP');
  assert.equal(initialProduct('New').releases[0].type,'General');
  assert.throws(() => initialProduct('New','Next','unknown'),/release type/);
  const next = structuredClone(before.product);
  next.releases[0].type = 'Maintenance';
  const after = saveProduct(root,graph,{revision:before.revision,product:next});
  assert.equal(after.product.releases[0].type,'Maintenance');
  assert.deepEqual(after.product.slices,before.product.slices);
  assert.deepEqual(after.items,before.items);
  const saved = saveProduct(root,graph,{revision:after.revision,product:legacy});
  assert.equal(saved.product.releases[0].type,'Maintenance');
  next.releases[0].type = 'Invalid';
  assert.throws(() => saveProduct(root,graph,{revision:saved.revision,product:next}),/release type/);
  assert.deepEqual(readProduct(root,graph),saved);
});
