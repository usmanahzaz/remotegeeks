import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { getRegistrar, supplierLogger } from '@/lib/suppliers';

/**
 * Private operations endpoint for the developer (no customer data, no secrets in responses).
 * Every request needs header `x-ops-key: <OPS_KEY>`. Remove OPS_KEY on Railway to switch it off.
 *   GET  /api/ops                      → supplier status, catalogue counts, recent supplier errors
 *   GET  /api/ops?raw=plan-details     → ResellerClub plan details (read-only, for parsing checks)
 *   GET  /api/ops?raw=cost-titan       → ResellerClub cost prices, Titan entries only
 *   GET  /api/ops?raw=available&name=x&tlds=com,net → availability check
 *   POST /api/ops {"action":"sync"}    → queue a price sync (the worker runs it within a minute)
 *   POST /api/ops {"action":"email-prices","prices":{"professional":1.99,...},"yearlyMonths":12}
 *   POST /api/ops {"action":"enable-tlds","extensions":[".com",".net"]}
 */
export const dynamic = 'force-dynamic';

function authorised(req: Request) {
  const key = process.env.OPS_KEY;
  const given = req.headers.get('x-ops-key') ?? '';
  return !!key && key.length >= 24 && given.length === key.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key));
}
const no = () => NextResponse.json({ error: 'not found' }, { status: 404 });

export async function GET(req: Request) {
  if (!authorised(req)) return no();
  const payload = await getPayload({ config });
  const url = new URL(req.url);
  const raw = url.searchParams.get('raw');

  if (raw === 'dns-probe') {
    // Can this server use plain DNS (port 53), and how long do lookups take? (no secrets involved)
    const { Resolver } = await import('dns/promises');
    const domain = (url.searchParams.get('domain') ?? 'remotegeeks.com').toLowerCase().replace(/[^a-z0-9.-]/g, '');
    const time = async (fn: () => Promise<unknown>) => { const t = Date.now(); try { const v = await fn(); return { ms: Date.now() - t, ok: true, v }; } catch (e) { return { ms: Date.now() - t, ok: false, err: (e as { code?: string; message?: string }).code ?? (e as Error).message }; } };
    const r = new Resolver({ timeout: 3000, tries: 1 }); r.setServers(['1.1.1.1', '8.8.8.8']);
    const udp = await time(() => r.resolveNs(domain));
    const doh = await time(async () => (await (await fetch(`https://cloudflare-dns.com/dns-query?name=${domain}&type=NS`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) })).json() as { Answer?: { data: string }[] }).Answer?.map((a) => a.data));
    const { lookupNameservers } = await import('@/lib/email/dns-provider');
    const resilient = await time(() => lookupNameservers(domain));
    return NextResponse.json({ domain, udp, doh, resilient });
  }

  if (raw) {
    const s = await getRegistrar(payload, supplierLogger(payload));
    if (!s) return NextResponse.json({ error: 'supplier off or not configured' });
    const rc = (s.registrar as unknown as { rc?: { call: (m: string, p: string, params: Record<string, unknown>, a: string) => Promise<unknown> }; resellerId?: string });
    if (!rc.rc) return NextResponse.json({ error: 'not ResellerClub' });
    try {
      if (raw === 'plan-details') {
        const r = (await rc.rc.call('GET', 'products/plan-details.json', {}, 'ops.plan-details')) as Record<string, unknown>;
        const keys = Object.keys(r ?? {});
        return NextResponse.json({ productKeys: keys.slice(0, 400), titan: Object.fromEntries(keys.filter((k) => k.includes('titan')).map((k) => [k, r[k]])) });
      }
      if (raw === 'cost-titan' || raw === 'cost-sample') {
        const r = (await rc.rc.call('GET', 'products/reseller-cost-price.json', { 'reseller-id': rc.resellerId }, 'ops.cost')) as Record<string, unknown>;
        const keys = Object.keys(r ?? {});
        if (raw === 'cost-titan') return NextResponse.json({ count: keys.length, titan: Object.fromEntries(keys.filter((k) => k.includes('titan')).map((k) => [k, r[k]])) });
        const pick = ['domcno', 'dotnet', 'domorg', 'dotxyz', 'dotco', 'dotio', 'dotin'].filter((k) => k in r);
        return NextResponse.json({ count: keys.length, keys: keys.slice(0, 600), sample: Object.fromEntries((pick.length ? pick : keys.slice(0, 3)).map((k) => [k, r[k]])) });
      }
      if (raw === 'titan-find') {
        const { getEmailProvider } = await import('@/lib/suppliers');
        const email = await getEmailProvider(payload);
        const domain = (url.searchParams.get('domain') ?? '').toLowerCase().replace(/[^a-z0-9.-]/g, '');
        return NextResponse.json({ domain, order: email ? await email.findOrder(domain) : 'no provider' });
      }
      if (raw === 'titan-probe') {
        // Read-only GET against the Titan REST API; returns ResellerClub's raw status and body (credentials never echoed)
        const cfg = (rc.rc as unknown as { cfg: { resellerId: string; apiKey: string; test: boolean } }).cfg;
        const sub = (url.searchParams.get('sub') ?? '').replace(/[^a-z0-9/_-]/gi, '');
        const qs = new URLSearchParams({ 'auth-userid': cfg.resellerId, 'api-key': cfg.apiKey });
        for (const [k, v] of url.searchParams) if (k.startsWith('p.')) qs.append(k.slice(2), v);
        const host = cfg.test ? 'https://test.httpapi.com' : 'https://httpapi.com';
        const out: unknown[] = [];
        for (const headers of [{ Accept: 'application/json' }, { 'Content-Type': 'application/x-www-form-urlencoded', type: 'text', enabled: 'true' }] as Record<string, string>[]) {
          const r = await fetch(`${host}/restapi/product/titanmailglobal${sub ? `/${sub}` : ''}?${qs}`, { headers, signal: AbortSignal.timeout(20_000) });
          out.push({ headers: Object.keys(headers), status: r.status, body: (await r.text()).slice(0, 1500).replaceAll(cfg.apiKey, '[key]') });
        }
        return NextResponse.json(out);
      }
      if (raw === 'available') {
        const name = (url.searchParams.get('name') ?? 'rgcheck12345').replace(/[^a-z0-9-]/gi, '');
        const tlds = (url.searchParams.get('tlds') ?? 'com').split(',').map((t) => t.replace(/[^a-z0-9.]/gi, '')).filter(Boolean).slice(0, 25);
        return NextResponse.json(await rc.rc.call('GET', 'domains/available.json', { 'domain-name': name, tlds }, 'ops.available'));
      }
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : String(err) });
    }
    return NextResponse.json({ error: 'unknown raw view' });
  }

  const o = { overrideAccess: true, depth: 0 } as const;
  const s = (await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true })) as unknown as Record<string, unknown>;
  const pricing = await payload.findGlobal({ slug: 'pricing-settings', overrideAccess: true });
  const { docs: tlds } = await payload.find({ collection: 'tlds', limit: 5000, sort: 'sortOrder', ...o });
  const { docs: plans } = await payload.find({ collection: 'email-plans', limit: 100, ...o });
  const { docs: tx } = await payload.find({ collection: 'supplier-transactions', sort: '-createdAt', limit: 15, ...o });
  const { docs: items } = await payload.find({ collection: 'order-items', sort: '-createdAt', limit: 15, ...o });
  const { docs: orders } = await payload.find({ collection: 'orders', sort: '-createdAt', limit: 10, ...o });
  return NextResponse.json({
    supplier: { mode: s.mode, hasResellerId: !!s.resellerId, hasKey: !!s.apiKeyLast4, lastTest: s.lastTest, balance: s.balance, lastSync: s.lastSync, lastSyncAt: s.lastSyncAt, syncRequestedAt: s.syncRequestedAt, defaultNameservers: s.defaultNameservers },
    pricing,
    tlds: {
      total: tlds.length,
      enabled: tlds.filter((t) => t.enabled).length,
      withCost: tlds.filter((t) => t.costRegister != null).length,
      withProductKey: tlds.filter((t) => t.supplierProductKey).length,
      cheapest: tlds.filter((t) => t.enabled && t.priceRegister != null).sort((a, b) => a.priceRegister! - b.priceRegister!).slice(0, 12).map((t) => ({ ext: t.extension, price: t.priceRegister, renew: t.priceRenew, cost: t.costRegister })),
      list: tlds.slice(0, 40).map((t) => ({ ext: t.extension, on: t.enabled, key: t.supplierProductKey, cost: t.costRegister, renewCost: t.costRenew, price: t.priceRegister, renew: t.priceRenew, mode: t.priceMode })),
    },
    emailPlans: plans.map((p) => ({ id: p.id, name: p.name, tier: p.tier, on: p.enabled, provider: p.providerPlanId, costM: p.costMonthly, costY: p.costYearly, priceM: p.priceMonthly, priceY: p.priceYearly, mode: p.priceMode })),
    recentSupplierRequests: tx.map((t) => ({ at: t.createdAt, action: t.action, ok: t.ok, error: t.error })),
    recentOrders: orders.map((x) => ({ ref: x.reference, status: x.status, total: x.total, paid: !!x.paidAt, at: x.createdAt })),
    recentItems: items.map((i) => ({ id: i.id, order: i.order, kind: i.kind, label: i.label, status: i.status, attempts: i.attempts, next: i.nextAttemptAt, error: i.lastError, note: i.statusNote })),
  });
}

export async function POST(req: Request) {
  if (!authorised(req)) return no();
  const payload = await getPayload({ config });
  const body = (await req.json().catch(() => ({}))) as { action?: string; prices?: Record<string, number>; yearlyMonths?: number; extensions?: string[] };

  if (body.action === 'sync') {
    await payload.updateGlobal({ slug: 'supplier-settings', overrideAccess: true, context: { skipActions: true }, data: { syncRequestedAt: new Date().toISOString(), lastSync: 'Queued — runs within a minute' } });
    await audit(payload, { action: 'ops.sync_requested', actorType: 'system' });
    return NextResponse.json({ ok: true, queued: true });
  }

  if (body.action === 'email-prices' && body.prices) {
    const { docs } = await payload.find({ collection: 'email-plans', limit: 100, overrideAccess: true, depth: 0 });
    const done: unknown[] = [];
    for (const p of docs) {
      const monthly = p.tier ? body.prices[p.tier] : undefined;
      if (monthly == null || !(monthly > 0)) continue;
      const yearly = body.yearlyMonths ? Math.round(monthly * body.yearlyMonths * 100) / 100 : null;
      await payload.update({ collection: 'email-plans', id: p.id, overrideAccess: true, depth: 0, context: { priceSource: 'staff' }, data: { priceMode: 'manual', priceMonthly: monthly, priceYearly: yearly, enabled: true } });
      done.push({ name: p.name, tier: p.tier, monthly, yearly });
    }
    await audit(payload, { action: 'ops.email_prices', actorType: 'system', meta: { done } });
    return NextResponse.json({ ok: true, updated: done });
  }

  if (body.action === 'plan-update') {
    // Set one plan's prices / offer / name exactly (staff decision); prices become manual so the sync keeps them
    const b = body as { id?: number; data?: Record<string, unknown> };
    const allowed = ['name', 'priceMonthly', 'priceYearly', 'introPercent', 'introMonths', 'contactSales', 'featured', 'enabled'] as const;
    const data = Object.fromEntries(Object.entries(b.data ?? {}).filter(([k]) => (allowed as readonly string[]).includes(k)));
    if (!b.id || !Object.keys(data).length) return NextResponse.json({ error: 'id and data needed' }, { status: 400 });
    const doc = await payload.update({ collection: 'email-plans', id: b.id, overrideAccess: true, depth: 0, context: { priceSource: 'staff' }, data: { ...data, ...('priceMonthly' in data || 'priceYearly' in data ? { priceMode: 'manual' } : {}) } });
    await audit(payload, { action: 'ops.plan_update', actorType: 'system', entity: 'email-plans', entityId: String(b.id), meta: data });
    return NextResponse.json({ ok: true, plan: { id: doc.id, name: doc.name, monthly: doc.priceMonthly, yearly: doc.priceYearly, intro: doc.introPercent ? `${doc.introPercent}% for ${doc.introMonths} months` : null, contactSales: doc.contactSales, mode: doc.priceMode } });
  }

  if (body.action === 'retry-now') {
    // Re-queue every item that's waiting or retrying, to run on the next worker tick
    const { docs } = await payload.find({ collection: 'order-items', where: { status: { in: ['paid', 'provisioning', 'waiting_supplier', 'waiting_funds', 'failed'] } }, limit: 100, overrideAccess: true, depth: 0 });
    for (const i of docs) await payload.update({ collection: 'order-items', id: i.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { nextAttemptAt: null, lockedUntil: null, ...(i.status === 'failed' ? { status: 'paid', attempts: 0, lastError: null } : {}) } });
    return NextResponse.json({ ok: true, requeued: docs.map((i) => ({ id: i.id, kind: i.kind, label: i.label, status: i.status })) });
  }

  if (body.action === 'nameservers' && Array.isArray((body as { nameservers?: string[] }).nameservers)) {
    const ns = ((body as { nameservers: string[] }).nameservers).map((n) => String(n).trim().toLowerCase()).filter((n) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(n)).slice(0, 4);
    if (ns.length < 2) return NextResponse.json({ error: 'need at least two valid nameservers' }, { status: 400 });
    await payload.updateGlobal({ slug: 'supplier-settings', overrideAccess: true, context: { skipActions: true }, data: { defaultNameservers: ns.map((host) => ({ host })) } });
    await audit(payload, { action: 'ops.default_nameservers', actorType: 'system', meta: { ns } });
    return NextResponse.json({ ok: true, nameservers: ns });
  }

  if (body.action === 'enable-tlds' && Array.isArray(body.extensions)) {
    const out: unknown[] = [];
    for (const ext of body.extensions.slice(0, 50)) {
      const { docs } = await payload.find({ collection: 'tlds', where: { extension: { equals: ext } }, limit: 1, overrideAccess: true, depth: 0 });
      if (!docs[0]) { out.push({ ext, error: 'not found' }); continue; }
      try {
        await payload.update({ collection: 'tlds', id: docs[0].id, overrideAccess: true, depth: 0, data: { enabled: true } });
        out.push({ ext, ok: true });
      } catch (err) { out.push({ ext, error: err instanceof Error ? err.message : String(err) }); }
    }
    return NextResponse.json({ ok: true, result: out });
  }

  return NextResponse.json({ error: 'unknown action' }, { status: 400 });
}
