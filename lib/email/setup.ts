import type { Payload } from 'payload';
import { audit } from '@/cms/audit';
import type { Domain, Service } from '@/cms/payload-types';
import { apiForConnection, dnsBackend, type DnsBackend } from '../cloudflare/service';
import { getEmailProvider, getRegistrar, getWorkspaceProvider, supplierLogger } from '../suppliers';
import type { RequiredRecord } from '../suppliers/email-types';
import type { DnsRecord } from '../suppliers/types';
import { checkEmailDns, type DnsCheckResult } from './dns';
import { planDnsChanges } from './dns-plan';
export { planDnsChanges, type DnsPlan } from './dns-plan';
import { identifyProvider, lookupNameservers, nameserverIps, type KnownProvider } from './dns-provider';

/**
 * Premium Email setup: detect where the domain's DNS lives, configure it where we're authorised,
 * and verify it from real DNS answers. Used by the email dashboard and the background worker.
 */
export type DnsHosting = 'remotegeeks' | 'cloudflare' | 'external' | 'unknown';
export type Detection = {
  nameservers: string[];
  hosting: DnsHosting;
  provider: { key: string; name: string } | null;
  registeredHere: boolean;
  /** Cloudflare only: is one of the customer's connected Cloudflare accounts serving this zone? */
  cloudflare?: { connected: boolean; connectionId?: number; zoneId?: string; accountName?: string };
  /** We can add the records ourselves. */
  canConfigure: boolean;
};
export type Stage = 'provisioned' | 'dns_needed' | 'dns_saved' | 'ready';
export type SetupSnapshot = { detection: Detection; result: DnsCheckResult | null; required: RequiredRecord[]; requiredAt?: string; stage: Stage; error?: string };

const CACHE_MS = 5 * 60_000;
const withinTime = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('DNS check timed out — try again')), ms))]);

async function domainDoc(payload: Payload, service: Service): Promise<Domain | null> {
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: service.domain ?? '' }, organisation: { equals: service.organisation as number }, status: { equals: 'active' } }, limit: 1, depth: 0, overrideAccess: true });
  return docs[0] ?? null;
}

export async function detectDnsHost(payload: Payload, service: Service): Promise<Detection> {
  const domain = String(service.domain).toLowerCase();
  const settings = (await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true })) as { mode?: string; defaultNameservers?: { host: string }[] };
  const own = (settings.defaultNameservers ?? []).map((n) => n.host.toLowerCase());
  const doc = await domainDoc(payload, service);
  const nameservers = await lookupNameservers(domain);
  let provider: KnownProvider | null = identifyProvider(nameservers, own);

  // Local/staging mock supplier: its domains don't exist on the internet, so trust our own record
  if (settings.mode === 'mock' && doc && !nameservers.length) {
    if (doc.dnsMode === 'supplier') provider = identifyProvider(['dns1.resellerclub.com']);
    if (doc.dnsMode === 'cloudflare') provider = identifyProvider(['ada.ns.cloudflare.com']);
  }

  const registeredHere = !!doc;
  // Registered here on RemoteGeeks DNS, and the live nameservers are the ones ResellerClub has on record
  const recorded = (doc?.nameservers ?? []).map((n) => n.host.toLowerCase().replace(/\.$/, ''));
  const sameSet = (a: string[], b: string[]) => a.length > 0 && a.length === b.length && a.every((x) => b.includes(x));
  const onOurDns = !!doc && doc.dnsMode === 'supplier' && nameservers.length > 0 && (sameSet(nameservers, recorded) || (own.length > 0 && nameservers.every((n) => own.includes(n))));
  if (provider?.key === 'resellerclub' || (onOurDns && (!provider || provider.key === 'resellerclub'))) {
    return { nameservers, hosting: 'remotegeeks', provider: { key: 'resellerclub', name: 'RemoteGeeks DNS' }, registeredHere, canConfigure: registeredHere };
  }
  if (provider?.key === 'cloudflare') {
    const cf = await findCloudflareZone(payload, service.organisation as number, domain, doc);
    return { nameservers, hosting: 'cloudflare', provider: { key: provider.key, name: provider.name }, registeredHere, cloudflare: cf, canConfigure: cf.connected };
  }
  if (provider) return { nameservers, hosting: 'external', provider: { key: provider.key, name: provider.name }, registeredHere, canConfigure: false };
  return { nameservers, hosting: nameservers.length ? 'external' : 'unknown', provider: null, registeredHere, canConfigure: false };
}

/** Look for the zone in the customer's own connected Cloudflare accounts (token stays on the server). */
async function findCloudflareZone(payload: Payload, organisation: number, domain: string, doc: Domain | null): Promise<NonNullable<Detection['cloudflare']>> {
  const { docs: conns } = await payload.find({ collection: 'cloudflare-connections', where: { organisation: { equals: organisation } }, limit: 10, depth: 0, overrideAccess: true });
  const preferred = doc?.cloudflare?.connection ? (typeof doc.cloudflare.connection === 'object' ? doc.cloudflare.connection.id : doc.cloudflare.connection) : null;
  const ordered = [...conns].sort((a, b) => (a.id === preferred ? -1 : b.id === preferred ? 1 : 0));
  for (const c of ordered) {
    const api = await apiForConnection(payload, c.id);
    if (!api) continue;
    try {
      const zone = c.id === preferred && doc?.cloudflare?.zoneId ? { id: doc.cloudflare.zoneId } : await api.findZone(domain);
      if (zone) return { connected: true, connectionId: c.id, zoneId: zone.id, accountName: c.accountName ?? undefined };
    } catch { /* token without access to this zone: try the next connection */ }
  }
  return { connected: false };
}

/** A writable DNS zone for this domain, only where the customer has authorised us. */
async function backendFor(payload: Payload, service: Service, d: Detection): Promise<DnsBackend | null> {
  const domain = String(service.domain).toLowerCase();
  if (d.hosting === 'remotegeeks') {
    const doc = await domainDoc(payload, service);
    if (!doc) return null; // never touch a zone that isn't one of this customer's domains
    const s = await getRegistrar(payload, supplierLogger(payload));
    return s ? { where: 'supplier', list: () => s.registrar.listDns(domain), add: (r) => s.registrar.addDns(domain, r), remove: (r) => s.registrar.deleteDns(domain, r) } : null;
  }
  if (d.hosting === 'cloudflare' && d.cloudflare?.connected && d.cloudflare.connectionId && d.cloudflare.zoneId) {
    const doc = await domainDoc(payload, service);
    if (doc?.dnsMode === 'cloudflare' && doc.cloudflare?.zoneId === d.cloudflare.zoneId) return dnsBackend(payload, doc);
    const api = await apiForConnection(payload, d.cloudflare.connectionId);
    const zoneId = d.cloudflare.zoneId;
    if (!api) return null;
    return {
      where: 'cloudflare',
      list: () => api.listRecords(zoneId, domain),
      add: (r) => api.addRecord(zoneId, domain, { ...r, proxied: false }), // email records are always DNS-only
      remove: async (r) => {
        const match = (await api.listRecords(zoneId, domain)).find((x) => x.type === r.type && x.host === r.host && x.value.replace(/\.$/, '') === r.value.replace(/\.$/, ''));
        if (match) await api.deleteRecord(zoneId, match.id);
      },
    };
  }
  return null;
}

const stageOf = (result: DnsCheckResult | null): Stage => {
  if (!result) return 'dns_needed';
  if (result.ready) return 'ready';
  const req = result.checks.filter((c) => c.required);
  return req.every((c) => c.state === 'ok' || c.state === 'pending' || (c.purpose === 'MX' && c.state === 'conflict')) ? 'dns_saved' : 'dns_needed';
};

/** Detect + verify, saving the result on the service. Uses the stored result for 5 minutes unless forced. */
export async function emailSetup(payload: Payload, service: Service, opts: { force?: boolean } = {}): Promise<SetupSnapshot> {
  const stored = service.emailSetup?.lastCheck as SetupSnapshot | undefined;
  const fresh = service.emailSetup?.checkedAt && Date.now() - new Date(service.emailSetup.checkedAt).getTime() < CACHE_MS;
  // a Cloudflare account connected since the last check makes the cached answer stale
  const cfStale = stored?.detection?.hosting === 'cloudflare' && !stored.detection.cloudflare?.connected
    && (await payload.count({ collection: 'cloudflare-connections', where: { organisation: { equals: service.organisation as number } }, overrideAccess: true })).totalDocs > 0;
  if (!opts.force && stored?.detection && fresh && !cfStale) return stored;

  const started = Date.now();
  const provider = service.product === 'workspace' ? await getWorkspaceProvider(payload, supplierLogger(payload)) : await getEmailProvider(payload, supplierLogger(payload));
  const domain = String(service.domain).toLowerCase();
  const detection = await withinTime(detectDnsHost(payload, service), 12_000).catch((): Detection => ({ nameservers: [], hosting: 'unknown', provider: null, registeredHere: false, canConfigure: false }));
  if (!provider || !service.supplierOrderId) {
    return { detection, result: null, required: [], stage: 'provisioned', error: 'Your mailbox is still being set up. Check back in a few minutes.' };
  }
  let required: RequiredRecord[] = [];
  let requiredAt: string | undefined;
  let result: DnsCheckResult | null = null;
  let error: string | undefined;
  try {
    // Titan's record list rarely changes and is the slowest call: reuse it for 6 hours
    const reuse = stored?.required?.length && stored.requiredAt && Date.now() - new Date(stored.requiredAt).getTime() < 6 * 3600_000;
    required = reuse ? stored!.required : await provider.requiredRecords(service.supplierOrderId, domain);
    requiredAt = reuse ? stored!.requiredAt : new Date().toISOString();
    const ips = await nameserverIps(detection.nameservers);
    const settings = (await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true })) as { mode?: string };
    if (settings.mode === 'mock' && detection.canConfigure && !detection.nameservers.length) {
      // Mock supplier: read the simulated zone instead of the internet
      const backend = await backendFor(payload, service, detection);
      const recs = backend ? await backend.list() : [];
      result = await checkEmailDns(domain, required, [], simulated(recs, domain));
    } else {
      result = await withinTime(checkEmailDns(domain, required, ips), 12_000);
    }
  } catch (err) {
    error = err instanceof Error && /unexpected|unavailable|reach/i.test(err.message) ? 'We couldn’t reach our email partner to read your DNS settings. Try again shortly.' : 'We couldn’t check your DNS right now. Try again in a minute.';
  }
  let stage = stageOf(result);
  // A working setup is only marked "not ready" when DNS really answered: a resolver outage looks like missing records
  if (service.emailSetup?.stage === 'ready' && stage !== 'ready') {
    const { dnsAnswering } = await import('./resolve');
    if (!(await dnsAnswering())) { stage = 'ready'; error ??= 'We couldn’t check DNS just now. Your email is still set up; we’ll check again soon.'; }
  }
  const snapshot: SetupSnapshot = { detection, result, required, requiredAt, stage, ...(error ? { error } : {}) };
  console.log(`[email-dns] ${domain}: ${detection.hosting}${detection.provider ? ` (${detection.provider.name})` : ''} → ${snapshot.stage} in ${Date.now() - started}ms${error ? ` — ${error}` : ''}`);
  const wasReady = service.emailSetup?.stage === 'ready';
  await payload.update({
    collection: 'services', id: service.id, overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: { emailSetup: { ...service.emailSetup, stage: snapshot.stage, dnsHosting: detection.hosting, dnsProvider: detection.provider?.name ?? null, nameservers: detection.nameservers, lastCheck: snapshot as unknown as Record<string, unknown>, checkedAt: new Date().toISOString(), ...(snapshot.stage === 'ready' && !wasReady ? { readyAt: new Date().toISOString() } : {}) } },
  });
  if (snapshot.stage !== service.emailSetup?.stage) {
    await audit(payload, { action: 'email.dns_status', actorType: 'system', entity: 'services', entityId: String(service.id), meta: { domain, from: service.emailSetup?.stage ?? null, to: snapshot.stage, hosting: detection.hosting, provider: detection.provider?.name } });
  }
  // "Your email is ready" goes out once per service, not every time a check flips back to ready
  if (snapshot.stage === 'ready' && !wasReady && !service.emailSetup?.readyAt) {
    const { notifyCustomer } = await import('../billing/notify');
    const { layout } = await import('../../cms/emails');
    await notifyCustomer(payload, service.organisation as number, `Email for ${domain} is ready`, layout(`Your email is ready`, `<p>Good news — the DNS for <strong>${domain}</strong> is set up and your Premium Email is ready to use.</p><p>Open webmail or add the account to your phone and computer from your dashboard.</p>`, { label: 'Open your email dashboard', href: `${process.env.NEXT_PUBLIC_SERVER_URL ?? 'https://remotegeeks.com'}/panel/email/${domain}` })).catch(() => {});
  }
  return snapshot;
}

function simulated(recs: DnsRecord[], domain: string) {
  const name = (h: string) => (h === '@' ? domain : `${h}.${domain}`);
  const txt: Record<string, string[]> = {};
  for (const r of recs.filter((x) => x.type === 'TXT')) (txt[name(r.host)] ??= []).push(r.value);
  return { mx: recs.filter((r) => r.type === 'MX' && r.host === '@').map((r) => r.value.toLowerCase().replace(/\.$/, '')), txt };
}

// ---------------- Planning and applying changes ----------------

export type ApplyResult = { ok: true; added: number; updated: number; removed: number; kept: string[] } | { ok: false; error: string; needsMxConfirm?: string[] };

/** Make the changes (only where authorised), confirm the zone now holds them, then re-verify live DNS. */
export async function applyDnsSetup(payload: Payload, service: Service, opts: { replaceMx: boolean; actor?: { id: string; email: string } }): Promise<ApplyResult> {
  const snap = await emailSetup(payload, service, { force: true });
  const d = snap.detection;
  if (!d.canConfigure) return { ok: false, error: d.hosting === 'cloudflare' ? 'Connect the Cloudflare account that hosts this domain first.' : 'We can’t change DNS where this domain is hosted. Follow the steps below instead.' };
  if (!snap.required.length) return { ok: false, error: snap.error ?? 'We couldn’t read the records your email needs. Try again in a minute.' };
  const backend = await backendFor(payload, service, d);
  if (!backend) return { ok: false, error: d.hosting === 'cloudflare' ? 'Your Cloudflare connection no longer has access to this domain. Reconnect it and try again.' : 'DNS is temporarily unavailable. Try again shortly.' };

  let current: DnsRecord[];
  try { current = await backend.list(); } catch { return { ok: false, error: 'We couldn’t read your current DNS records. Nothing was changed.' }; }
  const plan = planDnsChanges(snap.required, current);
  if (plan.oldMx.length && !opts.replaceMx) return { ok: false, error: 'Your domain currently sends email to another provider.', needsMxConfirm: plan.oldMx.map((r) => r.value) };

  const domain = String(service.domain);
  const log = (action: string, meta: Record<string, unknown>) => audit(payload, { action, actorType: opts.actor ? 'customer' : 'system', actorId: opts.actor?.id, actorEmail: opts.actor?.email, entity: 'services', entityId: String(service.id), meta: { domain, where: backend.where, ...meta } });
  let added = 0, updated = 0, removed = 0;
  try {
    for (const r of plan.add) { await backend.add(r); added++; await log('email.dns_record_added', { type: r.type, host: r.host, value: r.value, purpose: r.purpose }); }
    for (const r of plan.replace) {
      // never leave two SPF records: swap the old one for the merged one, restoring it if the add fails
      await backend.remove(r.from);
      try { await backend.add(r.to); } catch (err) { await backend.add(r.from).catch(() => {}); throw err; }
      updated++; await log('email.dns_record_updated', { type: r.to.type, host: r.to.host, from: r.from.value, to: r.to.value, purpose: r.purpose }); }
    if (opts.replaceMx) for (const r of plan.oldMx) { await backend.remove(r); removed++; await log('email.dns_record_removed', { type: 'MX', host: r.host, value: r.value }); }
  } catch {
    await emailSetup(payload, service, { force: true }).catch(() => null);
    return { ok: false, error: `We saved ${added + updated} change${added + updated === 1 ? '' : 's'} before ${backend.where === 'cloudflare' ? 'Cloudflare' : 'the DNS service'} stopped us. Try again, or follow the steps below.` };
  }
  // confirm the zone now holds what we wrote
  const after = await backend.list().catch(() => current);
  const missing = planDnsChanges(snap.required, after).add.length;
  if (missing) return { ok: false, error: 'Some records didn’t save. Try again, or follow the steps below.' };
  await payload.update({ collection: 'services', id: service.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { emailSetup: { ...service.emailSetup, autoConfiguredAt: new Date().toISOString() } } });
  const fresh = await payload.findByID({ collection: 'services', id: service.id, depth: 0, overrideAccess: true });
  await emailSetup(payload, fresh, { force: true });
  return { ok: true, added, updated, removed, kept: plan.kept };
}

/** Background: new email services get configured automatically when it's safe (no other mail provider in use). */
export async function autoSetupNewEmail(payload: Payload, service: Service) {
  if (service.emailSetup?.autoConfiguredAt) return;
  const snap = await emailSetup(payload, service, { force: true });
  if (snap.stage === 'ready' || !snap.detection.canConfigure || (snap.result?.otherMx.length ?? 0) > 0) return;
  const fresh = await payload.findByID({ collection: 'services', id: service.id, depth: 0, overrideAccess: true });
  const r = await applyDnsSetup(payload, fresh, { replaceMx: false }).catch(() => null);
  console.log(`[email-dns] ${service.domain}: automatic DNS setup ${r?.ok ? `done (${r.added} added, ${r.updated} updated)` : `not done${r && !r.ok ? ` — ${r.error}` : ''}`}`);
}

/** Google Workspace: add the ownership TXT record Google shows in its Admin console (only where we manage DNS). */
export async function addVerificationTxt(payload: Payload, service: Service, value: string, actor: { id: string; email: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const v = value.trim().replace(/^"|"$/g, '');
  if (!/^google-site-verification=[A-Za-z0-9_-]{20,100}$/.test(v)) return { ok: false, error: 'Paste the full value Google shows, starting with google-site-verification=' };
  const d = await detectDnsHost(payload, service);
  if (!d.canConfigure) return { ok: false, error: 'We can’t change DNS where this domain is hosted. Add the TXT record at your DNS provider instead.' };
  const backend = await backendFor(payload, service, d);
  if (!backend) return { ok: false, error: 'DNS is temporarily unavailable. Try again shortly.' };
  const current = await backend.list().catch(() => []);
  if (!current.some((r) => r.type === 'TXT' && r.host === '@' && normTxtValue(r.value) === v.toLowerCase())) {
    await backend.add({ type: 'TXT', host: '@', value: v, ttl: 3600 });
    await audit(payload, { action: 'email.dns_record_added', actorType: 'customer', actorId: actor.id, actorEmail: actor.email, entity: 'services', entityId: String(service.id), meta: { domain: service.domain, type: 'TXT', host: '@', value: v, purpose: 'VERIFY' } });
  }
  return { ok: true };
}
const normTxtValue = (s: string) => s.replace(/^"|"$/g, '').trim().toLowerCase();
