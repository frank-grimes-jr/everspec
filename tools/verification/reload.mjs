import test from 'node:test';
import assert from 'node:assert/strict';
import { save, restore } from './build/.everspec/sample/editor.mjs';

test('a new editor can read the saved value from the same store', () => {
  const values = new Map();
  save({ setItem: values.set.bind(values) }, 'First edit');
  assert.equal(restore({ getItem: values.get.bind(values) }), 'First edit');
});
