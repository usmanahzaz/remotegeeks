import type { GlobalConfig } from 'payload';
import { staff } from '../access';
import { audit, actorFrom } from '../audit';
import { encrypt } from '../../lib/crypto';

/**
 * ResellerClub connection. The API key is encrypted before it is stored; only its last 4 characters are shown.
 * Tick "Test the connection" or "Sync prices now" and save to run them; results appear below.
 */
export const SupplierSettings: GlobalConfig = {
  slug: 'supplier-settings',
  label: 'ResellerClub',
  admin: { group: 'Suppliers', description: 'Domains and Titan email are bought from ResellerClub through its API. Our server’s IP address must be on ResellerClub’s API whitelist.' },
  access: { read: staff('admin', 'billing'), update: staff('admin') },
  hooks: {
    beforeChange: [
      async ({ data }) => {
        // A newly typed key is encrypted straight away; the plain value is never stored
        const typed = typeof data.newApiKey === 'string' ? data.newApiKey.trim() : '';
        if (typed) {
          data.apiKeyEncrypted = encrypt(typed);
          data.apiKeyLast4 = typed.slice(-4);
        }
        data.newApiKey = null;
        // Copy-paste often brings spaces along; the reseller ID is digits only
        if (typeof data.resellerId === 'string') data.resellerId = data.resellerId.replace(/\s+/g, '');
        return data;
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req, context }) => {
        const changed = ['mode', 'resellerId', 'apiKeyLast4', 'defaultNameservers'].filter((k) => JSON.stringify(doc[k]) !== JSON.stringify(previousDoc?.[k]));
        if (changed.length) await audit(req.payload, { action: 'suppliers.settings_changed', entity: 'supplier-settings', meta: { changed }, ...actorFrom(req) });
        if ((doc.runTest || doc.runSync) && !context?.skipActions) {
          // Test runs now (one quick call); a price sync is picked up by the background worker within a minute
          const { testConnection } = await import('../../lib/orders/sync');
          const lastTest = doc.runTest ? await testConnection(req.payload, req) : doc.lastTest;
          await req.payload.updateGlobal({
            slug: 'supplier-settings', req, overrideAccess: true, context: { skipActions: true },
            data: { runTest: false, runSync: false, lastTest, ...(doc.runSync ? { syncRequestedAt: new Date().toISOString(), lastSync: 'Queued — runs within a minute' } : {}) },
          });
        }
        return doc;
      },
    ],
  },
  fields: [
    {
      name: 'mode',
      type: 'radio',
      required: true,
      defaultValue: 'off',
      options: [
        { label: 'Off — take no orders from the supplier', value: 'off' },
        { label: 'Demo — ResellerClub test API (no real purchases)', value: 'test' },
        { label: 'Live — real registrations, paid from our balance', value: 'live' },
        { label: 'Mock — fake supplier for development', value: 'mock' },
      ],
      admin: { description: 'Mock only works where ALLOW_MOCK_SUPPLIER=true (local and staging). Live and Demo need the reseller ID and API key.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'resellerId', type: 'text', label: 'Reseller ID', admin: { description: 'ResellerClub → Settings → Personal Information (or API)' } },
        { name: 'newApiKey', type: 'text', label: 'New API key', admin: { description: 'Paste to set or replace the key. It is encrypted on save and never shown again.' } },
        { name: 'apiKeyLast4', type: 'text', label: 'Current key ends in', admin: { readOnly: true } },
      ],
    },
    // Encrypted key: readable only by our own server code (overrideAccess), never by the admin or API
    { name: 'apiKeyEncrypted', type: 'text', access: { read: () => false }, admin: { hidden: true } },
    {
      name: 'defaultNameservers',
      type: 'array',
      label: 'Default nameservers for new domains',
      admin: { description: 'Used when a customer doesn’t choose their own. Leave empty to use ResellerClub’s defaults.' },
      fields: [{ name: 'host', type: 'text', required: true }],
    },
    { name: 'lowBalanceAlert', type: 'number', label: 'Warn when balance is below (USD)', defaultValue: 100, min: 0 },
    {
      type: 'row',
      fields: [
        { name: 'runTest', type: 'checkbox', label: 'Test the connection when I save', defaultValue: false },
        { name: 'runSync', type: 'checkbox', label: 'Sync prices now when I save', defaultValue: false },
      ],
    },
    {
      type: 'collapsible',
      label: 'Status',
      admin: { initCollapsed: false },
      fields: [
        { name: 'lastTest', type: 'text', label: 'Last connection test', admin: { readOnly: true } },
        { type: 'row', fields: [
          { name: 'balance', type: 'number', label: 'Balance (USD)', admin: { readOnly: true } },
          { name: 'balanceCheckedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        ] },
        { name: 'lastSync', type: 'text', label: 'Last price sync', admin: { readOnly: true } },
        { name: 'syncRequestedAt', type: 'date', admin: { hidden: true } },
        { name: 'lastSyncAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'lastBillingRunAt', type: 'date', label: 'Last renewal run', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'lastDomainSyncAt', type: 'date', label: 'Last domain status sync', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
  ],
};
