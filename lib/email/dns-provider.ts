import { Resolver } from 'dns/promises';

/**
 * Where is a domain's DNS actually hosted? Answered from its live authoritative nameservers
 * (never from who registered it — a domain bought here can still use Cloudflare or GoDaddy DNS).
 */
export type ProviderGuide = { login: string; dnsSection: string; notes?: string[] };
export type KnownProvider = { key: string; name: string; match: RegExp; guide: ProviderGuide };

export const PROVIDERS: KnownProvider[] = [
  { key: 'cloudflare', name: 'Cloudflare', match: /\.ns\.cloudflare\.com$/, guide: { login: 'https://dash.cloudflare.com', dnsSection: 'Select your domain → DNS → Records → Add record', notes: ['Set every email record to “DNS only” (grey cloud). Mail records must never be proxied.'] } },
  { key: 'godaddy', name: 'GoDaddy', match: /\.domaincontrol\.com$/, guide: { login: 'https://dcc.godaddy.com/control/portfolio', dnsSection: 'My Products → your domain → DNS → Manage DNS → Add New Record', notes: ['GoDaddy calls the host field “Name”. Use @ for the domain itself.'] } },
  { key: 'namecheap', name: 'Namecheap', match: /\.registrar-servers\.com$/, guide: { login: 'https://ap.www.namecheap.com/domains/list', dnsSection: 'Domain List → Manage → Advanced DNS → Add New Record', notes: ['For MX records, first set “Mail Settings” to “Custom MX”.'] } },
  { key: 'hostinger', name: 'Hostinger', match: /\.dns-parking\.com$|hostinger/, guide: { login: 'https://hpanel.hostinger.com/domains', dnsSection: 'Domains → your domain → DNS / Nameservers → Manage DNS records' } },
  { key: 'bluehost', name: 'Bluehost', match: /bluehost\.com$/, guide: { login: 'https://my.bluehost.com', dnsSection: 'Domains → your domain → DNS → Add record' } },
  { key: 'google', name: 'Google Cloud DNS', match: /^ns-cloud-[a-z]\d\.googledomains\.com$/, guide: { login: 'https://console.cloud.google.com/net-services/dns/zones', dnsSection: 'Cloud DNS → your zone → Add standard' } },
  { key: 'squarespace', name: 'Squarespace', match: /squarespacedns\.com$|googledomains\.com$/, guide: { login: 'https://account.squarespace.com/domains', dnsSection: 'Domains → your domain → DNS → Custom records → Add record' } },
  { key: 'wix', name: 'Wix', match: /wixdns\.net$/, guide: { login: 'https://manage.wix.com/account/domains', dnsSection: 'Domains → ⋯ next to your domain → Manage DNS records' } },
  { key: 'ionos', name: 'IONOS', match: /ui-dns\.(com|de|org|biz)$/, guide: { login: 'https://my.ionos.com/domains', dnsSection: 'Domains & SSL → your domain → DNS → Add record' } },
  { key: 'route53', name: 'Amazon Route 53', match: /awsdns-\d+\./, guide: { login: 'https://console.aws.amazon.com/route53/v2/hostedzones', dnsSection: 'Hosted zones → your domain → Create record' } },
  { key: 'azure', name: 'Microsoft Azure DNS', match: /azure-dns\./, guide: { login: 'https://portal.azure.com', dnsSection: 'DNS zones → your domain → + Record set' } },
  { key: 'digitalocean', name: 'DigitalOcean', match: /\.digitalocean\.com$/, guide: { login: 'https://cloud.digitalocean.com/networking/domains', dnsSection: 'Networking → Domains → your domain → Create new record' } },
  { key: 'vercel', name: 'Vercel', match: /vercel-dns\.com$/, guide: { login: 'https://vercel.com/dashboard/domains', dnsSection: 'Domains → your domain → DNS Records → Add' } },
  { key: 'siteground', name: 'SiteGround', match: /siteground\.net$/, guide: { login: 'https://my.siteground.com', dnsSection: 'Websites → Site Tools → Domain → DNS Zone Editor' } },
  { key: '123reg', name: '123 Reg', match: /123-reg\.co\.uk$/, guide: { login: 'https://www.123-reg.co.uk/secure', dnsSection: 'Your domain → Manage DNS → Advanced DNS' } },
  { key: 'hover', name: 'Hover', match: /hover\.com$/, guide: { login: 'https://www.hover.com/control_panel', dnsSection: 'Your domain → DNS → Add a record' } },
  { key: 'porkbun', name: 'Porkbun', match: /porkbun\.com$/, guide: { login: 'https://porkbun.com/account/domainsSpeedy', dnsSection: 'Domain Management → DNS → Add record' } },
  { key: 'gandi', name: 'Gandi', match: /gandi\.net$/, guide: { login: 'https://admin.gandi.net/domain', dnsSection: 'Domain → DNS records → Add record' } },
  { key: 'resellerclub', name: 'RemoteGeeks DNS', match: /(^|\.)(dns\d?\.)?(resellerclub|foundationapi|parkingcrew|myorderbox|rcdns)\./, guide: { login: '/panel/domains', dnsSection: 'Domains → your domain → DNS records' } },
];

export const GENERIC_GUIDE: ProviderGuide = { login: '', dnsSection: 'Find the “DNS”, “DNS zone” or “DNS records” page for your domain' };

const publicResolver = () => {
  const r = new Resolver({ timeout: 4000, tries: 2 });
  r.setServers(['1.1.1.1', '8.8.8.8']);
  return r;
};

/** The zone's authoritative nameservers (walks up from subdomains). Empty when the domain doesn't resolve. */
export async function lookupNameservers(domain: string): Promise<string[]> {
  const r = publicResolver();
  const labels = domain.toLowerCase().replace(/\.$/, '').split('.');
  for (let i = 0; i < labels.length - 1; i++) {
    try {
      const ns = await r.resolveNs(labels.slice(i).join('.'));
      if (ns.length) return [...new Set(ns.map((n) => n.toLowerCase().replace(/\.$/, '')))].sort();
    } catch { /* try the parent zone */ }
  }
  return [];
}

/** IP addresses of the authoritative nameservers, used to see records the moment they're saved. */
export async function nameserverIps(nameservers: string[]): Promise<string[]> {
  const r = publicResolver();
  const ips = await Promise.all(nameservers.slice(0, 4).map((ns) => r.resolve4(ns).catch(() => [] as string[])));
  return [...new Set(ips.flat())].slice(0, 4);
}

export function identifyProvider(nameservers: string[], ownNameservers: string[] = []): KnownProvider | null {
  if (!nameservers.length) return null;
  const own = new Set(ownNameservers.map((n) => n.toLowerCase()));
  if (own.size && nameservers.every((n) => own.has(n))) return PROVIDERS.find((p) => p.key === 'resellerclub')!;
  return PROVIDERS.find((p) => nameservers.some((n) => p.match.test(n))) ?? null;
}
