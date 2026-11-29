import { APIError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type Field, type Payload, type PayloadRequest } from 'payload';
import { DEFAULT_MIN_MARGIN_PERCENT, DEFAULT_RULE, formatUsd, margin, priceFromCost, type PricingRule } from '../lib/pricing/rules';

/**
 * Shared pieces for priced catalogues (domain extensions, email plans):
 * supplier cost + selling price per kind, auto pricing from the rule in Pricing settings,
 * margin columns, and an append-only price history.
 */
export type PriceKind = { key: string; label: string; hint: string };

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const costField = (k: PriceKind) => `cost${cap(k.key)}`;
export const priceField = (k: PriceKind) => `price${cap(k.key)}`;

export type Catalogue = 'tlds' | 'email-plans';
type Settings = { markupPercent?: number; minMarkup?: number; emailMarkupPercent?: number; emailMinMarkup?: number; rounding?: PricingRule['rounding']; minMarginPercent?: number; autoEnableNew?: boolean };

export async function pricingSettings(payload: Payload, req?: PayloadRequest) {
  const s = (await payload.findGlobal({ slug: 'pricing-settings', req, overrideAccess: true }).catch(() => null)) as Settings | null;
  const rounding = s?.rounding ?? DEFAULT_RULE.rounding;
  return {
    domain: { markupPercent: s?.markupPercent ?? DEFAULT_RULE.markupPercent, minMarkup: s?.minMarkup ?? DEFAULT_RULE.minMarkup, rounding } as PricingRule,
    email: { markupPercent: s?.emailMarkupPercent ?? 50, minMarkup: s?.emailMinMarkup ?? 0.5, rounding } as PricingRule,
    minMarginPercent: s?.minMarginPercent ?? DEFAULT_MIN_MARGIN_PERCENT,
    autoEnableNew: s?.autoEnableNew ?? true,
  };
}

/** Cost, price and margin fields for each kind, plus the auto/manual switch. */
export function pricingFields(kinds: PriceKind[], unit: string): Field[] {
  const money = (name: string, label: string, description: string): Field => ({ name, label, type: 'number', min: 0, admin: { step: 0.01, description } });
  return [
    {
      name: 'priceMode',
      type: 'radio',
      defaultValue: 'auto',
      options: [
        { label: 'Auto — cost + markup from Pricing settings', value: 'auto' },
        { label: 'Manual — I set each price', value: 'manual' },
      ],
      admin: { layout: 'horizontal', description: 'Auto prices update when the supplier cost or the pricing rule changes. Typing a price yourself switches this to Manual so your price is kept; switch back to Auto to follow the markup again.' },
    },
    {
      type: 'collapsible',
      label: `Supplier cost (${unit})`,
      fields: [
        { type: 'row', fields: kinds.map((k) => money(costField(k), `${k.label} cost`, `What we pay — ${k.hint}`)) },
        { name: 'costLocked', type: 'checkbox', label: 'Keep my wholesale cost', admin: { description: 'Tick to stop the ResellerClub sync overwriting the costs above (untick to let it sync again).' } },
      ],
    },
    { name: 'lastManualEditAt', type: 'date', label: 'Last edited by staff', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    {
      type: 'collapsible',
      label: `Customer price (${unit})`,
      fields: [{ type: 'row', fields: kinds.map((k) => money(priceField(k), `${k.label} price`, `What customers pay — ${k.hint}`)) }],
    },
    {
      type: 'row',
      fields: kinds.map(
        (k): Field => ({
          name: `margin${cap(k.key)}`,
          label: `${k.label} margin`,
          type: 'text',
          virtual: true,
          admin: { readOnly: true, description: 'Profit · % of price. LOW = below the minimum in Pricing settings.' },
          hooks: {
            afterRead: [
              async ({ siblingData, req }) => {
                const m = margin(siblingData?.[priceField(k)], siblingData?.[costField(k)]);
                if (!m) return '—';
                const min = req?.context?.minMarginPercent as number | undefined;
                return `${m.percent < (min ?? DEFAULT_MIN_MARGIN_PERCENT) ? 'LOW · ' : ''}${formatUsd(m.profit)} · ${m.percent}%`;
              },
            ],
          },
        }),
      ),
    },
  ];
}

/** Auto mode: fill prices from costs. Also refuses to enable an item that has no price yet. */
export const autoPriceHook =
  (catalogue: Catalogue, kinds: PriceKind[], required: PriceKind[], label: string): CollectionBeforeChangeHook =>
  async ({ data, originalDoc, req }) => {
    // A staff member typing a price (not the supplier sync) means "use my price": switch to manual so it's kept.
    // Switching an item back from manual to auto in the same save is respected.
    const staffEdit = req.context?.priceSource !== 'supplier' && (req.user as { collection?: string } | null)?.collection === 'users';
    const backToAuto = originalDoc?.priceMode === 'manual' && data.priceMode === 'auto';
    if (staffEdit && !backToAuto && originalDoc && originalDoc.priceMode !== 'manual'
      && kinds.some((k) => data[priceField(k)] !== undefined && (data[priceField(k)] ?? null) !== (originalDoc[priceField(k)] ?? null))) {
      data.priceMode = 'manual';
    }
    // Staff typing a wholesale cost keeps it (the sync won't overwrite it until "Keep my wholesale cost" is unticked)
    const changed = (f: string) => data[f] !== undefined && (data[f] ?? null) !== (originalDoc?.[f] ?? null);
    const costEdited = staffEdit && !!originalDoc && kinds.some((k) => changed(costField(k)));
    if (costEdited && data.costLocked !== false) data.costLocked = true; // unticking it in the same save is respected
    if (staffEdit && kinds.some((k) => changed(costField(k)) || changed(priceField(k)))) data.lastManualEditAt = new Date().toISOString();
    const merged = { ...originalDoc, ...data } as Record<string, unknown>;
    if (merged.priceMode !== 'manual') {
      const settings = await pricingSettings(req.payload, req);
      const rule = catalogue === 'tlds' ? settings.domain : settings.email;
      for (const k of kinds) {
        // Minimum profit is per month for email; a yearly price gets 12× the minimum
        const r = k.key === 'yearly' ? { ...rule, minMarkup: rule.minMarkup * 12 } : rule;
        const p = priceFromCost(merged[costField(k)] as number | null, r);
        if (p != null) data[priceField(k)] = p;
      }
    }
    const final = { ...merged, ...data };
    if (final.enabled) {
      const missing = required.filter((k) => final[priceField(k)] == null).map((k) => k.label.toLowerCase());
      if (missing.length) throw new APIError(`Set the ${missing.join(' and ')} price before enabling ${label}.`, 400, undefined, true);
    }
    return data;
  };

/** Writes one price-history row per changed cost or price. */
export const priceHistoryHook =
  (collection: 'tlds' | 'email-plans', kinds: PriceKind[], titleField: string): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, operation, req }) => {
    const fields = kinds.flatMap((k) => [costField(k), priceField(k)]);
    const source = (req.context?.priceSource as string) ?? (req.user ? 'staff' : 'system');
    for (const f of fields) {
      const before = operation === 'create' ? null : (previousDoc?.[f] ?? null);
      const after = doc[f] ?? null;
      if (before === after) continue;
      await req.payload.create({
        collection: 'price-history',
        overrideAccess: true,
        req,
        data: {
          item: String(doc[titleField]),
          catalogue: collection,
          docId: String(doc.id),
          field: f,
          oldValue: before,
          newValue: after,
          source: source as 'staff',
          changedBy: (req.user as { email?: string } | null)?.email,
        },
      });
    }
    return doc;
  };

/** Re-save every auto-priced item so it picks up a new pricing rule. */
export async function reapplyRule(req: PayloadRequest) {
  let updated = 0;
  for (const collection of ['tlds', 'email-plans'] as const) {
    const { docs } = await req.payload.find({ collection, where: { priceMode: { not_equals: 'manual' } }, limit: 2000, depth: 0, overrideAccess: true, req });
    for (const d of docs) {
      await req.payload.update({ collection, id: d.id, data: {}, overrideAccess: true, req, context: { priceSource: 'rule' } });
      updated++;
    }
  }
  return updated;
}
