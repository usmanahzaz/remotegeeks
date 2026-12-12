import { withPayload } from '@payloadcms/next/withPayload';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // RemoteGeeks Build checks each AI build with esbuild (a native binary) before saving it: load it, don't bundle it
  serverExternalPackages: ['esbuild'],
  // Through server actions: ticket attachments (5 files of 10 MB) and Launchpad zip uploads (50 MB); each is checked
  // again on the server
  // The proxy (proxy.ts, formerly middleware) reads every request first and, by default, keeps only the first 10 MB
  // of the body: a larger upload reached the server action cut off ("Unexpected end of form") and the page crashed.
  // Both limits must cover uploads. (Next 16 renamed middlewareClientMaxBodySize to proxyClientMaxBodySize.)
  experimental: { serverActions: { bodySizeLimit: '52mb' }, proxyClientMaxBodySize: '52mb', agentUpgrade: false },
  // Next 16's `next dev` otherwise writes an AGENTS.md into the repo on every start
  agentRules: false,
  poweredByHeader: false,
  // CMS images carry their last change as ?v=… (lib/resources/articles.ts) so a replaced cover gets a new address past
  // browser and Cloudflare caches. Next 16 rejects query strings on local images unless a pattern allows them; every
  // other local image stays as before (no query string).
  images: { localPatterns: [{ pathname: '/api/media/file/**' }, { pathname: '/**', search: '' }] },
  // OAuth discovery for AI apps connecting to Launchpad's MCP server (lib/launchpad/oauth/core.ts)
  // The Web Hosting page is gone (WordPress is a Launchpad template now): old links land on Launchpad
  async redirects() {
    // Not on the portal or webmail hosts, whose short addresses (/login, /signup, …) are real pages there
    const site = { missing: [{ type: 'host', value: '(portal|mail|webmail)\\..*' }] };
    return [
      { source: '/web-hosting', destination: '/launchpad', permanent: true },
      // One address for the site: www goes to the bare domain (same page, so search engines see one copy)
      { source: '/:path*', has: [{ type: 'host', value: 'www\\.remotegeeks\\.com' }], destination: 'https://remotegeeks.com/:path*', permanent: true },
      // Addresses people type or that older links use
      { source: '/blog', destination: '/resources', permanent: true, ...site },
      { source: '/blog/:path*', destination: '/resources', permanent: true, ...site },
      { source: '/articles', destination: '/resources', permanent: true, ...site },
      { source: '/contact-us', destination: '/contact', permanent: true, ...site },
      { source: '/about-us', destination: '/about', permanent: true, ...site },
      { source: '/pricing', destination: '/launchpad#pricing', permanent: false, ...site },
      { source: '/plans', destination: '/launchpad#pricing', permanent: false, ...site },
      { source: '/login', destination: '/panel/login', permanent: false, ...site },
      { source: '/signin', destination: '/panel/login', permanent: false, ...site },
      { source: '/sign-in', destination: '/panel/login', permanent: false, ...site },
      { source: '/signup', destination: '/panel/signup', permanent: false, ...site },
      { source: '/sign-up', destination: '/panel/signup', permanent: false, ...site },
      { source: '/register', destination: '/panel/signup', permanent: false, ...site },
      { source: '/dashboard', destination: '/panel', permanent: false, ...site },
      { source: '/terms', destination: '/legal/terms', permanent: true, ...site },
      { source: '/privacy', destination: '/legal/privacy', permanent: true, ...site },
      { source: '/refunds', destination: '/legal/refunds', permanent: true, ...site },
    ];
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
    // "Continue with Google / GitHub / LinkedIn" is a form POST that redirects to the provider, and browsers apply
    // form-action to that redirect too (app/(frontend)/api/auth/[provider]/start). The development stand-in, if set, as well.
    const mockSignIn = process.env.NODE_ENV !== 'production' && process.env.SOCIAL_SIGNIN_MOCK_URL ? ` ${new URL(process.env.SOCIAL_SIGNIN_MOCK_URL).origin}` : '';
    const signIn = `https://accounts.google.com https://github.com https://www.linkedin.com${mockSignIn}`;
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Content-Security-Policy', value: `frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://checkout.stripe.com ${signIn}` },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=(self "https://checkout.stripe.com" "https://js.stripe.com")' },
      ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
    ];
    // The builder's preview sets its own headers (app/(frontend)/api/build/preview): it is framed by the portal from another address.
    return [
      { source: '/((?!api/build/preview$).*)', headers: security },
      // The payment window's card fields (Stripe's frames on js.stripe.com) use our font
      { source: '/fonts/:file*', headers: [{ key: 'Access-Control-Allow-Origin', value: 'https://js.stripe.com' }] },
    ];
  },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
