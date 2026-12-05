import http from 'node:http';

const users = [
  { id: 1, name: 'Ada' },
  { id: 2, name: 'Linus' },
];

export const server = http.createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.url === '/healthz') return send(200, { ok: true });
  if (req.url === '/users') return send(200, users);
  send(404, { error: 'not found' });
});
