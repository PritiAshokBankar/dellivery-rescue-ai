import type { NextConfig } from 'next';

// The browser and the evaluators only ever talk to this origin; /api/* is forwarded to NestJS. That keeps the session cookie
// first-party and makes POST /api/eval/... work on the live link itself. Read at build time: redeploy after changing API_URL.
const api = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const config: NextConfig = {
  poweredByHeader: false,
  rewrites: async () => [{ source: '/api/:path*', destination: `${api}/api/:path*` }],
  headers: async () => [{ source: '/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'no-referrer' }] }],
};
export default config;
