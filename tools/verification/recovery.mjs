import test from 'node:test';
import assert from 'node:assert/strict';
import { recover } from './build/.everspec/sample/recovery.mjs';

test('a timeout offers a manual choice without writing to storage', async () => {
  const store = { getItem: key => key === 'draft' ? 'First edit' : null, setItem: () => assert.fail() };
  const choice = await recover(store, async () => { throw new Error('timeout'); });
  assert.deepEqual(choice, { mode: 'manual', text: 'First edit' });
});
