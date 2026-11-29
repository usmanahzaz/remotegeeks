import type { DnsRecord } from '../suppliers/types';

/**
 * The customer's own Cloudflare account, reached with an API token they create and paste in.
 * Token permissions needed: Zone → Zone → Edit and Zone → DNS → Edit (for "All zones" in their account).
 * Everything runs on our server; the token is stored encrypted and never sent back to the browser.
 */
export type CfAccount = { id: string; name: string };
export type CfZone = { id: string; name: string; status: 'active' | 'pending' | 'initializing' | 'moved' | 'deleted' | 'deactivated' | string; nameservers: string[]; accountId?: string };
export type CfRecord = DnsRecord & { id: string; proxied?: boolean };

export interface CloudflareApi {
  /** Throws CloudflareError('auth') if the token doesn't work. */
  verify(): Promise<void>;
  accounts(): Promise<CfAccount[]>;
  findZone(name: string): Promise<CfZone | null>;
  createZone(name: string, accountId: string): Promise<CfZone>;
  zone(id: string): Promise<CfZone>;
  /** Ask Cloudflare to re-check the nameservers now instead of waiting. */
  recheck(id: string): Promise<void>;
  listRecords(zoneId: string, domain: string): Promise<CfRecord[]>;
  addRecord(zoneId: string, domain: string, record: DnsRecord & { proxied?: boolean }): Promise<void>;
  deleteRecord(zoneId: string, recordId: string): Promise<void>;
}

export class CloudflareError extends Error {
  constructor(public kind: 'auth' | 'permission' | 'exists' | 'other', message: string) {
    super(message);
    this.name = 'CloudflareError';
  }
}

const API = 'https://api.cloudflare.com/client/v4';
type CfResponse<T> = { success: boolean; errors?: { code: number; message: string }[]; result: T };

const fqdn = (host: string, domain: string) => (host === '@' || host === '' ? domain : `${host}.${domain}`);
const relative = (name: string, domain: string) => (name === domain ? '@' : name.endsWith(`.${domain}`) ? name.slice(0, -(domain.length + 1)) : name);
const toZone = (z: { id: string; name: string; status: string; name_servers?: string[]; account?: { id: string } }): CfZone => ({ id: z.id, name: z.name, status: z.status, nameservers: z.name_servers ?? [], accountId: z.account?.id });

export class CloudflareClient implements CloudflareApi {
  constructor(private token: string) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new CloudflareError('other', 'Cloudflare could not be reached. Please try again.');
    }
    const json = (await res.json().catch(() => null)) as CfResponse<T> | null;
    if (res.ok && json?.success) return json.result;
    const err = json?.errors?.[0];
    if (res.status === 401 || err?.code === 10000 || err?.code === 9109) throw new CloudflareError('auth', 'Cloudflare didn’t accept this API token. Check it was copied in full and hasn’t expired.');
    if (res.status === 403 || err?.code === 9103 || err?.code === 10001) throw new CloudflareError('permission', 'The API token is missing a permission. It needs Zone → Zone → Edit and Zone → DNS → Edit.');
    if (err?.code === 1061 || err?.code === 81057 || err?.code === 81058) throw new CloudflareError('exists', err.message);
    throw new CloudflareError('other', err?.message ?? `Cloudflare returned an error (${res.status}).`);
  }

  async verify() {
    await this.call('GET', '/zones?per_page=1');
  }
  async accounts() {
    return (await this.call<{ id: string; name: string }[]>('GET', '/accounts?per_page=50')).map((a) => ({ id: a.id, name: a.name }));
  }
  async findZone(name: string) {
    const r = await this.call<Parameters<typeof toZone>[0][]>('GET', `/zones?name=${encodeURIComponent(name)}`);
    return r[0] ? toZone(r[0]) : null;
  }
  async createZone(name: string, accountId: string) {
    try {
      return toZone(await this.call('POST', '/zones', { name, account: { id: accountId }, type: 'full', jump_start: true }));
    } catch (err) {
      if (err instanceof CloudflareError && err.kind === 'exists') {
        const z = await this.findZone(name);
        if (z) return z;
        throw new CloudflareError('exists', `${name} is already on another Cloudflare account. Remove it there first.`);
      }
      throw err;
    }
  }
  async zone(id: string) {
    return toZone(await this.call('GET', `/zones/${id}`));
  }
  async recheck(id: string) {
    await this.call('PUT', `/zones/${id}/activation_check`).catch(() => {}); // rate limited by Cloudflare; best effort
  }
  async listRecords(zoneId: string, domain: string) {
    const r = await this.call<{ id: string; type: string; name: string; content: string; ttl: number; priority?: number; proxied?: boolean }[]>('GET', `/zones/${zoneId}/dns_records?per_page=200`);
    return r
      .filter((x) => ['A', 'AAAA', 'CNAME', 'MX', 'TXT'].includes(x.type))
      .map((x) => ({ id: x.id, type: x.type as DnsRecord['type'], host: relative(x.name, domain), value: x.content, ttl: x.ttl === 1 ? 300 : x.ttl, priority: x.priority, proxied: x.proxied }));
  }
  async addRecord(zoneId: string, domain: string, r: DnsRecord & { proxied?: boolean }) {
    await this.call('POST', `/zones/${zoneId}/dns_records`, {
      type: r.type, name: fqdn(r.host, domain), content: r.value, ttl: r.ttl || 1,
      ...(r.type === 'MX' ? { priority: r.priority ?? 10 } : {}),
      ...(r.type === 'A' || r.type === 'AAAA' || r.type === 'CNAME' ? { proxied: !!r.proxied } : {}),
    });
  }
  async deleteRecord(zoneId: string, recordId: string) {
    await this.call('DELETE', `/zones/${zoneId}/dns_records/${recordId}`);
  }
}

/** Stand-in for local development and staging: tokens starting "mock-" (only where ALLOW_MOCK_SUPPLIER=true). */
type MockZone = CfZone & { checks: number; records: CfRecord[] };
const g = globalThis as { __rgMockCloudflare?: Map<string, MockZone> };
const zones: Map<string, MockZone> = (g.__rgMockCloudflare ??= new Map<string, MockZone>());

export class MockCloudflare implements CloudflareApi {
  constructor(private token: string) {}
  async verify() { if (this.token.includes('bad')) throw new CloudflareError('auth', 'Cloudflare didn’t accept this API token. Check it was copied in full and hasn’t expired.'); }
  async accounts() { return [{ id: 'mock-account', name: 'Mock Cloudflare account' }]; }
  // a mock token containing "allzones" behaves like an account that already hosts every zone (testing email DNS)
  async findZone(name: string) { return zones.get(name) ?? (this.token.includes('allzones') ? { ...(await this.createZone(name, 'mock-account')), status: 'active' } : null); }
  async createZone(name: string, accountId: string) {
    const existing = zones.get(name);
    if (existing) return existing;
    const z: MockZone = { id: `mockzone-${Date.now()}`, name, status: 'pending', nameservers: ['ada.ns.cloudflare.com', 'bob.ns.cloudflare.com'], accountId, checks: 0, records: [{ id: 'r1', type: 'A', host: '@', value: '192.0.2.10', ttl: 300, proxied: true }] };
    zones.set(name, z);
    return z;
  }
  async zone(id: string) {
    const z = [...zones.values()].find((x) => x.id === id);
    if (!z) throw new CloudflareError('other', 'Zone not found');
    z.checks++;
    if (z.checks >= 2) z.status = 'active'; // "propagates" on the second check
    return z;
  }
  async recheck() {}
  async listRecords(zoneId: string) { return [...zones.values()].find((x) => x.id === zoneId)?.records ?? []; }
  async addRecord(zoneId: string, _d: string, r: DnsRecord & { proxied?: boolean }) { const z = [...zones.values()].find((x) => x.id === zoneId); z?.records.push({ ...r, id: `r${Date.now()}${Math.random().toString(36).slice(2, 6)}` }); }
  async deleteRecord(zoneId: string, recordId: string) { const z = [...zones.values()].find((x) => x.id === zoneId); if (z) z.records = z.records.filter((x) => x.id !== recordId); }
}

export function cloudflareFor(token: string): CloudflareApi {
  return token.startsWith('mock-') && process.env.ALLOW_MOCK_SUPPLIER === 'true' ? new MockCloudflare(token) : new CloudflareClient(token);
}
