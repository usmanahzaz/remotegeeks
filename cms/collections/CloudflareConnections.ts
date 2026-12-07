import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

/**
 * A customer's Cloudflare account, connected with an API token they created.
 * The token is encrypted and readable only by our server code (never by the admin, the API or the browser).
 */
export const CloudflareConnections: CollectionConfig = {
  slug: 'cloudflare-connections',
  labels: { singular: 'Cloudflare connection', plural: 'Cloudflare connections' },
  admin: { group: 'Customers', useAsTitle: 'accountName', defaultColumns: ['accountName', 'organisation', 'tokenLast4', 'lastVerifiedAt'] },
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: nobody, // created by the portal (server side)
    update: staff('admin'),
    delete: staff('admin', 'support'),
  },
  hooks: auditHooks('cloudflare-connections'),
  fields: [
    { type: 'row', fields: [
      { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
      { name: 'accountName', type: 'text', required: true },
    ] },
    { type: 'row', fields: [
      { name: 'accountId', type: 'text', required: true, index: true, admin: { readOnly: true } },
      { name: 'tokenLast4', type: 'text', label: 'Token ends in', admin: { readOnly: true } },
      { name: 'lastVerifiedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
    ] },
    { name: 'tokenEncrypted', type: 'text', required: true, access: { read: () => false }, admin: { hidden: true } },
  ],
};
