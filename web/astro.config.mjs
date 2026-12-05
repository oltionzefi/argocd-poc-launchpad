import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

// SSR: the page fetches the services server-side via in-cluster DNS (http://catalog, ...)
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
});
