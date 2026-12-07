import crypto from 'crypto';
import type { Payload, PayloadRequest, Where } from 'payload';
import { getRegistrar, supplierLogger } from '../suppliers';
import { SupplierError, type EmailPlanCost, type Registrar, type TldCosts } from '../suppliers/types';
import { pricingSettings } from '../../cms/pricing';
import { notifyStaff } from './notify';
import { processDueItems } from './engine';
import { TIER_INFO, tierFromName } from '../email/titan-plans';
import { GW_TIER_INFO, GW_TIERS, gwTierFromName } from '../workspace/plans';

/**
 * Keeping our catalogue and domains in step with ResellerClub:
 *  - prices: every domain extension and Titan plan with its cost; customer prices follow from the profit
 *    rules in Pricing settings; new ones are added (on sale if "Sell new … automatically" is ticked)
 *  - domains: status, expiry, nameservers, lock and privacy for every domain we manage
 *  - balance: refreshed hourly, staff warned when it drops below the alert level
 */
const HOUR = 3_600_000;
const iso = () => new Date().toISOString();
const setStatus = (payload: Payload, data: Record<string, unknown>, req?: PayloadRequest) =>
  payload.updateGlobal({ slug: 'supplier-settings', data, overrideAccess: true, req, context: { skipActions: true, skipAudit: true } });

export async function testConnection(payload: Payload, req?: PayloadRequest): Promise<string> {
  const supplier = await getRegistrar(payload, supplierLogger(payload), req);
  const when = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  if (!supplier) return `${when} — not configured: choose Demo or Live and enter the reseller ID and API key.`;
  try {
    const balance = await supplier.registrar.getBalance();
    const msg = `${when} — connected (${supplier.mode})${balance != null ? `, balance $${balance.toFixed(2)}` : ''}.`;
    console.log(`[supplier] connection test: ${msg}`);
    return msg;
  } catch (err) {
    const msg = `${when} — failed: ${err instanceof Error ? err.message : String(err)}`;
    console.warn(`[supplier] connection test: ${msg}`);
    return msg;
  }
}

// ---------- Prices ----------

/** Work out which extension each ResellerClub product key belongs to. */
async function mapProductKeys(payload: Payload, r: Registrar, costs: TldCosts[]) {
  const map = new Map<string, string>(); // productKey → ".ext"
  const { docs } = await payload.find({ collection: 'tlds', limit: 5000, depth: 0, overrideAccess: true });
  for (const d of docs) if (d.supplierProductKey) map.set(d.supplierProductKey, d.extension);

  // Candidates: our own extensions without a key, plus a guess from the key itself ("dotxyz" → .xyz)
  const known = new Set(map.values());
  const guesses = new Set<string>(docs.filter((d) => !d.supplierProductKey).map((d) => d.extension.slice(1)));
  for (const c of costs) if (!map.has(c.productKey) && /^dot[a-z]{2,}$/.test(c.productKey)) guesses.add(c.productKey.slice(3));
  for (const g of [...guesses]) if (known.has(`.${g}`) && docs.find((d) => d.extension === `.${g}`)?.supplierProductKey) guesses.delete(g);

  // Ask the supplier: availability results carry the product key ("classkey") for each extension
  const probe = `rgcheck${crypto.randomBytes(4).toString('hex')}`;
  const list = [...guesses];
  for (let i = 0; i < list.length; i += 25) {
    const batch = list.slice(i, i + 25);
    const tryNames = async (tlds: string[]) => {
      try {
        for (const a of await r.checkAvailability(tlds.map((t) => `${probe}.${t}`))) if (a.productKey) map.set(a.productKey, `.${a.domain.split('.').slice(1).join('.')}`);
      } catch (err) {
        if (tlds.length > 1 && err instanceof SupplierError && err.kind === 'fatal') for (const t of tlds) await tryNames([t]); // one unknown extension spoils the batch
        else if (!(err instanceof SupplierError && err.kind === 'fatal')) throw err;
      }
    };
    await tryNames(batch);
  }
  return map;
}

export async function syncPrices(payload: Payload) {
  const supplier = await getRegistrar(payload, supplierLogger(payload));
  if (!supplier) return 'Skipped — supplier connection is off or not configured';
  const r = supplier.registrar;
  const settings = await pricingSettings(payload);
  const now = iso();

  // Domains
  const costs = await r.getCostPrices();
  const keys = await mapProductKeys(payload, r, costs);
  let updated = 0, added = 0, unmapped = 0;
  const seen = new Set<string>();
  for (const c of costs) {
    const extension = keys.get(c.productKey);
    if (!extension) { unmapped++; continue; }
    seen.add(extension);
    const data = { costRegister: c.register ?? null, costRenew: c.renew ?? null, costTransfer: c.transfer ?? null, costRestore: c.restore ?? null, costSource: 'resellerclub' as const, costSyncedAt: now, supplierAvailable: true, supplierProductKey: c.productKey };
    const { docs } = await payload.find({ collection: 'tlds', where: { extension: { equals: extension } }, limit: 1, depth: 0, overrideAccess: true });
    if (docs[0]) {
      // Extensions that were waiting for a price go on sale once priced, if new items are sold automatically
      const enable = settings.autoEnableNew && docs[0].priceRegister == null && !docs[0].enabled && docs[0].costSource !== 'resellerclub' && c.register != null && c.renew != null;
      // Costs staff locked by hand are kept (availability and product key still refresh)
      const keep = (docs[0] as { costLocked?: boolean }).costLocked;
      const fresh = keep ? { costSyncedAt: now, supplierAvailable: true, supplierProductKey: c.productKey } : data;
      await payload.update({ collection: 'tlds', id: docs[0].id, data: { ...fresh, ...(enable && !keep ? { enabled: true } : {}) }, overrideAccess: true, depth: 0, context: { priceSource: 'supplier', skipAudit: true } });
      updated++;
    } else {
      const enable = settings.autoEnableNew && c.register != null && c.renew != null;
      await payload.create({ collection: 'tlds', data: { extension, enabled: enable, priceMode: 'auto', ...data }, overrideAccess: true, depth: 0, context: { priceSource: 'supplier', skipAudit: true } });
      added++;
    }
  }
  // No longer offered by the supplier → stop selling
  let withdrawn = 0;
  if (seen.size) {
    const { docs } = await payload.find({ collection: 'tlds', where: { and: [{ costSource: { equals: 'resellerclub' } }, { supplierAvailable: { equals: true } }] }, limit: 5000, depth: 0, overrideAccess: true });
    for (const d of docs.filter((d) => !seen.has(d.extension))) {
      await payload.update({ collection: 'tlds', id: d.id, data: { supplierAvailable: false, enabled: false }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
      withdrawn++;
    }
  }

  // Email plans: Titan (Premium Email) and Google Workspace — each family only adds and withdraws its own plans
  const titan = await syncPlanFamily(payload, 'titan', await r.getEmailPlanCosts(), now, settings.autoEnableNew);
  const google = r.getWorkspacePlanCosts
    ? await syncPlanFamily(payload, 'google', await r.getWorkspacePlanCosts().catch((err) => { console.warn(`[supplier] google workspace prices: ${err instanceof Error ? err.message : String(err)}`); return []; }), now, settings.autoEnableNew)
    : null;
  return `Domains: ${updated} updated, ${added} added, ${withdrawn} withdrawn${unmapped ? `, ${unmapped} not matched` : ''}. Email plans: ${titan.updated} updated, ${titan.added} added, ${titan.withdrawn} withdrawn.${google ? ` Google Workspace plans: ${google.updated} updated, ${google.added} added, ${google.withdrawn} withdrawn.` : ''}`;
}

async function syncPlanFamily(payload: Payload, family: 'titan' | 'google', offered: EmailPlanCost[], now: string, autoEnable: boolean) {
  let updated = 0, added = 0, withdrawn = 0;
  const seen = new Set(offered.map((p) => `${p.productKey}:${p.planId}`));
  for (const p of offered) {
    const data = { costMonthly: p.monthly ?? null, costYearly: p.yearly ?? null, costSyncedAt: now, providerPlanId: `${p.productKey}:${p.planId}` };
    const { docs } = await payload.find({ collection: 'email-plans', where: { providerPlanId: { equals: data.providerPlanId } }, limit: 1, depth: 0, overrideAccess: true });
    try {
      if (docs[0]) {
        // Costs staff locked by hand are kept; only the sync timestamp is refreshed
        const keep = (docs[0] as { costLocked?: boolean }).costLocked;
        await payload.update({ collection: 'email-plans', id: docs[0].id, data: keep ? { costSyncedAt: now, providerPlanId: data.providerPlanId } : data, overrideAccess: true, depth: 0, context: { priceSource: 'supplier', skipAudit: true } });
        updated++;
      } else if (family === 'titan') {
        const slug = `email-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${p.planId}`.slice(0, 60);
        const tier = tierFromName(p.name);
        await payload.create({
          collection: 'email-plans',
          data: { family, name: tier ? TIER_INFO[tier].name : p.name, slug, tier, storageGb: tier ? TIER_INFO[tier].storageGb : undefined, sortOrder: tier ? (['professional', 'business', 'enterprise'].indexOf(tier) + 1) * 10 : 100, enabled: autoEnable && p.monthly != null, priceMode: 'auto', ...data },
          overrideAccess: true, depth: 0, draft: false, context: { priceSource: 'supplier', skipAudit: true },
        });
        added++;
      } else {
        const tier = gwTierFromName(p.name);
        const slug = `workspace-${(tier ? GW_TIER_INFO[tier].name : p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${p.planId}`.slice(0, 60);
        await payload.create({
          collection: 'email-plans',
          data: { family, name: p.name, slug, tier, storageGb: tier ? GW_TIER_INFO[tier].storageGb : undefined, sortOrder: tier ? (GW_TIERS.indexOf(tier) + 1) * 10 : 100, featured: tier === 'gw_standard', enabled: autoEnable && p.monthly != null, priceMode: 'auto', ...data },
          overrideAccess: true, depth: 0, draft: false, context: { priceSource: 'supplier', skipAudit: true },
        });
        added++;
      }
    } catch (err) {
      console.warn(`[supplier] ${family} plan ${p.name} (${p.planId}) not saved: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  // Plans the supplier no longer offers stop being sold (only within this family, and only when the supplier answered)
  if (offered.length) {
    const familyWhere: Where = family === 'titan' ? { or: [{ family: { equals: 'titan' } }, { family: { exists: false } }] } : { family: { equals: 'google' } };
    const { docs } = await payload.find({ collection: 'email-plans', where: { and: [{ enabled: { equals: true } }, familyWhere] }, limit: 100, depth: 0, overrideAccess: true });
    for (const d of docs.filter((d) => !d.providerPlanId || !seen.has(d.providerPlanId))) {
      await payload.update({ collection: 'email-plans', id: d.id, data: { enabled: false }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
      withdrawn++;
    }
  }
  return { updated, added, withdrawn };
}

// ---------- Domains ----------

export async function syncDomains(payload: Payload) {
  const supplier = await getRegistrar(payload, supplierLogger(payload));
  if (!supplier) return 0;
  const { docs } = await payload.find({ collection: 'domains', where: { status: { not_equals: 'gone' } }, limit: 5000, depth: 0, overrideAccess: true });
  let n = 0;
  for (const d of docs) {
    try {
      const info = await supplier.registrar.findDomain(d.name);
      const now = iso();
      if (!info) {
        await payload.update({ collection: 'domains', id: d.id, data: { status: 'gone', lastSyncedAt: now }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
        // A domain leaving our account is rare and important: staff check it (a transfer away, or a supplier mistake)
        await notifyStaff(payload, `Domain no longer in our account: ${d.name}`, `${d.name} was ${d.status} but ResellerClub says it is no longer in our account, so it is now marked gone. If that's wrong, set it back in Domains.`, { domain: d.id }).catch(() => undefined);
        continue;
      }
      const status = info.status === 'active' ? 'active' : info.status === 'pending_transfer' ? 'pending_transfer' : info.status === 'expired' ? 'expired' : info.status === 'suspended' ? 'suspended' : info.status === 'deleted' ? 'gone' : d.status;
      await payload.update({ collection: 'domains', id: d.id, data: { status, expiresAt: info.expiresAt ?? d.expiresAt, nameservers: info.nameservers.map((host) => ({ host })), locked: info.locked, privacy: info.privacy, supplierStatus: info.supplierStatus, lastSyncedAt: now }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
      if (d.service && info.expiresAt) await payload.update({ collection: 'services', id: d.service as number, data: { currentPeriodEnd: info.expiresAt }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
      n++;
    } catch (err) {
      payload.logger.warn({ err, domain: d.name }, 'domain sync failed');
    }
  }
  return n;
}

export async function refreshBalance(payload: Payload) {
  const supplier = await getRegistrar(payload, supplierLogger(payload));
  if (!supplier) return null;
  const balance = await supplier.registrar.getBalance().catch((err) => {
    console.warn(`[supplier] balance check failed: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  });
  if (balance != null) console.log(`[supplier] balance $${balance.toFixed(2)} (${supplier.mode})`);
  const s = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
  await setStatus(payload, { balance, balanceCheckedAt: iso() });
  if (balance != null && s.lowBalanceAlert != null && balance < s.lowBalanceAlert && (s.balance == null || s.balance >= s.lowBalanceAlert)) {
    await notifyStaff(payload, 'ResellerClub balance is low', `The ResellerClub balance is $${balance.toFixed(2)}, below your alert level of $${s.lowBalanceAlert}. Add funds so orders don't wait.`);
  }
  return balance;
}

// ---------- The worker's minute-by-minute job ----------

async function learnDefaultNameservers(payload: Payload) {
  const sup = await getRegistrar(payload, supplierLogger(payload));
  if (!sup?.registrar.getDefaultNameservers || sup.mode === 'mock') return;
  const { docs } = await payload.find({ collection: 'organisations', where: { 'supplier.customerId': { exists: true } }, limit: 1, depth: 0, overrideAccess: true });
  const customerId = docs[0]?.supplier?.customerId;
  if (!customerId) return; // needs any ResellerClub customer; the first order creates one
  const ns = await sup.registrar.getDefaultNameservers(customerId);
  if (ns.length < 2) return;
  await payload.updateGlobal({ slug: 'supplier-settings', overrideAccess: true, context: { skipActions: true }, data: { defaultNameservers: ns.map((host) => ({ host })) } });
  console.log(`[supplier] RemoteGeeks DNS nameservers: ${ns.join(', ')}`);
}

let running = false;
export async function tick(payload: Payload) {
  if (running) return; // one tick at a time in this server
  running = true;
  (globalThis as { __rgLastTick?: number }).__rgLastTick = Date.now(); // read by /api/health
  try {
    await processDueItems(payload);
    const s = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
    if (s.mode === 'off' || !s.mode) return;
    const age = (d?: string | null) => (d ? Date.now() - new Date(d).getTime() : Infinity);

    if (s.syncRequestedAt || age(s.lastSyncAt) > 24 * HOUR) {
      const started = iso();
      let summary: string;
      try { summary = await syncPrices(payload); } catch (err) { summary = `Failed: ${err instanceof Error ? err.message : String(err)}`; }
      console.log(`[supplier] price sync: ${summary}`);
      await setStatus(payload, { lastSync: `${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC — ${summary}`, lastSyncAt: started, syncRequestedAt: null });
    }
    if (age(s.lastDomainSyncAt) > 24 * HOUR) {
      await syncDomains(payload);
      await setStatus(payload, { lastDomainSyncAt: iso() });
    }
    if (age(s.balanceCheckedAt) > HOUR) await refreshBalance(payload);
    // RemoteGeeks DNS nameservers: learn them from ResellerClub when they've never been set
    const gn = globalThis as { __rgDefaultNsAt?: number };
    if (!(s.defaultNameservers ?? []).length && Date.now() - (gn.__rgDefaultNsAt ?? 0) > HOUR) {
      gn.__rgDefaultNsAt = Date.now();
      await learnDefaultNameservers(payload).catch((err) => console.warn(`[supplier] default nameservers: ${err instanceof Error ? err.message : String(err)}`));
    }
    const g = globalThis as { __rgCfCheckedAt?: number };
    if (Date.now() - (g.__rgCfCheckedAt ?? 0) > 5 * 60_000) {
      g.__rgCfCheckedAt = Date.now();
      const { checkPendingZones } = await import('../cloudflare/service');
      await checkPendingZones(payload);
    }
    const gm = globalThis as { __rgEmailDnsAt?: number };
    if (Date.now() - (gm.__rgEmailDnsAt ?? 0) > 5 * 60_000) {
      gm.__rgEmailDnsAt = Date.now();
      const { followUpEmailDns } = await import('../email/worker');
      await followUpEmailDns(payload);
    }
    if (age(s.lastBillingRunAt) > HOUR) {
      const { runBilling } = await import('../billing/renewals');
      await runBilling(payload);
      await setStatus(payload, { lastBillingRunAt: iso() });
    }
  } catch (err) {
    payload.logger.error({ err }, 'supplier worker tick failed');
  } finally {
    running = false;
  }
}
