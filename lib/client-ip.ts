/** Working out the visitor's IP address behind Railway's proxy and Cloudflare (no server-only imports: tested directly). */

/** Cloudflare's published edge ranges (https://www.cloudflare.com/ips/). Only requests from these may name the visitor. */
const CF_V4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
const CF_V6 = ['2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'];

const v4 = (ip: string) => ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
function inV4(ip: string, cidr: string) {
  const [base, bits] = cidr.split('/');
  const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return (v4(ip) & mask) === (v4(base) & mask);
}
function expand6(ip: string) {
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const parts = ip.includes('::') ? [...h, ...Array(8 - h.length - t.length).fill('0'), ...t] : h;
  return parts.map((p) => parseInt(p || '0', 16));
}
function inV6(ip: string, cidr: string) {
  const [base, bitsS] = cidr.split('/');
  let bits = Number(bitsS);
  const a = expand6(ip), b = expand6(base);
  for (let i = 0; i < 8 && bits > 0; i++, bits -= 16) {
    const m = bits >= 16 ? 0xffff : (0xffff << (16 - bits)) & 0xffff;
    if ((a[i] & m) !== (b[i] & m)) return false;
  }
  return true;
}
export function isCloudflare(ip: string) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return CF_V4.some((c) => inV4(ip, c));
  if (ip.includes(':')) { try { return CF_V6.some((c) => inV6(ip, c)); } catch { return false; } }
  return false;
}

/**
 * The visitor's IP. Railway's proxy sets X-Real-IP to the address that connected to it. On the live site that is a
 * Cloudflare edge server shared by many visitors, so when (and only when) the connecting address is Cloudflare's,
 * the visitor's own address comes from CF-Connecting-IP. Anyone connecting directly can't pretend to be someone else.
 */
export function ipFrom(h: Headers) {
  const xff = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  const peer = h.get('x-real-ip')?.trim() || xff[xff.length - 1] || 'unknown';
  const cf = h.get('cf-connecting-ip')?.trim();
  if (cf && cf.length <= 45 && /^[0-9a-f:.]+$/i.test(cf) && isCloudflare(peer)) return cf;
  return peer;
}

