import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';

/**
 * Basic abuse prevention for Launchpad: refuse apps that are clearly crypto miners or known phishing
 * kits, plus anything matching the admin's own blocklist (Launchpad settings → Abuse blocklist).
 * Checked when an app is created and when its commands change. It's a first line of defence; staff
 * can always suspend an app from the admin.
 */

const BUILT_IN: { re: RegExp; label: string }[] = [
  { re: /\b(xmrig|xmr-stak|cpuminer|minerd|ccminer|nbminer|t-rex|lolminer|ethminer|nanominer|phoenixminer|teamredminer|gminer|srbminer|bzminer)\b/i, label: 'crypto-mining software' },
  { re: /stratum\+(tcp|ssl|tls):\/\//i, label: 'a mining pool connection' },
  { re: /\b(nicehash|moneroocean|minexmr|supportxmr|2miners|f2pool|nanopool|hashvault)\b/i, label: 'a mining pool' },
  { re: /\b(evilginx\d*|modlishka|muraena|16shop)\b/i, label: 'a known phishing kit' },
];

/** Built-in patterns only (pure, for tests): the label of the first match, or null. */
export function matchBuiltIn(text: string): string | null {
  return BUILT_IN.find((b) => b.re.test(text))?.label ?? null;
}

async function adminPatterns(): Promise<RegExp[]> {
  try {
    const payload = await getPayload({ config });
    const s = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true });
    return String(s.abuseBlocklist ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
      try { return new RegExp(l, 'i'); } catch { return new RegExp(l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); }
    });
  } catch { return []; }
}

/** Returns a customer-safe reason if the app looks abusive, else null. Records every block in the audit log. */
export async function checkAbuse(input: { organisationId: number; repo?: string | null; texts: (string | null | undefined)[]; where: string }): Promise<string | null> {
  const haystack = [input.repo ?? '', ...input.texts.map((t) => t ?? '')].join('\n').slice(0, 200_000);
  let hit: string | null = null;
  hit = matchBuiltIn(haystack);
  if (!hit) for (const re of await adminPatterns()) if (re.test(haystack)) { hit = 'content our terms don’t allow'; break; }
  if (!hit) return null;
  const payload = await getPayload({ config });
  await audit(payload, { action: 'launchpad.abuse_blocked', actorType: 'system', entity: 'organisations', entityId: String(input.organisationId), meta: { where: input.where, repo: input.repo ?? null, matched: hit } });
  return `This app can’t be hosted on Launchpad: it appears to include ${hit}. If you think this is a mistake, contact support.`;
}
