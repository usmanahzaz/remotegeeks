import type { CollectionConfig, Field } from 'payload';
import { customerStaff, isCustomerUser, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

/*
 * RemoteGeeks Build (the AI website and app builder). Customers can read their organisation's records; every change
 * goes through permission-checked server code in lib/build, never straight through the API.
 * Project files are small text (an AI-written site), so they live in the database as JSON: the project keeps the
 * current files, each version keeps a full copy so any step can be undone.
 */

const GROUP = 'Build';

const orgAccess: CollectionConfig['access'] = {
  read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
  create: staff('admin'),
  update: staff('admin', 'support'),
  delete: staff('admin'),
};
const readOnlyLedger: CollectionConfig['access'] = { ...orgAccess, create: staff('admin', 'billing'), update: () => false, delete: () => false };

const organisation: Field = { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true };
const project: Field = { name: 'project', type: 'relationship', relationTo: 'build-projects', required: true, index: true };

export const BUILD_STACKS = [
  { label: 'Website (front end only)', value: 'site' },
  { label: 'Web app (front end, API and database)', value: 'app' },
] as const;

export const BuildProjects: CollectionConfig = {
  slug: 'build-projects',
  labels: { singular: 'Project', plural: 'Projects' },
  admin: { group: GROUP, useAsTitle: 'name', defaultColumns: ['name', 'organisation', 'stack', 'status', 'updatedAt'] },
  access: orgAccess,
  hooks: auditHooks('build-projects'),
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'name', type: 'text', required: true }, { name: 'stack', type: 'select', required: true, defaultValue: 'site', options: [...BUILD_STACKS] }] },
    { name: 'status', type: 'select', required: true, defaultValue: 'draft', index: true, options: [{ label: 'Draft', value: 'draft' }, { label: 'Building', value: 'building' }, { label: 'Ready', value: 'ready' }, { label: 'Failed', value: 'failed' }] },
    { name: 'idea', type: 'textarea', required: true, admin: { description: 'What the customer asked for first' } },
    { name: 'plan', type: 'json', admin: { description: 'The plan shown before building: pages, features, look' } },
    { name: 'files', type: 'json', admin: { description: 'Current files: { "path": "text" }', readOnly: true } },
    { type: 'row', fields: [{ name: 'version', type: 'number', defaultValue: 0, admin: { readOnly: true } }, { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', admin: { description: 'The Launchpad app it went live as' } }] },
    { name: 'liveVersion', type: 'number', admin: { readOnly: true, description: 'The version last sent live' } },
    { name: 'createdBy', type: 'relationship', relationTo: 'customers' },
  ],
};

export const BuildVersions: CollectionConfig = {
  slug: 'build-versions',
  labels: { singular: 'Version', plural: 'Versions' },
  admin: { group: GROUP, useAsTitle: 'summary', defaultColumns: ['project', 'number', 'summary', 'createdAt'] },
  access: { ...orgAccess, update: () => false },
  defaultSort: '-number',
  fields: [
    organisation,
    project,
    { type: 'row', fields: [{ name: 'number', type: 'number', required: true, index: true }, { name: 'summary', type: 'text' }] },
    { name: 'files', type: 'json', required: true, admin: { readOnly: true } },
    { name: 'message', type: 'relationship', relationTo: 'build-messages' },
  ],
};

export const BuildMessages: CollectionConfig = {
  slug: 'build-messages',
  labels: { singular: 'Message', plural: 'Messages' },
  admin: { group: GROUP, useAsTitle: 'text', defaultColumns: ['project', 'role', 'text', 'costMicros', 'createdAt'] },
  access: { ...orgAccess, update: staff('admin') },
  defaultSort: 'createdAt',
  fields: [
    organisation,
    // Empty once the project is deleted: the message stays (without its text) so what it cost still counts
    { ...project, required: false },
    { type: 'row', fields: [{ name: 'role', type: 'select', required: true, options: [{ label: 'Customer', value: 'user' }, { label: 'Builder', value: 'assistant' }] }, { name: 'kind', type: 'select', defaultValue: 'change', options: [{ label: 'Plan', value: 'plan' }, { label: 'First build', value: 'build' }, { label: 'Change', value: 'change' }, { label: 'Question', value: 'chat' }] }] },
    { name: 'text', type: 'textarea', required: true },
    // What the builder did, shown under its answer: [{ action: 'write'|'edit'|'delete', path }]
    { name: 'steps', type: 'json' },
    { name: 'status', type: 'select', defaultValue: 'ok', options: [{ label: 'Done', value: 'ok' }, { label: 'Failed', value: 'failed' }] },
    { type: 'row', fields: [{ name: 'version', type: 'number', admin: { description: 'Version this message created' } }, { name: 'credits', type: 'number', defaultValue: 0 }] },
    {
      type: 'collapsible', label: 'Cost (staff only)', admin: { initCollapsed: true },
      fields: [
        { type: 'row', fields: [{ name: 'engine', type: 'text' }, { name: 'costMicros', type: 'number', admin: { description: 'Real AI cost in millionths of a dollar' } }] },
        { type: 'row', fields: [{ name: 'inputTokens', type: 'number' }, { name: 'outputTokens', type: 'number' }, { name: 'cacheReadTokens', type: 'number' }, { name: 'cacheWriteTokens', type: 'number' }] },
      ],
    },
    { name: 'author', type: 'relationship', relationTo: 'customers' },
  ],
};

/** Every credit added or used. The balance is the sum; rows are never edited, a correction is a new row. */
export const BuildCredits: CollectionConfig = {
  slug: 'build-credits',
  labels: { singular: 'Credit entry', plural: 'Credits' },
  admin: { group: GROUP, useAsTitle: 'reason', defaultColumns: ['organisation', 'kind', 'amount', 'reason', 'createdAt'] },
  access: readOnlyLedger,
  hooks: auditHooks('build-credits'),
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'kind', type: 'select', required: true, index: true, options: [{ label: 'Plan allowance', value: 'grant' }, { label: 'Top-up', value: 'topup' }, { label: 'Used', value: 'spend' }, { label: 'Given back', value: 'refund' }, { label: 'Staff adjustment', value: 'adjust' }, { label: 'Expired', value: 'expire' }] }, { name: 'amount', type: 'number', required: true, admin: { description: 'Added (+) or used (−)' } }] },
    { name: 'reason', type: 'text' },
    { type: 'row', fields: [{ name: 'message', type: 'relationship', relationTo: 'build-messages' }, { name: 'period', type: 'text', index: true, admin: { description: 'Month it belongs to, YYYY-MM' } }] },
    { name: 'ref', type: 'text', unique: true, admin: { readOnly: true, description: 'What it came from (e.g. a Stripe invoice), so it is never added twice' } },
  ],
};

export const buildCollections = [BuildProjects, BuildVersions, BuildMessages, BuildCredits];
