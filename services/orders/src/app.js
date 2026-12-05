import http from 'node:http';

const orders = [
  { id: 101, userId: 1, productIds: [1, 3], status: 'paid' },
  { id: 102, userId: 2, productIds: [2], status: 'shipped' },
];

export const server = http.createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.url === '/healthz') return send(200, { ok: true });
  if (req.url === '/orders') return send(200, orders);
  send(404, { error: 'not found' });
});
