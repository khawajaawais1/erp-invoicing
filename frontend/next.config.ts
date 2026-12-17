import path from 'node:path';
import type { NextConfig } from 'next';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';

// Content-Security-Policy is set per request with a nonce in src/middleware.ts (lib/csp.ts).

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@erp/shared'],
  serverExternalPackages: ['@react-pdf/renderer', 'undici'],
  // pnpm monorepo: trace dependencies from the repository root.
  outputFileTracingRoot: path.join(__dirname, '..'),
  // pdfkit loads its standard fonts (Helvetica…) with a dynamic require that file tracing
  // can't see; without these files every PDF fails on Vercel ("Cannot load the standard
  // font Helvetica"). '/**' covers the PDF route and the server actions that email PDFs.
  outputFileTracingIncludes: {
    '/**': ['../node_modules/.pnpm/pdfkit@*/node_modules/pdfkit/js/standard-fonts/**'],
  },
  experimental: {
    serverActions: { bodySizeLimit: '2mb' },
  },
  images: {
    remotePatterns: supabaseUrl
      ? [{ protocol: 'https', hostname: new URL(supabaseUrl).hostname }]
      : [],
  },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

export default nextConfig;
