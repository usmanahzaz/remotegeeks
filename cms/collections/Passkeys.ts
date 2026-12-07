import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, nobody, staff } from '../access';
import { auditHooks } from '../audit';

/**
 * Customers' passkeys (WebAuthn): sign in with a fingerprint, face or screen lock instead of a password and code.
 * Added and used only through the portal (lib/auth/passkeys.ts). Only the public key is stored; the private key never
 * leaves the customer's device. Staff can remove one, e.g. for a lost phone.
 */
export const Passkeys: CollectionConfig = {
  slug: 'passkeys',
  labels: { singular: 'Passkey', plural: 'Passkeys' },
  admin: { group: 'Customers', useAsTitle: 'name', defaultColumns: ['name', 'customer', 'createdAt', 'lastUsedAt'] },
  access: {
    read: customerStaff,
    create: nobody,
    update: nobody,
    delete: staff('support', 'admin'),
  },
  hooks: auditHooks('passkeys'),
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'customers', required: true, index: true }, // deleted with the customer (migration: ON DELETE cascade)
    { name: 'name', type: 'text', required: true },
    { name: 'credentialId', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true } },
    { name: 'publicKey', type: 'text', required: true, admin: { hidden: true } },
    { name: 'counter', type: 'number', defaultValue: 0, admin: { hidden: true } },
    { name: 'transports', type: 'json', admin: { hidden: true } },
    { name: 'synced', type: 'checkbox', label: 'Synced between devices', admin: { readOnly: true } },
    { name: 'lastUsedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
  ],
};
