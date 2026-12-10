import http from 'node:http';

const SERVICE = 'orders';
const STATUSES = ['paid', 'shipped', 'delivered'];
const orders = [
  { id: 101, userId: 1, productIds: [1, 3], status: 'paid' },
  { id: 102, userId: 2, productIds: [2], status: 'shipped' },
  { id: 103, userId: 1, productIds: [2, 4], status: 'delivered' },
];
const isId = (n) => Number.isInteger(n) && n > 0;

const routes = {
  // ?userId=1, ?status=shipped
  'GET /orders': ({ query: q }) =>
    orders.filter(
      (o) =>
        (!q.has('userId') || o.userId === Number(q.get('userId'))) &&
        (!q.has('status') || o.status === q.get('status')),
    ),
  'GET /orders/:id': ({ params: [id] }) => orders.find((o) => o.id === Number(id)),
  // ponytail: in-memory, lost on restart; userId/productIds are not checked against users/catalog
  'POST /orders': ({ body }) => {
    if (!isId(body.userId)) fail(400, 'userId must be a positive integer');
    if (!Array.isArray(body.productIds) || !body.productIds.length || !body.productIds.every(isId))
      fail(400, 'productIds must be a non-empty array of positive integers');
    const order = { id: Math.max(...orders.map((o) => o.id)) + 1, userId: body.userId, productIds: body.productIds, status: 'paid' };
    orders.push(order);
    return order;
  },
  'GET /statuses': () => STATUSES,
};

// Tiny router. A handler returns the response body (undefined = 404) or throws { status, error }.
// GET / lists the routes. POST answers 201 and gets the parsed JSON body.
// ponytail: copied into each service (separate build contexts); a shared package if it grows.
const pattern = (path) => new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$');
const fail = (status, error) => {
  throw { status, error };
};
const readJson = async (req) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    fail(400, 'body is not valid JSON');
  }
};

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === '/healthz') return send(200, { ok: true });
  if (url.pathname === '/') return send(200, { service: SERVICE, routes: Object.keys(routes) });
  for (const [key, handler] of Object.entries(routes)) {
    const [method, path] = key.split(' ');
    const params = req.method === method && url.pathname.match(pattern(path))?.slice(1);
    if (!params) continue;
    try {
      const body = req.method === 'POST' ? await readJson(req) : undefined;
      const out = handler({ query: url.searchParams, params, body });
      return out === undefined ? send(404, { error: 'not found' }) : send(req.method === 'POST' ? 201 : 200, out);
    } catch (e) {
      if (!e.status) console.error(e);
      return send(e.status ?? 500, { error: e.error ?? 'internal error' });
    }
  }
  send(404, { error: 'not found' });
});
