import { Resolver } from 'dns/promises';
import type { RequiredRecord } from '../suppliers/email-types';

/**
 * Checks a domain's live DNS against what the email provider needs.
 *  - public resolvers (1.1.1.1, 8.8.8.8) show what the rest of the internet sees → "ok"
 *  - the domain's own authoritative nameservers show what has been saved → "pending" while it propagates
 * Nothing is marked configured because an API call succeeded — only real DNS answers count.
 */
export type RecordState = 'ok' | 'pending' | 'missing' | 'conflict';
export type RecordCheck = RequiredRecord & { state: RecordState; found?: string; note?: string; required: boolean; why: string };
export type DnsCheckResult = {
  checks: RecordCheck[];
  ready: boolean;
  /** Mail servers other than the provider's (changing these moves where email is delivered). */
  otherMx: string[];
  existingSpf?: string;
  existingDmarc?: string;
  checkedAt: string;
};

export const RECORD_WHY: Record<RequiredRecord['purpose'], string> = {
  MX: 'Delivers incoming email to your new inboxes.',
  SPF: 'Authorises our mail servers to send for your domain, so your emails pass spam checks.',
  DKIM: 'Digitally signs the email you send so other servers can trust it.',
  DMARC: 'Tells other servers what to do with email that fails those checks.',
  VERIFY: 'Proves you own the domain.',
};

const makeResolver = (servers: string[]) => {
  const r = new Resolver({ timeout: 4000, tries: 2 });
  r.setServers(servers);
  return r;
};
export const fqdn = (host: string, domain: string) => (host === '@' ? domain : `${host}.${domain}`);
export const normTxt = (s: string) => s.replace(/^"|"$/g, '').replace(/"\s*"/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const normHost = (h: string) => h.toLowerCase().replace(/\.$/, '');

type View = { mx: string[]; txt: (name: string) => Promise<string[]> };
async function view(r: Resolver, domain: string): Promise<View> {
  // ignore a "null MX" (RFC 7505: the domain accepts no mail), which resolves to an empty host
  const mx = (await r.resolveMx(domain).catch(() => [] as { exchange: string }[])).map((m) => normHost(m.exchange)).filter((h) => h && h !== '.');
  const cache = new Map<string, Promise<string[]>>();
  const txt = (name: string) => {
    if (!cache.has(name)) cache.set(name, r.resolveTxt(name).then((rows) => rows.map((p) => p.join(''))).catch(() => []));
    return cache.get(name)!;
  };
  return { mx, txt };
}

/** `simulated` replaces real lookups (mock supplier in development, whose domains aren't on the internet). */
export async function checkEmailDns(domain: string, required: RequiredRecord[], authoritativeIps: string[] = [], simulated?: { mx: string[]; txt: Record<string, string[]> }): Promise<DnsCheckResult> {
  const sim: View | null = simulated ? { mx: simulated.mx, txt: async (name) => simulated.txt[name] ?? [] } : null;
  const pub = sim ?? (await view(makeResolver(['1.1.1.1', '8.8.8.8']), domain));
  const auth = sim ?? (authoritativeIps.length ? await view(makeResolver(authoritativeIps), domain) : null);
  const wantedMx = new Set(required.filter((x) => x.purpose === 'MX').map((x) => normHost(x.value)));
  const otherMx = [...new Set([...pub.mx, ...(auth?.mx ?? [])])].filter((h) => !wantedMx.has(h));
  const findSpf = (rows: string[]) => rows.find((t) => normTxt(t).startsWith('v=spf1'));
  const existingSpf = findSpf(await (auth ?? pub).txt(domain)) ?? findSpf(await pub.txt(domain));
  let existingDmarc: string | undefined;
  const checks: RecordCheck[] = [];

  // state from "is it live publicly?" and "is it saved at the nameservers?"
  const st = (live: boolean, saved: boolean): RecordState => (live ? 'ok' : saved ? 'pending' : 'missing');

  for (const rec of required) {
    const base = { ...rec, why: RECORD_WHY[rec.purpose] };
    if (rec.purpose === 'MX') {
      const v = normHost(rec.value);
      const state = st(pub.mx.includes(v), !!auth?.mx.includes(v));
      checks.push({ ...base, required: true, state: state === 'ok' && otherMx.length ? 'conflict' : state, found: pub.mx.join(', ') || undefined, note: state === 'ok' && otherMx.length ? `Old mail servers still listed: ${otherMx.join(', ')}` : undefined });
    } else if (rec.purpose === 'SPF') {
      const include = rec.value.match(/include:\S+/)?.[0]?.toLowerCase() ?? '';
      const has = (rows: string[]) => { const s = findSpf(rows); return !!s && (!include || normTxt(s).includes(include)); };
      const live = has(await pub.txt(domain));
      const saved = auth ? has(await auth.txt(domain)) : false;
      const state = st(live, saved);
      const conflict = state === 'missing' && !!existingSpf;
      checks.push({ ...base, required: true, state: conflict ? 'conflict' : state, found: existingSpf, note: conflict ? `You already have an SPF record. We’ll add “${include}” to it rather than create a second one.` : undefined });
    } else if (rec.purpose === 'DMARC') {
      const name = fqdn(rec.host, domain);
      const find = (rows: string[]) => rows.find((t) => normTxt(t).startsWith('v=dmarc1'));
      const live = find(await pub.txt(name));
      const saved = auth ? find(await auth.txt(name)) : undefined;
      existingDmarc = live ?? saved;
      checks.push({ ...base, required: false, state: st(!!live, !!saved), found: existingDmarc, note: existingDmarc && normTxt(existingDmarc) !== normTxt(rec.value) ? 'You already have a DMARC policy — we keep yours as it is.' : undefined });
    } else {
      const name = fqdn(rec.host, domain);
      const match = (rows: string[]) => rows.some((v) => normTxt(v) === normTxt(rec.value));
      const pubRows = await pub.txt(name);
      const state = st(match(pubRows), auth ? match(await auth.txt(name)) : false);
      const conflict = state === 'missing' && pubRows.length > 0;
      checks.push({ ...base, required: rec.purpose !== 'DKIM', state: conflict ? 'conflict' : state, found: pubRows[0], note: conflict ? 'A different value is set here.' : undefined });
    }
  }
  const okish = (c: RecordCheck) => c.state === 'ok' || (c.purpose === 'MX' && c.state === 'conflict');
  return { checks, ready: checks.filter((c) => c.required).every(okish), otherMx, existingSpf, existingDmarc, checkedAt: new Date().toISOString() };
}
