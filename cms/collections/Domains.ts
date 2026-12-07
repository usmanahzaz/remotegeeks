import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

/** Domains registered or transferred through us. Kept in step with ResellerClub by the sync. */
export const Domains: CollectionConfig = {
  slug: 'domains',
  admin: { group: 'Customers', useAsTitle: 'name', defaultColumns: ['name', 'organisation', 'status', 'expiresAt', 'autoRenew', 'lastSyncedAt'], listSearchableFields: ['name'] },
  defaultSort: 'name',
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: staff('admin', 'billing', 'support'),
    update: staff('admin', 'billing', 'support'),
    delete: staff('admin'),
  },
  hooks: auditHooks('domains'),
  fields: [
    { type: 'row', fields: [
      { name: 'name', type: 'text', required: true, unique: true, index: true },
      { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
    ] },
    { type: 'row', fields: [
      {
        name: 'status', type: 'select', required: true, defaultValue: 'pending', index: true,
        options: [
          { label: 'Setting up', value: 'pending' },
          { label: 'Transfer in progress', value: 'pending_transfer' },
          { label: 'Active', value: 'active' },
          { label: 'Expired', value: 'expired' },
          { label: 'Suspended', value: 'suspended' },
          { label: 'Transferred away / deleted', value: 'gone' },
        ],
      },
      { name: 'expiresAt', type: 'date', index: true },
      { name: 'autoRenew', type: 'checkbox', defaultValue: true },
    ] },
    { name: 'nameservers', type: 'array', fields: [{ name: 'host', type: 'text', required: true }] },
    { type: 'row', fields: [
      { name: 'locked', type: 'checkbox', label: 'Transfer lock' },
      { name: 'privacy', type: 'checkbox', label: 'WHOIS privacy' },
      { name: 'dnsMode', type: 'select', defaultValue: 'supplier', options: [{ label: 'RemoteGeeks DNS', value: 'supplier' }, { label: 'Cloudflare', value: 'cloudflare' }, { label: 'Custom nameservers', value: 'custom' }] },
    ] },
    { name: 'service', type: 'relationship', relationTo: 'services' },
    {
      name: 'cloudflare',
      type: 'group',
      admin: { description: 'Set when the customer connects this domain to their Cloudflare account.', condition: (data) => data?.dnsMode === 'cloudflare' || !!data?.cloudflare?.zoneId },
      fields: [
        { type: 'row', fields: [
          { name: 'connection', type: 'relationship', relationTo: 'cloudflare-connections' },
          { name: 'zoneId', type: 'text', admin: { readOnly: true } },
          { name: 'status', type: 'text', admin: { readOnly: true, description: 'pending → active once Cloudflare sees its nameservers' } },
        ] },
        { name: 'nameservers', type: 'json', admin: { readOnly: true } },
        { type: 'row', fields: [
          { name: 'connectedAt', type: 'date', admin: { readOnly: true } },
          { name: 'checkedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        ] },
      ],
    },
    {
      type: 'collapsible', label: 'Supplier', admin: { position: 'sidebar' },
      fields: [
        { name: 'supplier', type: 'select', defaultValue: 'resellerclub', options: [{ label: 'ResellerClub', value: 'resellerclub' }, { label: 'Mock', value: 'mock' }], admin: { readOnly: true } },
        { name: 'supplierOrderId', type: 'text', index: true, admin: { readOnly: true } },
        { name: 'supplierStatus', type: 'text', admin: { readOnly: true } },
        { name: 'lastSyncedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'remindersSent', type: 'json', admin: { readOnly: true, description: 'Expiry reminders already emailed' } },
      ],
    },
  ],
};
