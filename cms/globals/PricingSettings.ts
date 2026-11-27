import type { GlobalConfig } from 'payload';
import { staff } from '../access';
import { audit, actorFrom } from '../audit';
import { reapplyRule } from '../pricing';

/** The rule behind every auto price. Saving it recalculates all auto-priced extensions and plans. */
export const PricingSettings: GlobalConfig = {
  slug: 'pricing-settings',
  label: 'Pricing settings',
  admin: { group: 'Pricing', description: 'Customer price = ResellerClub cost + your profit (at least the minimum), rounded up. Saving updates every auto-priced item straight away.' },
  access: { read: staff('admin', 'billing', 'support'), update: staff('admin', 'billing') },
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        const ruleChanged = ['markupPercent', 'minMarkup', 'emailMarkupPercent', 'emailMinMarkup', 'rounding'].some((k) => doc[k] !== previousDoc?.[k]);
        if (!ruleChanged) return doc;
        const updated = await reapplyRule(req);
        await audit(req.payload, { action: 'pricing.rule_applied', entity: 'pricing-settings', meta: { updated, markupPercent: doc.markupPercent, minMarkup: doc.minMarkup, emailMarkupPercent: doc.emailMarkupPercent, emailMinMarkup: doc.emailMinMarkup, rounding: doc.rounding }, ...actorFrom(req) });
        return doc;
      },
    ],
  },
  fields: [
    { name: 'currency', type: 'select', defaultValue: 'USD', options: [{ label: 'US dollar (USD)', value: 'USD' }], admin: { readOnly: true, description: 'More currencies can be added later' } },
    {
      type: 'collapsible',
      label: 'Domains — profit on top of the ResellerClub cost',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'markupPercent', type: 'number', label: 'Domain profit %', required: true, defaultValue: 30, min: 0, max: 1000, admin: { description: 'Added on top of the supplier cost' } },
            { name: 'minMarkup', type: 'number', label: 'Minimum profit per domain (USD)', required: true, defaultValue: 2, min: 0, admin: { step: 0.01, description: 'Never earn less than this per year' } },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Premium Email — profit on top of the ResellerClub cost',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'emailMarkupPercent', type: 'number', label: 'Email profit %', required: true, defaultValue: 50, min: 0, max: 1000, admin: { description: 'Added on top of the supplier cost per mailbox' } },
            { name: 'emailMinMarkup', type: 'number', label: 'Minimum profit per mailbox (USD)', required: true, defaultValue: 0.5, min: 0, admin: { step: 0.01, description: 'Per mailbox per month (12× for yearly)' } },
          ],
        },
      ],
    },
    {
      name: 'autoEnableNew',
      type: 'checkbox',
      label: 'Sell new extensions and plans automatically',
      defaultValue: true,
      admin: { description: 'When the ResellerClub sync finds an extension or Titan plan we don’t have yet, add it already priced and on sale. Untick to review new ones first.' },
    },
    {
      name: 'rounding',
      type: 'radio',
      required: true,
      defaultValue: 'cents99',
      options: [
        { label: 'Round up to .99 (12.40 → 12.99)', value: 'cents99' },
        { label: 'Round up to whole dollars (12.40 → 13)', value: 'whole' },
        { label: 'No rounding', value: 'none' },
      ],
      admin: { layout: 'horizontal' },
    },
    { name: 'minMarginPercent', type: 'number', label: 'Low margin warning below (%)', required: true, defaultValue: 15, min: 0, max: 100, admin: { description: 'Items under this margin are marked LOW in the price lists' } },
  ],
};
