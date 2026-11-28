import 'server-only';
import { Resolver } from 'dns/promises';
import type { RequiredRecord } from '../suppliers/email-types';

/**
 * Checks a domain's live DNS against what the email provider needs. Uses public resolvers so the
 * answer matches what the rest of the internet sees (not our server's cache).
 */
export type RecordCheck = RequiredRecord & { state: 'ok' | 'missing' | 'conflict'; found?: string; note?: string; required: boolean };

const resolver = () => {
  const r = new Resolver({ timeout: 4000, tries: 2 });
  r.setServers(['1.1.1.1', '8.8.8.8']);
  return r;
};
const fqdn = (host: string, domain: string) => (host === '@' ? domain : `${host}.${domain}`);
const norm = (s: string) => s.replace(/^"|"$/g, '').replace(/"\s*"/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

async function txt(r: Resolver, name: string) {
  try { return (await r.resolveTxt(name)).map((parts) => parts.join('')); } catch { return []; }
}

export async function checkEmailDns(domain: string, required: RequiredRecord[]): Promise<{ checks: RecordCheck[]; ready: boolean }> {
  const r = resolver();
  const mx = await r.resolveMx(domain).catch(() => [] as { exchange: string; priority: number }[]);
  const mxHosts = mx.map((m) => m.exchange.toLowerCase().replace(/\.$/, ''));
  const rootTxt = await txt(r, domain);
  const checks: RecordCheck[] = [];

  for (const rec of required) {
    if (rec.purpose === 'MX') {
      const ok = mxHosts.includes(rec.value.toLowerCase());
      const others = mxHosts.filter((h) => !required.some((x) => x.purpose === 'MX' && x.value === h));
      checks.push({ ...rec, required: true, state: ok ? (others.length ? 'conflict' : 'ok') : 'missing', found: mxHosts.join(', ') || undefined, note: ok && others.length ? `Remove the old mail servers: ${others.join(', ')}` : undefined });
    } else if (rec.purpose === 'SPF') {
      const spf = rootTxt.find((t) => norm(t).startsWith('v=spf1'));
      const include = rec.value.match(/include:\S+/)?.[0]?.toLowerCase();
      checks.push({ ...rec, required: true, state: !spf ? 'missing' : include && norm(spf).includes(include) ? 'ok' : 'conflict', found: spf, note: spf && include && !norm(spf).includes(include) ? `Add “${include}” to your existing SPF record (keep only one SPF record)` : undefined });
    } else if (rec.purpose === 'DMARC') {
      const d = (await txt(r, fqdn(rec.host, domain))).find((t) => norm(t).startsWith('v=dmarc1'));
      checks.push({ ...rec, required: false, state: d ? 'ok' : 'missing', found: d });
    } else {
      const values = await txt(r, fqdn(rec.host, domain));
      const ok = values.some((v) => norm(v) === norm(rec.value));
      checks.push({ ...rec, required: rec.purpose !== 'DKIM' ? true : false, state: ok ? 'ok' : values.length ? 'conflict' : 'missing', found: values[0] });
    }
  }
  return { checks, ready: checks.filter((c) => c.required).every((c) => c.state === 'ok' || (c.purpose === 'MX' && c.state === 'conflict')) };
}
