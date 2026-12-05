import http from 'node:http';

const products = [
  { id: 1, name: 'Espresso', price: 2.5 },
  { id: 2, name: 'Cappuccino', price: 3.2 },
  { id: 3, name: 'Croissant', price: 2.1 },
];

export const server = http.createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.url === '/healthz') return send(200, { ok: true });
  if (req.url === '/products') return send(200, products);
  send(404, { error: 'not found' });
});
