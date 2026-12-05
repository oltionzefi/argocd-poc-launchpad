import { test } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../src/app.js';

test('catalog serves /healthz, /products and 404', async (t) => {
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;

  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  const list = await (await fetch(`${base}/products`)).json();
  assert.ok(list.length > 0);
  assert.equal((await fetch(`${base}/nope`)).status, 404);
});
