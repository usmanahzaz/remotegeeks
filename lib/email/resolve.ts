import { Resolver } from 'dns/promises';

/**
 * DNS lookups that can't hang a page:
 *  - DNS-over-HTTPS via Cloudflare first (fast everywhere; Railway blocks plain DNS on port 53)
 *  - plain DNS to 1.1.1.1 / 8.8.8.8 only as a fallback, and only where a quick hourly test shows it works
 * Authoritative lookups (asking the domain's own nameservers) only use plain DNS; when it's
 * unavailable they're skipped and records simply show as missing/verified from public DNS.
 */
export type RType = 'NS' | 'MX' | 'TXT' | 'A' | 'CNAME' | 'AAAA' | 'CAA';
export type MxRow = { exchange: string; priority: number };

// Is plain DNS (port 53) usable from this server? Learned once and re-tested hourly.
const g = globalThis as { __rgUdpDns?: { ok: boolean; at: number }; __rgUdpTest?: Promise<boolean> };
const UDP_RECHECK_MS = 60 * 60_000;
function udpUsable(): Promise<boolean> {
  const known = g.__rgUdpDns;
  if (known && Date.now() - known.at < UDP_RECHECK_MS) return Promise.resolve(known.ok);
  // one shared test, however many lookups ask at once
  g.__rgUdpTest ??= (async () => {
    let ok = false;
    try { const r = new Resolver({ timeout: 1500, tries: 1 }); r.setServers(['1.1.1.1']); await r.resolveNs('cloudflare.com'); ok = true; } catch { ok = false; }
    g.__rgUdpDns = { ok, at: Date.now() };
    g.__rgUdpTest = undefined;
    return ok;
  })();
  return g.__rgUdpTest;
}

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
  if (type === 'CNAME') return r.resolveCname(name);
  if (type === 'AAAA') return r.resolve6(name);
  if (type === 'CAA') return (await r.resolveCaa(name)).map((c) => `${c.critical ?? 0} ${c.issue !== undefined ? 'issue' : c.issuewild !== undefined ? 'issuewild' : 'iodef'} "${c.issue ?? c.issuewild ?? c.iodef ?? ''}"`);
  return r.resolve4(name);
}

const NO_ANSWER = new Set(['ENODATA', 'ENOTFOUND', 'ESERVFAIL', 'NXDOMAIN', 'ENONAME']);

async function doh(name: string, type: RType): Promise<unknown[]> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000), cache: 'no-store' });
  if (!res.ok) throw new Error(`DoH ${res.status}`);
  const body = (await res.json()) as { Status: number; Answer?: { type: number; data: string }[] };
  const code = { NS: 2, MX: 15, TXT: 16, A: 1, CNAME: 5, AAAA: 28, CAA: 257 }[type];
  const rows = (body.Answer ?? []).filter((a) => a.type === code).map((a) => a.data);
  if (type === 'MX') return rows.map((d) => { const [p, ...h] = d.split(' '); return { priority: Number(p), exchange: h.join(' ').replace(/\.$/, '') }; });
  if (type === 'TXT') return rows.map((d) => (d.match(/"((?:[^"\\]|\\.)*)"/g) ?? [d]).map((s) => s.replace(/^"|"$/g, '').replace(/\\"/g, '"')).join(''));
  return rows.map((d) => d.replace(/\.$/, ''));
}

/** Public DNS answer (empty when the record doesn't exist or nothing answered). DNS-over-HTTPS first. */
export async function lookup(name: string, type: 'MX'): Promise<MxRow[]>;
export async function lookup(name: string, type: 'NS' | 'TXT' | 'A' | 'CNAME' | 'AAAA' | 'CAA'): Promise<string[]>;
export async function lookup(name: string, type: RType): Promise<unknown[]> {
  try { return await doh(name, type); } catch { /* fall back to plain DNS */ }
  if (!(await udpUsable())) return [];
  try { return await udp(['1.1.1.1', '8.8.8.8'], name, type); } catch { return []; }
}

/** Ask the domain's own nameservers directly (shows records the moment they're saved). */
export async function lookupAt(servers: string[], name: string, type: 'MX'): Promise<MxRow[] | null>;
export async function lookupAt(servers: string[], name: string, type: 'TXT'): Promise<string[] | null>;
export async function lookupAt(servers: string[], name: string, type: 'MX' | 'TXT'): Promise<unknown[] | null> {
  if (!servers.length || !(await udpUsable())) return null;
  try { return await udp(servers, name, type); }
  catch (err) {
    const code = (err as { code?: string }).code ?? '';
    if (NO_ANSWER.has(code)) return [];
    return null;
  }
}


/**
 * Is public DNS answering at all right now? Asked before a "ready" email service is moved back to "records missing":
 * an outage of the resolvers looks exactly like missing records, and must not undo a working setup.
 */
export async function dnsAnswering(): Promise<boolean> {
  try { if ((await doh('cloudflare.com', 'NS')).length) return true; } catch { /* try plain DNS */ }
  if (!(await udpUsable())) return false;
  try { return (await udp(['1.1.1.1', '8.8.8.8'], 'cloudflare.com', 'NS')).length > 0; } catch { return false; }
}
