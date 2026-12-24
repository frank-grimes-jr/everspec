import test from 'node:test';
import assert from 'node:assert/strict';
import { save, restore } from './build/.everspec/sample/editor.mjs';

test('a second tab cannot silently discard the first edit', () => {
  const values = new Map();
  const tab = () => ({ setItem: values.set.bind(values), getItem: values.get.bind(values) });
  const first = tab(), second = tab();
  save(first, 'First edit');
  save(second, 'Older edit');
  assert.equal(restore(first), 'First edit');
  assert.ok([...values.values()].includes('Older edit'));
});
