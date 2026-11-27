import type { CollectionConfig } from 'payload';
import { staff } from '../access';
import { auditHooks } from '../audit';
import { autoPriceHook, pricingFields, pricingSettings, priceHistoryHook, type PriceKind } from '../pricing';

export const TLD_KINDS: PriceKind[] = [
  { key: 'register', label: 'Register', hint: 'first year of a new registration' },
  { key: 'renew', label: 'Renew', hint: 'each renewal year' },
  { key: 'transfer', label: 'Transfer', hint: 'transfer in (includes one year)' },
  { key: 'restore', label: 'Restore', hint: 'recover after expiry (redemption)' },
];
const REQUIRED = TLD_KINDS.filter((k) => k.key === 'register' || k.key === 'renew');

/**
 * Domain extensions we sell. Supplier costs come from ResellerClub (synced nightly from milestone 4,
 * or typed in); customer prices are what the portal charges. Never readable by customers directly.
 */
export const Tlds: CollectionConfig = {
  slug: 'tlds',
  labels: { singular: 'Domain extension', plural: 'Domain extensions' },
  admin: {
    group: 'Pricing',
    useAsTitle: 'extension',
    defaultColumns: ['extension', 'enabled', 'costRegister', 'priceRegister', 'marginRegister', 'priceRenew', 'marginRenew', 'priceMode'],
    listSearchableFields: ['extension'],
    description: 'Prices are in US dollars per year. Only enabled extensions can be searched and bought in the portal.',
  },
  defaultSort: 'sortOrder',
  access: { read: staff('admin', 'billing', 'support'), create: staff('admin', 'billing'), update: staff('admin', 'billing'), delete: staff('admin') },
  hooks: {
    beforeOperation: [
      async ({ req, operation }) => {
        if (operation === 'read') req.context.minMarginPercent = (await pricingSettings(req.payload, req)).minMarginPercent;
      },
    ],
    beforeValidate: [
      ({ data }) => {
        if (typeof data?.extension === 'string') {
          const ext = data.extension.trim().toLowerCase().replace(/^\.?/, '.');
          data.extension = ext;
        }
        return data;
      },
    ],
    beforeChange: [autoPriceHook('tlds', TLD_KINDS, REQUIRED, 'this extension')],
    afterChange: [...auditHooks('tlds').afterChange, priceHistoryHook('tlds', TLD_KINDS, 'extension')],
    afterDelete: auditHooks('tlds').afterDelete,
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'extension',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: { description: 'With the dot, e.g. .com or .co.uk' },
          validate: (v: unknown) => (typeof v === 'string' && /^\.[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(v) ? true : 'Use a format like .com or .co.uk'),
        },
        { name: 'sortOrder', type: 'number', defaultValue: 100, admin: { description: 'Lower shows first in search results' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'enabled', type: 'checkbox', defaultValue: false, admin: { description: 'Customers can search and buy it' } },
        { name: 'popular', type: 'checkbox', admin: { description: 'Shown as a suggestion under the search box' } },
      ],
    },
    ...pricingFields(TLD_KINDS, 'USD per year'),
    {
      name: 'promo',
      type: 'group',
      label: 'Promotion (first year of new registrations)',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'price', type: 'number', min: 0, admin: { step: 0.01, description: 'Leave empty for no promotion' } },
            { name: 'startsAt', type: 'date', admin: { description: 'Optional' } },
            { name: 'endsAt', type: 'date', admin: { description: 'Optional' } },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'minYears', type: 'number', defaultValue: 1, min: 1, max: 10 },
        { name: 'maxYears', type: 'number', defaultValue: 10, min: 1, max: 10 },
      ],
    },
    {
      type: 'collapsible',
      label: 'Supplier',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'costSource', type: 'select', defaultValue: 'manual', options: [{ label: 'Typed in', value: 'manual' }, { label: 'ResellerClub sync', value: 'resellerclub' }], admin: { readOnly: true } },
        { name: 'supplierProductKey', type: 'text', label: 'ResellerClub product key', admin: { readOnly: true } },
        { name: 'costSyncedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'supplierAvailable', type: 'checkbox', defaultValue: true, admin: { readOnly: true, description: 'Unticked when the supplier stops offering it' } },
      ],
    },
  ],
};
