import { test } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../src/app.js';

test('catalog serves its API', async (t) => {
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;
  const get = async (path) => {
    const res = await fetch(base + path);
    return [res.status, await res.json()];
  };

  assert.equal((await get('/healthz'))[0], 200);
  assert.ok((await get('/'))[1].routes.length > 0);
  assert.equal((await get('/nope'))[0], 404);
  assert.equal((await get('/products'))[1].length, 4);
  assert.equal((await get('/products/1'))[1].name, 'Espresso');
  assert.equal((await get('/products/99'))[0], 404);
  assert.deepEqual((await get('/products?category=food&maxPrice=2.5'))[1].map((p) => p.id), [3]);
  assert.deepEqual((await get('/products?q=CAPP'))[1].map((p) => p.id), [2]);
  assert.deepEqual((await get('/categories'))[1], ['drinks', 'food']);
});
