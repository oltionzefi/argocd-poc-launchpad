import { server } from './app.js';

const port = process.env.PORT ?? 3000;
server.listen(port, () => console.log(`listening on :${port}`));
// k8s sends SIGTERM on rollout; close cleanly instead of waiting out the 30s grace period
process.on('SIGTERM', () => server.close(() => process.exit(0)));
