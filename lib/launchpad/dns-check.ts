import { lookup } from '@/lib/email/resolve';

/**
 * Real DNS checks for a custom domain, from public DNS (DNS-over-HTTPS, since our servers can't use
 * plain DNS). `gatherDns` asks the questions; `evaluateDns` (pure, unit-tested) decides what they mean
 * and explains problems in plain language.
 */

export type DnsAnswers = { txt: string[]; cname: string[]; a: string[]; aaaa: string[]; caa: string[] };
export type DnsTarget = { host: string; token: string; apex: boolean; cnameTarget: string; serverIp: string; serverIpv6?: string | null };
export type Problem = { code: 'txt_missing' | 'route_missing' | 'route_wrong' | 'cloudflare_proxy' | 'aaaa_wrong' | 'caa_blocks' | 'cname_at_apex'; text: string };
export type DnsVerdict = { txtOk: boolean; routeOk: boolean; status: 'ok' | 'pending' | 'wrong'; problems: Problem[]; seen: string[] };

// Cloudflare's published proxy ranges (https://www.cloudflare.com/ips-v4): a proxied (orange-cloud) record answers with these
const CLOUDFLARE_V4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
const ipNum = (ip: string) => ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
export const isCloudflareIp = (ip: string) => /^\d+\.\d+\.\d+\.\d+$/.test(ip) && CLOUDFLARE_V4.some((cidr) => {
  const [net, bits] = cidr.split('/');
  const size = 2 ** (32 - Number(bits));
  const start = ipNum(net);
  return ipNum(ip) >= start && ipNum(ip) < start + size;
});

const norm = (h: string) => h.toLowerCase().replace(/\.$/, '');

/** CAA: if any "issue" records exist, one must allow Let's Encrypt (which issues our certificates). */
export function caaAllowsLetsEncrypt(caa: string[]): boolean {
  const issue = caa.map((c) => /^\d+\s+(issue|issuewild)\s+"?([^";\s]*)/i.exec(c.trim())).filter((m): m is RegExpExecArray => !!m && m[1].toLowerCase() === 'issue');
  if (!issue.length) return true;
  return issue.some((m) => norm(m[2]) === 'letsencrypt.org');
}

export function evaluateDns(t: DnsTarget, a: DnsAnswers): DnsVerdict {
  const problems: Problem[] = [];
  const txtOk = a.txt.some((v) => v.trim() === `launchpad-verify=${t.token}`);
  if (!txtOk) problems.push({ code: 'txt_missing', text: `The TXT record _launchpad.${t.host} isn’t visible yet (or has a different value).` });

  const cnames = a.cname.map(norm);
  const cnameOk = cnames.includes(norm(t.cnameTarget));
  const aOk = a.a.length > 0 && a.a.every((ip) => ip === t.serverIp);
  const proxied = a.a.length > 0 && a.a.every(isCloudflareIp) && !aOk;
  let routeOk = t.apex ? aOk : cnameOk || aOk;

  if (proxied) {
    problems.push({ code: 'cloudflare_proxy', text: 'Cloudflare’s proxy (orange cloud) is on for this record. Set it to “DNS only” (grey cloud) so we can issue the HTTPS certificate. You can turn the proxy back on afterwards with SSL mode “Full (strict)”.' });
    routeOk = false;
  } else if (!routeOk) {
    if (!a.a.length && !cnames.length) problems.push({ code: 'route_missing', text: t.apex ? `There’s no A record for ${t.host} yet.` : `There’s no CNAME record for ${t.host} yet.` });
    else problems.push({ code: 'route_wrong', text: `${t.host} points to ${[...cnames, ...a.a].join(', ')} instead of ${t.apex ? t.serverIp : t.cnameTarget}. Change that record to the value above.` });
  }
  // A stray AAAA record sends IPv6 visitors (and the certificate check) somewhere else
  const badV6 = a.aaaa.filter((ip) => !t.serverIpv6 || ip !== t.serverIpv6);
  if (badV6.length && routeOk && !cnameOk) problems.push({ code: 'aaaa_wrong', text: `There’s also an AAAA (IPv6) record pointing to ${badV6.join(', ')}. Delete it, or IPv6 visitors will reach the old site.` });
  if (!caaAllowsLetsEncrypt(a.caa)) problems.push({ code: 'caa_blocks', text: 'A CAA record on this domain doesn’t allow Let’s Encrypt, which issues our HTTPS certificates. Add a CAA record: 0 issue "letsencrypt.org".' });

  const blocking = problems.some((p) => p.code === 'aaaa_wrong' || p.code === 'caa_blocks');
  const status = txtOk && routeOk && !blocking ? 'ok' : (a.a.length || cnames.length) && !routeOk ? 'wrong' : 'pending';
  return { txtOk, routeOk, status, problems, seen: [...cnames, ...a.a] };
}

/** Asks public DNS everything evaluateDns needs. */
export async function gatherDns(host: string): Promise<DnsAnswers> {
  const [txt, cname, a, aaaa, caa] = await Promise.all([
    lookup(`_launchpad.${host}`, 'TXT'),
    lookup(host, 'CNAME'),
    lookup(host, 'A'),
    lookup(host, 'AAAA'),
    caaFor(host),
  ]);
  return { txt, cname, a, aaaa, caa };
}

/** CAA applies from the closest name up the tree that has records. */
async function caaFor(host: string): Promise<string[]> {
  const labels = host.split('.');
  for (let i = 0; i < labels.length - 1; i++) {
    const rows = await lookup(labels.slice(i).join('.'), 'CAA');
    if (rows.length) return rows;
  }
  return [];
}
