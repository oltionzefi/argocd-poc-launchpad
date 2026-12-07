import http from 'node:http';

const SERVICE = 'catalog';
const products = [
  { id: 1, name: 'Espresso', price: 2.5, category: 'drinks' },
  { id: 2, name: 'Cappuccino', price: 3.2, category: 'drinks' },
  { id: 3, name: 'Croissant', price: 2.1, category: 'food' },
  { id: 4, name: 'Bagel', price: 2.8, category: 'food' },
];

const routes = {
  // ?q=name search, ?category=drinks, ?maxPrice=3
  'GET /products': ({ query: q }) =>
    products.filter(
      (p) =>
        (!q.has('q') || p.name.toLowerCase().includes(q.get('q').toLowerCase())) &&
        (!q.has('category') || p.category === q.get('category')) &&
        (!q.has('maxPrice') || p.price <= Number(q.get('maxPrice'))),
    ),
  'GET /products/:id': ({ params: [id] }) => products.find((p) => p.id === Number(id)),
  'GET /categories': () => [...new Set(products.map((p) => p.category))],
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
