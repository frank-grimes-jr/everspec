// A disposable HTTP app around the same editor used by the independent verifier.
import http from 'node:http';
import { once } from 'node:events';
import { save, restore } from '../../examples/ai-dlc/.everspec/sample/editor.mjs';

export async function openDemo(requirements) {
  const app = http.createServer((req, res) => {
    const values = new Map();
    const store = { setItem: (k,v) => values.set(k,v), getItem: k => values.get(k) };
    save(store, 'First edit');
    if (req.url === '/conflict') save(store, 'Second edit');
    res.end(restore(store));
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  const checks = requirements.filter(r => ['DR-1','DR-3'].includes(r.id)).map(({ id, title }) => ({
    id, title, kind: 'http', path: id === 'DR-1' ? '/restore' : '/conflict', expect: 'First edit',
  }));
  return { plan: { url: 'http://127.0.0.1:' + app.address().port, checks }, close: () => app.close() };
}
