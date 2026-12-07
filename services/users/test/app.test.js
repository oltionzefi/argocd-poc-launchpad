import { test } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../src/app.js';

test('users serves its API', async (t) => {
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
  assert.equal((await get('/users'))[1].length, 3);
  assert.equal((await get('/users/2'))[1].name, 'Linus');
  assert.equal((await get('/users/99'))[0], 404);
  assert.deepEqual((await get('/users?q=gr'))[1].map((u) => u.id), [3]);
});
