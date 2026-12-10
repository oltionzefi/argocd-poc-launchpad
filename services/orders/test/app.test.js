import { test } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../src/app.js';

test('orders serves its API', async (t) => {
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
  assert.deepEqual((await get('/orders?userId=1&status=paid'))[1].map((o) => o.id), [101]);
  assert.equal((await get('/orders/999'))[0], 404);

  const post = (body) => fetch(`${base}/orders`, { method: 'POST', body });
  const created = await post(JSON.stringify({ userId: 2, productIds: [1, 4] }));
  assert.equal(created.status, 201);
  const { id } = await created.json();
  assert.equal((await get(`/orders/${id}`))[1].status, 'paid');
  assert.equal((await post(JSON.stringify({ userId: 2, productIds: [] }))).status, 400);
  assert.equal((await post(JSON.stringify({ userId: 'x', productIds: [1] }))).status, 400);
  assert.equal((await post('{not json')).status, 400);
});
