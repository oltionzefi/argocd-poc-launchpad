import http from 'node:http';

const SERVICE = 'users';
const users = [
  { id: 1, name: 'Ada', email: 'ada@example.com' },
  { id: 2, name: 'Linus', email: 'linus@example.com' },
  { id: 3, name: 'Grace', email: 'grace@example.com' },
];

const routes = {
  // ?q=name search
  'GET /users': ({ query: q }) =>
    users.filter((u) => !q.has('q') || u.name.toLowerCase().includes(q.get('q').toLowerCase())),
  'GET /users/:id': ({ params: [id] }) => users.find((u) => u.id === Number(id)),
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
