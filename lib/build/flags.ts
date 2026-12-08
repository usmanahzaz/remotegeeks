import 'server-only';

/**
 * RemoteGeeks Build (the AI website and app builder) is in development. Its home page and /build only show where
 * the builder can be tried: staging and local. The live site keeps the current home page until BUILD_HOME=on is
 * set there (after the builder is tested end to end). BUILD_HOME=off hides it everywhere.
 * Railway sets RAILWAY_ENVIRONMENT_NAME ("live" / "staging") on every service.
 */
export function buildOpen(): boolean {
  const flag = (process.env.BUILD_HOME ?? '').trim().toLowerCase();
  if (flag === 'on') return true;
  if (flag === 'off') return false;
  return (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() !== 'live';
}

/**
 * Where the builder's live preview runs (BUILD_PREVIEW_ORIGIN, e.g. https://preview.remotegeeks.online). AI-written
 * code runs there, so it must be an address that never gets our sign-in cookies: ideally a different domain. With an
 * address set the preview runs like a normal page (browser storage works for the customer's site); without one it
 * falls back to a sandboxed frame on our own address. Returns '' when unset or invalid.
 */
export function previewOrigin(): string {
  const v = (process.env.BUILD_PREVIEW_ORIGIN ?? '').trim();
  if (!v) return '';
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname.endsWith('.localhost') ? u.origin : '';
  } catch {
    return '';
  }
}

/** The addresses the builder screen itself is served from (site, www., portal.): the only pages that may frame the preview. */
export function builderOrigins(): string[] {
  const site = (process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '');
  const portal = (process.env.PORTAL_URL || site.replace(/^(https?:\/\/)(www\.)?/, '$1portal.')).replace(/\/$/, '');
  const www = site.includes('://www.') ? site.replace('://www.', '://') : site.replace('://', '://www.');
  const local = process.env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://portal.localhost:3000'] : [];
  return [...new Set([site, www, portal, ...local])].flatMap((o) => { try { return [new URL(o).origin]; } catch { return []; } });
}
