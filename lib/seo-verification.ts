/**
 * The code from a site-verification tag. Accepts the whole tag (<meta name="google-site-verification" content="X" />)
 * or just X. Returns null when what was pasted isn't a plain code, so nothing odd ever reaches the page.
 */
export function verificationCode(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const fromTag = /content\s*=\s*["']([^"']+)["']/i.exec(raw)?.[1] ?? raw;
  const value = fromTag.trim();
  return /^[A-Za-z0-9_\-=.:+/]{4,200}$/.test(value) ? value : null;
}

type Verification = { google?: string; yandex?: string; other?: Record<string, string> };

/** The verification tags saved in the admin (Website pages → Search engines), as Next.js metadata. */
export async function siteVerification(): Promise<Verification | undefined> {
  try {
    const [{ getPayload }, { default: config }] = await Promise.all([import('payload'), import('@payload-config')]);
    const payload = await getPayload({ config });
    const s = await payload.findGlobal({ slug: 'seo-settings', depth: 0, overrideAccess: true });
    const other: Record<string, string> = {};
    const add = (name: string, v?: string | null) => { const c = v ? verificationCode(v) : null; if (c) other[name] = c; };
    add('msvalidate.01', s.bing);
    add('facebook-domain-verification', s.facebook);
    add('p:domain_verify', s.pinterest);
    for (const row of s.extra ?? []) if (/^[a-z0-9:._-]{2,60}$/i.test(row.name)) add(row.name, row.content);
    const google = s.google ? verificationCode(s.google) ?? undefined : undefined;
    const yandex = s.yandex ? verificationCode(s.yandex) ?? undefined : undefined;
    return google || yandex || Object.keys(other).length ? { google, yandex, other } : undefined;
  } catch {
    return undefined; // no database (build) or settings not created yet
  }
}
