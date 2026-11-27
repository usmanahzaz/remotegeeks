import 'server-only';
import type { Payload } from 'payload';

export type TldCost = { extension: string; register?: number | null; renew?: number | null; transfer?: number | null; restore?: number | null };

/**
 * Store supplier costs for domain extensions (called by the ResellerClub sync, milestone 4).
 * - updates costs on existing extensions (auto-priced ones get new prices; history records "supplier")
 * - adds extensions we don't have yet, disabled, so staff decide whether to sell them
 * - with `complete: true`, extensions missing from the list are marked as no longer offered
 */
export async function applySupplierCosts(payload: Payload, costs: TldCost[], opts: { complete?: boolean } = {}) {
  const now = new Date().toISOString();
  const seen = new Set<string>();
  let updated = 0;
  let added = 0;
  for (const c of costs) {
    const extension = `.${c.extension.replace(/^\./, '').toLowerCase()}`;
    seen.add(extension);
    const data = { costRegister: c.register ?? null, costRenew: c.renew ?? null, costTransfer: c.transfer ?? null, costRestore: c.restore ?? null, costSource: 'resellerclub' as const, costSyncedAt: now, supplierAvailable: true };
    const { docs } = await payload.find({ collection: 'tlds', where: { extension: { equals: extension } }, limit: 1, depth: 0, overrideAccess: true });
    if (docs[0]) {
      await payload.update({ collection: 'tlds', id: docs[0].id, data, overrideAccess: true, context: { priceSource: 'supplier', skipAudit: true } });
      updated++;
    } else {
      await payload.create({ collection: 'tlds', data: { extension, enabled: false, ...data }, overrideAccess: true, context: { priceSource: 'supplier', skipAudit: true } });
      added++;
    }
  }
  let withdrawn = 0;
  if (opts.complete) {
    const { docs } = await payload.find({ collection: 'tlds', where: { supplierAvailable: { equals: true } }, limit: 2000, depth: 0, overrideAccess: true });
    for (const d of docs.filter((d) => !seen.has(d.extension))) {
      await payload.update({ collection: 'tlds', id: d.id, data: { supplierAvailable: false, enabled: false }, overrideAccess: true, context: { skipAudit: true } });
      withdrawn++;
    }
  }
  return { updated, added, withdrawn };
}
