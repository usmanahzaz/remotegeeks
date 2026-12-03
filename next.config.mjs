import { withPayload } from '@payloadcms/next/withPayload';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Through server actions: ticket attachments (5 files of 10 MB) and Launchpad zip uploads (50 MB); each is checked
  // again on the server
  // The middleware reads every request first and, by default, keeps only the first 10 MB of the body: a larger upload
  // reached the server action cut off ("Unexpected end of form") and the page crashed. Both limits must cover uploads.
  experimental: { serverActions: { bodySizeLimit: '52mb' }, middlewareClientMaxBodySize: '52mb' },
  poweredByHeader: false,
  // OAuth discovery for AI apps connecting to Launchpad's MCP server (lib/launchpad/oauth/core.ts)
  // The Web Hosting page is gone (WordPress is a Launchpad template now): old links land on Launchpad
  async redirects() {
    return [{ source: '/web-hosting', destination: '/launchpad', permanent: true }];
  },
  async rewrites() {
    const resource = '/api/launchpad/oauth/metadata/resource';
    const server = '/api/launchpad/oauth/metadata/server';
    return [
      { source: '/.well-known/oauth-protected-resource', destination: resource },
      { source: '/.well-known/oauth-protected-resource/:path*', destination: resource },
      { source: '/.well-known/oauth-authorization-server', destination: server },
      { source: '/.well-known/oauth-authorization-server/:path*', destination: server },
    ];
  },
  async headers() {
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://checkout.stripe.com" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.stripe.com")' },
      ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
    ];
    return [{ source: '/:path*', headers: security }];
  },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
