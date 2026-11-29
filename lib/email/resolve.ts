import { Resolver } from 'dns/promises';

/**
 * DNS lookups that can't hang a page:
 *  - plain DNS (UDP/TCP 53) to 1.1.1.1 / 8.8.8.8 with a short timeout
 *  - if that fails (some hosts block port 53), DNS-over-HTTPS via Cloudflare, and plain DNS is
 *    skipped for 10 minutes so later lookups go straight to HTTPS
 * Authoritative lookups (asking the domain's own nameservers) only use plain DNS; when it's
 * unavailable they're skipped and records simply show as missing/verified from public DNS.
 */
export type RType = 'NS' | 'MX' | 'TXT' | 'A';
export type MxRow = { exchange: string; priority: number };

const g = globalThis as { __rgUdpDnsBlockedUntil?: number };
const udpBlocked = () => (g.__rgUdpDnsBlockedUntil ?? 0) > Date.now();
const markUdpBlocked = () => { g.__rgUdpDnsBlockedUntil = Date.now() + 10 * 60_000; };

const resolver = (servers: string[]) => {
  const r = new Resolver({ timeout: 2500, tries: 1 });
  r.setServers(servers);
  return r;
};

async function udp(servers: string[], name: string, type: RType): Promise<unknown[]> {
  const r = resolver(servers);
  if (type === 'NS') return r.resolveNs(name);
  if (type === 'MX') return r.resolveMx(name);
  if (type === 'TXT') return (await r.resolveTxt(name)).map((parts) => parts.join(''));
  return r.resolve4(name);
}

const NO_ANSWER = new Set(['ENODATA', 'ENOTFOUND', 'ESERVFAIL', 'NXDOMAIN', 'ENONAME']);

async function doh(name: string, type: RType): Promise<unknown[]> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000), cache: 'no-store' });
  if (!res.ok) throw new Error(`DoH ${res.status}`);
  const body = (await res.json()) as { Status: number; Answer?: { type: number; data: string }[] };
  const code = { NS: 2, MX: 15, TXT: 16, A: 1 }[type];
  const rows = (body.Answer ?? []).filter((a) => a.type === code).map((a) => a.data);
  if (type === 'MX') return rows.map((d) => { const [p, ...h] = d.split(' '); return { priority: Number(p), exchange: h.join(' ').replace(/\.$/, '') }; });
  if (type === 'TXT') return rows.map((d) => (d.match(/"((?:[^"\\]|\\.)*)"/g) ?? [d]).map((s) => s.replace(/^"|"$/g, '').replace(/\\"/g, '"')).join(''));
  return rows.map((d) => d.replace(/\.$/, ''));
}

/** Public DNS answer (empty when the record doesn't exist or nothing answered). */
export async function lookup(name: string, type: 'MX'): Promise<MxRow[]>;
export async function lookup(name: string, type: 'NS' | 'TXT' | 'A'): Promise<string[]>;
export async function lookup(name: string, type: RType): Promise<unknown[]> {
  if (!udpBlocked()) {
    try { return await udp(['1.1.1.1', '8.8.8.8'], name, type); }
    catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (NO_ANSWER.has(code)) return [];
      markUdpBlocked(); // timeout / refused: assume port 53 is blocked here
    }
  }
  try { return await doh(name, type); } catch { return []; }
}

/** Ask the domain's own nameservers directly (shows records the moment they're saved). */
export async function lookupAt(servers: string[], name: string, type: 'MX'): Promise<MxRow[] | null>;
export async function lookupAt(servers: string[], name: string, type: 'TXT'): Promise<string[] | null>;
export async function lookupAt(servers: string[], name: string, type: 'MX' | 'TXT'): Promise<unknown[] | null> {
  if (!servers.length || udpBlocked()) return null;
  try { return await udp(servers, name, type); }
  catch (err) {
    const code = (err as { code?: string }).code ?? '';
    if (NO_ANSWER.has(code)) return [];
    return null;
  }
}

export const canAskAuthoritative = () => !udpBlocked();
