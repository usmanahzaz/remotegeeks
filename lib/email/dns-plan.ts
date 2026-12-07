import type { RequiredRecord } from '../suppliers/email-types';
import type { DnsRecord } from '../suppliers/types';
import { normTxt } from './dns';

/**
 * Works out the safe changes for email DNS (pure, no I/O):
 *  - adds missing MX / DKIM / DMARC records
 *  - merges our include into an existing SPF record (never a second SPF record)
 *  - keeps an existing DMARC policy as it is
 *  - lists other providers' MX records separately — they're only removed when the customer confirms
 *  - leaves every unrelated record (A, AAAA, CNAME, other TXT…) alone
 */
export type DnsPlan = {
  add: (DnsRecord & { purpose: string })[];
  /** SPF: replace the existing record with a merged one (never a second SPF record). */
  replace: { from: DnsRecord; to: DnsRecord; purpose: string }[];
  /** Other providers' MX records — only removed when the customer confirms. */
  oldMx: DnsRecord[];
  kept: string[];
};

const sameValue = (a: string, b: string) => normTxt(a.replace(/\.$/, '')) === normTxt(b.replace(/\.$/, ''));

/** A TXT value as the record means it: surrounding quotes removed and quoted parts joined ("a" "b" → ab). */
export function unquoteTxt(v: string): string {
  const t = v.trim();
  if (!t.startsWith('"')) return t;
  const parts = [...t.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
  return parts.length ? parts.join('') : t.replace(/^"|"$/g, '');
}

export function planDnsChanges(required: RequiredRecord[], current: DnsRecord[]): DnsPlan {
  const plan: DnsPlan = { add: [], replace: [], oldMx: [], kept: [] };
  const wantedMx = new Set(required.filter((r) => r.purpose === 'MX').map((r) => r.value.toLowerCase().replace(/\.$/, '')));
  for (const rec of required) {
    const at = current.filter((c) => c.host === rec.host && c.type === rec.type);
    if (rec.purpose === 'MX') {
      if (!at.some((c) => sameValue(c.value, rec.value))) plan.add.push({ type: 'MX', host: '@', value: rec.value, priority: rec.priority, ttl: 3600, purpose: 'MX' });
    } else if (rec.purpose === 'SPF') {
      const spf = at.find((c) => normTxt(c.value).startsWith('v=spf1'));
      const include = rec.value.match(/include:\S+/)?.[0] ?? '';
      if (!spf) plan.add.push({ type: 'TXT', host: rec.host, value: rec.value, ttl: 3600, purpose: 'SPF' });
      else if (include && !normTxt(spf.value).includes(include.toLowerCase())) {
        // keep every existing sender; slot Titan in before the final all-mechanism. Work on the unquoted text (some
        // DNS hosts return TXT values in quotes, or split into several quoted parts) so the result is a valid record
        const bare = unquoteTxt(spf.value);
        const merged = /\s[~?+-]?all\s*$/i.test(bare) ? bare.replace(/\s([~?+-]?all)\s*$/i, ` ${include} $1`) : `${bare.trim()} ${include}`;
        plan.replace.push({ from: spf, to: { ...spf, value: merged }, purpose: 'SPF' });
      } else plan.kept.push('SPF already includes our mail servers');
    } else if (rec.purpose === 'DMARC') {
      if (at.some((c) => normTxt(c.value).startsWith('v=dmarc1'))) plan.kept.push('Your existing DMARC policy is kept as it is');
      else plan.add.push({ type: 'TXT', host: rec.host, value: rec.value, ttl: 3600, purpose: 'DMARC' });
    } else {
      if (at.some((c) => sameValue(c.value, rec.value))) continue;
      if (at.length && rec.purpose !== 'DKIM') { plan.kept.push(`A different ${rec.purpose} value exists on ${rec.host}; left unchanged`); continue; }
      plan.add.push({ type: rec.type, host: rec.host, value: rec.value, ttl: 3600, purpose: rec.purpose });
    }
  }
  plan.oldMx = current.filter((c) => c.type === 'MX' && c.host === '@' && !wantedMx.has(c.value.toLowerCase().replace(/\.$/, '')));
  return plan;
}

