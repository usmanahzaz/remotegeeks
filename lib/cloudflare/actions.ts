'use server';

import { revalidatePath } from 'next/cache';
import { hit, TOO_MANY } from '@/lib/rate-limit';
import { audit } from '@/cms/audit';
import { encrypt } from '@/lib/crypto';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getRegistrar } from '@/lib/suppliers';
import { cloudflareFor, CloudflareError } from './client';
import { apiForConnection, refreshZone, switchToCloudflare } from './service';

export type CfState = { ok?: string; error?: string };
const canManage = (role: string) => role === 'owner' || role === 'developer';
const message = (err: unknown) => (err instanceof CloudflareError ? err.message : err instanceof Error ? err.message : 'Something went wrong. Please try again.');

/** Save a Cloudflare API token: verified first, one connection per Cloudflare account it can reach. */
export async function addCloudflareToken(_: CfState, fd: FormData): Promise<CfState> {
  const ctx = await requirePanel();
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can connect Cloudflare.' };
  if (!hit('cloudflare', String(ctx.organisation.id))) return { error: TOO_MANY };
  const token = String(fd.get('token') ?? '').trim();
  const manualAccount = String(fd.get('accountId') ?? '').trim();
  if (token.length < 20 && !token.startsWith('mock-')) return { error: 'Paste the full API token from Cloudflare.' };
  const api = cloudflareFor(token);
  let accounts;
  try {
    await api.verify();
    accounts = manualAccount ? [{ id: manualAccount, name: 'Cloudflare account' }] : await api.accounts();
  } catch (err) { return { error: message(err) }; }
  if (!accounts.length) return { error: 'This token can’t see any Cloudflare account. Add your Account ID (Cloudflare dashboard → Overview, right-hand side) and try again.' };

  const payload = await getPayloadClient();
  const now = new Date().toISOString();
  for (const a of accounts) {
    const data = { organisation: ctx.organisation.id, accountId: a.id, accountName: a.name, tokenEncrypted: encrypt(token), tokenLast4: token.slice(-4), lastVerifiedAt: now };
    const { docs } = await payload.find({ collection: 'cloudflare-connections', where: { organisation: { equals: ctx.organisation.id }, accountId: { equals: a.id } }, limit: 1, depth: 0, overrideAccess: true });
    if (docs[0]) await payload.update({ collection: 'cloudflare-connections', id: docs[0].id, data, overrideAccess: true, depth: 0 });
    else await payload.create({ collection: 'cloudflare-connections', data, overrideAccess: true, depth: 0 });
  }
  await audit(payload, { action: 'cloudflare.connected', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'cloudflare-connections', meta: { accounts: accounts.map((a) => a.name) } });
  const path = String(fd.get('returnTo') ?? '/panel/settings');
  revalidatePath(path);
  return { ok: accounts.length === 1 ? `Connected to ${accounts[0].name}.` : `Connected to ${accounts.length} Cloudflare accounts.` };
}

/** Add the domain to Cloudflare, copy its current DNS records, and switch its nameservers to Cloudflare. */
export async function connectDomainToCloudflare(_: CfState, fd: FormData): Promise<CfState> {
  const ctx = await requirePanel();
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can change DNS.' };
  const name = String(fd.get('domain') ?? '').toLowerCase();
  const connectionId = Number(fd.get('connection'));
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: name }, organisation: { equals: ctx.organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const domain = docs[0];
  if (!domain || domain.status !== 'active' || !domain.supplierOrderId) return { error: 'This domain can’t be changed right now.' };
  const { docs: conns } = await payload.find({ collection: 'cloudflare-connections', where: { id: { equals: connectionId }, organisation: { equals: ctx.organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const conn = conns[0];
  if (!conn) return { error: 'Choose a Cloudflare account.' };
  const api = await apiForConnection(payload, conn.id);
  if (!api) return { error: 'Reconnect your Cloudflare account and try again.' };

  try {
    const zone = await api.createZone(name, conn.accountId);
    // Carry over records from RemoteGeeks DNS so the website and email keep working
    // Every record must arrive in Cloudflare before the nameservers switch, or the website or email would stop: if
    // any copy fails, nothing is switched and the customer is told which records to check
    if (domain.dnsMode === 'supplier') {
      const s = await getRegistrar(payload);
      if (!s) return { error: 'We can’t read this domain’s DNS records right now, so nothing was changed. Try again in a few minutes.' };
      let current: Awaited<ReturnType<typeof s.registrar.listDns>>;
      try { current = await s.registrar.listDns(name); } catch { return { error: 'We couldn’t read this domain’s current DNS records, so nothing was changed. Try again in a few minutes.' }; }
      const existing = await api.listRecords(zone.id, name).catch(() => []);
      const failed: string[] = [];
      for (const r of current) {
        if (!existing.some((x) => x.type === r.type && x.host === r.host && x.value.replace(/\.$/, '') === r.value.replace(/\.$/, ''))) {
          await api.addRecord(zone.id, name, { ...r, proxied: false }).catch(() => { failed.push(`${r.type} ${r.host === '@' ? name : `${r.host}.${name}`}`); });
        }
      }
      if (failed.length) return { error: `Cloudflare didn’t accept ${failed.length} record${failed.length === 1 ? '' : 's'} (${failed.slice(0, 5).join(', ')}${failed.length > 5 ? '…' : ''}), so your nameservers were not switched. Add them in Cloudflare, then try again.` };
    }
    if (zone.nameservers.length < 2) return { error: 'Cloudflare didn’t return nameservers for this domain yet. Try again in a minute.' };
    await switchToCloudflare(payload, domain, zone.nameservers);
    await payload.update({
      collection: 'domains', id: domain.id, overrideAccess: true, depth: 0, context: { skipAudit: true },
      data: { dnsMode: 'cloudflare', nameservers: zone.nameservers.map((host) => ({ host })), cloudflare: { connection: conn.id, zoneId: zone.id, status: zone.status, nameservers: zone.nameservers, connectedAt: new Date().toISOString(), checkedAt: new Date().toISOString() } },
    });
    await audit(payload, { action: 'cloudflare.domain_connected', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'domains', entityId: name, meta: { zone: zone.id, account: conn.accountName } });
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath(`/panel/domains/${name}`);
  return { ok: 'Done — Cloudflare is being set up. It usually goes live within a few minutes to a few hours; we’ll email you.' };
}

export async function checkCloudflareNow(_: CfState, fd: FormData): Promise<CfState> {
  const ctx = await requirePanel();
  const name = String(fd.get('domain') ?? '').toLowerCase();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: name }, organisation: { equals: ctx.organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) return { error: 'Domain not found.' };
  try {
    const zone = await refreshZone(payload, docs[0], { recheck: true });
    revalidatePath(`/panel/domains/${name}`);
    return zone?.status === 'active' ? { ok: 'Cloudflare is active for this domain.' } : { ok: 'Still waiting for Cloudflare to see the new nameservers. This can take a few hours.' };
  } catch (err) { return { error: message(err) }; }
}

export async function removeCloudflareConnection(_: CfState, fd: FormData): Promise<CfState> {
  const ctx = await requirePanel();
  if (ctx.role !== 'owner') return { error: 'Only owners can remove a Cloudflare connection.' };
  const id = Number(fd.get('connection'));
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'cloudflare-connections', where: { id: { equals: id }, organisation: { equals: ctx.organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) return { error: 'Not found.' };
  // Only domains still with us count: a domain that's gone (expired, transferred away) no longer needs the connection
  const { totalDocs } = await payload.count({ collection: 'domains', where: { 'cloudflare.connection': { equals: id }, dnsMode: { equals: 'cloudflare' }, status: { not_in: ['gone', 'expired'] } }, overrideAccess: true });
  if (totalDocs) return { error: `${totalDocs} domain${totalDocs > 1 ? 's use' : ' uses'} this account. Switch ${totalDocs > 1 ? 'their' : 'its'} nameservers first.` };
  await payload.delete({ collection: 'cloudflare-connections', id, overrideAccess: true });
  await audit(payload, { action: 'cloudflare.disconnected', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'cloudflare-connections', entityId: String(id) });
  revalidatePath('/panel/settings');
  return { ok: 'Cloudflare connection removed. You can also delete the token in Cloudflare.' };
}
