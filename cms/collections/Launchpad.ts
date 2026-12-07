import type { CollectionConfig, Field } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';
import { suspendHook } from '../../lib/launchpad/suspend';

/*
 * Launchpad (app hosting). Our database is the source of truth; the deployment engine (Coolify, or the
 * mock provider) only executes. Customers can read their organisation's records; every change goes
 * through permission-checked server actions (lib/launchpad), never straight through the API.
 */

const GROUP = 'Launchpad';

const orgAccess: CollectionConfig['access'] = {
  read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
  create: staff('admin', 'support'),
  update: staff('admin', 'support'),
  delete: staff('admin'),
};

const organisation: Field = { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true };
const providerRef: Field = { name: 'providerRef', type: 'text', index: true, admin: { readOnly: true, description: 'ID of this resource in the deployment engine (Coolify UUID)' } };
const ts = { readOnly: true, date: { pickerAppearance: 'dayAndTime' as const } };

export const APP_STATUSES = [
  { label: 'New', value: 'created' },
  { label: 'Building', value: 'building' },
  { label: 'Deploying', value: 'deploying' },
  { label: 'Live', value: 'live' },
  { label: 'Failed', value: 'failed' },
  { label: 'Stopped', value: 'stopped' },
  { label: 'Suspended', value: 'suspended' },
] as const;

export const DEPLOYMENT_STATUSES = [
  { label: 'Queued', value: 'queued' },
  { label: 'Building', value: 'building' },
  { label: 'Deploying', value: 'deploying' },
  { label: 'Live', value: 'live' },
  { label: 'Failed', value: 'failed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Replaced', value: 'superseded' },
] as const;

export const LaunchpadProjects: CollectionConfig = {
  slug: 'launchpad-projects',
  labels: { singular: 'Project', plural: 'Projects' },
  admin: { group: GROUP, useAsTitle: 'name', defaultColumns: ['name', 'organisation', 'createdAt'] },
  access: orgAccess,
  hooks: auditHooks('launchpad-projects'),
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'name', type: 'text', required: true }, { name: 'slug', type: 'text', required: true, index: true }] },
    providerRef,
    { name: 'createdBy', type: 'relationship', relationTo: 'customers' },
  ],
};

export const LaunchpadApps: CollectionConfig = {
  slug: 'launchpad-apps',
  labels: { singular: 'App', plural: 'Apps' },
  admin: { group: GROUP, useAsTitle: 'name', defaultColumns: ['name', 'organisation', 'status', 'framework', 'lastDeployedAt'], listSearchableFields: ['name', 'ref'] },
  access: orgAccess,
  hooks: { ...auditHooks('launchpad-apps'), afterChange: [...auditHooks('launchpad-apps').afterChange, suspendHook] },
  fields: [
    organisation,
    { name: 'project', type: 'relationship', relationTo: 'launchpad-projects', required: true, index: true },
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'ref', type: 'text', required: true, unique: true, index: true, admin: { description: 'Name + short ID, used in links and the default address (e.g. kitefield-store-7k2)' } },
      ],
    },
    { name: 'status', type: 'select', required: true, defaultValue: 'created', index: true, options: APP_STATUSES.map((s) => ({ ...s })) },
    {
      name: 'source',
      type: 'group',
      fields: [
        { name: 'kind', type: 'select', defaultValue: 'github', options: [{ label: 'GitHub repository', value: 'github' }, { label: 'Docker image', value: 'image' }, { label: 'Uploaded files', value: 'upload' }, { label: 'Template', value: 'template' }] },
        { type: 'row', fields: [{ name: 'repo', type: 'text', admin: { description: 'owner/name' } }, { name: 'branch', type: 'text' }] },
        { name: 'installation', type: 'relationship', relationTo: 'launchpad-github-installations' },
        { name: 'image', type: 'text' },
        { name: 'template', type: 'text', admin: { description: 'Ready-made app: which one (lib/launchpad/templates.ts)' } },
        { name: 'bundle', type: 'relationship', relationTo: 'launchpad-bundles', admin: { description: 'Uploaded files: the version that is deployed next' } },
      ],
    },
    {
      name: 'build',
      type: 'group',
      fields: [
        { type: 'row', fields: [{ name: 'framework', type: 'text' }, { name: 'buildPack', type: 'select', defaultValue: 'nixpacks', options: [{ label: 'Automatic (Nixpacks)', value: 'nixpacks' }, { label: 'Dockerfile', value: 'dockerfile' }, { label: 'Static site', value: 'static' }] }] },
        { type: 'row', fields: [{ name: 'packageManager', type: 'text' }, { name: 'runtimeVersion', type: 'text', admin: { description: 'e.g. Node 20, Python 3.12' } }] },
        { name: 'installCommand', type: 'text' },
        { name: 'buildCommand', type: 'text' },
        { name: 'startCommand', type: 'text' },
        { type: 'row', fields: [{ name: 'rootDirectory', type: 'text', defaultValue: '/' }, { name: 'dockerfilePath', type: 'text' }, { name: 'publishDirectory', type: 'text' }] },
        { name: 'detected', type: 'json', admin: { description: 'Which settings were detected from the repository and which were assumed' } },
      ],
    },
    {
      name: 'network',
      type: 'group',
      fields: [
        { type: 'row', fields: [{ name: 'port', type: 'number', defaultValue: 3000, min: 1, max: 65535 }, { name: 'healthCheckPath', type: 'text', defaultValue: '/' }] },
        { name: 'defaultHost', type: 'text', admin: { readOnly: true } },
      ],
    },
    { type: 'row', fields: [{ name: 'autoDeploy', type: 'checkbox', defaultValue: true }, { name: 'previews', type: 'checkbox', defaultValue: false, label: 'Preview deployments' }] },
    { name: 'limits', type: 'group', fields: [{ type: 'row', fields: [{ name: 'cpus', type: 'number', min: 0.1, admin: { step: 0.1 } }, { name: 'memoryMb', type: 'number', min: 128 }] }] },
    providerRef,
    { name: 'serverRef', type: 'text', admin: { readOnly: true } },
    { name: 'currentDeployment', type: 'relationship', relationTo: 'launchpad-deployments' },
    { name: 'lastDeployedAt', type: 'date', admin: ts },
    { name: 'settingsChangedAt', type: 'date', admin: { ...ts, description: 'Last change to build, run or network settings (shows “Redeploy to apply”)' } },
    { name: 'suspendedReason', type: 'text', admin: { description: 'Shown to the customer while the app is suspended (e.g. “Payment overdue”, “Abuse report”)' } },
    { name: 'suspendedBy', type: 'select', options: [{ label: 'RemoteGeeks staff', value: 'staff' }, { label: 'Billing', value: 'billing' }], admin: { readOnly: true, description: 'Billing suspensions are lifted automatically when payment is recovered' } },
    { name: 'createdBy', type: 'relationship', relationTo: 'customers' },
  ],
};

export const LaunchpadDeployments: CollectionConfig = {
  slug: 'launchpad-deployments',
  labels: { singular: 'Deployment', plural: 'Deployments' },
  admin: { group: GROUP, useAsTitle: 'commitMessage', defaultColumns: ['app', 'status', 'kind', 'commitSha', 'trigger', 'createdAt'] },
  access: orgAccess,
  defaultSort: '-createdAt',
  fields: [
    organisation,
    { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', required: true, index: true },
    { type: 'row', fields: [
      { name: 'status', type: 'select', required: true, defaultValue: 'queued', index: true, options: DEPLOYMENT_STATUSES.map((s) => ({ ...s })) },
      { name: 'kind', type: 'select', defaultValue: 'production', options: [{ label: 'Production', value: 'production' }, { label: 'Preview', value: 'preview' }] },
      { name: 'trigger', type: 'select', defaultValue: 'user', options: [{ label: 'You', value: 'user' }, { label: 'Git push', value: 'push' }, { label: 'AI assistant', value: 'ai' }, { label: 'API / AI tool', value: 'api' }, { label: 'Rollback', value: 'rollback' }] },
    ] },
    { type: 'row', fields: [{ name: 'branch', type: 'text' }, { name: 'commitSha', type: 'text' }, { name: 'prNumber', type: 'number' }] },
    { type: 'row', fields: [{ name: 'commitMessage', type: 'text' }, { name: 'commitAuthor', type: 'text' }] },
    { name: 'triggeredBy', type: 'relationship', relationTo: 'customers' },
    { name: 'rollbackOf', type: 'relationship', relationTo: 'launchpad-deployments' },
    providerRef,
    { type: 'row', fields: [{ name: 'startedAt', type: 'date', admin: ts }, { name: 'finishedAt', type: 'date', admin: ts }, { name: 'durationSec', type: 'number', admin: { readOnly: true } }] },
    { name: 'errorSummary', type: 'text', admin: { readOnly: true, description: 'Plain-language reason shown to the customer' } },
    { name: 'errorHint', type: 'text', admin: { readOnly: true } },
  ],
};

export const LaunchpadEnvVars: CollectionConfig = {
  slug: 'launchpad-env-vars',
  labels: { singular: 'Environment variable', plural: 'Environment variables' },
  admin: { group: GROUP, useAsTitle: 'key', defaultColumns: ['key', 'app', 'isBuildTime', 'updatedAt'] },
  access: orgAccess,
  hooks: { afterChange: auditHooks('launchpad-env-vars').afterChange, afterDelete: auditHooks('launchpad-env-vars').afterDelete },
  fields: [
    organisation,
    { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', required: true, index: true },
    { name: 'key', type: 'text', required: true, index: true },
    // Encrypted at rest (lib/crypto). Never returned by the API; read server-side only, never logged, never sent to the AI.
    { name: 'valueEncrypted', type: 'text', access: { read: () => false }, admin: { hidden: true } },
    { name: 'isBuildTime', type: 'checkbox', defaultValue: false, label: 'Available at build time' },
    { name: 'source', type: 'select', defaultValue: 'user', options: [{ label: 'Set by you', value: 'user' }, { label: 'Database', value: 'database' }, { label: 'Launchpad', value: 'system' }] },
    { name: 'updatedBy', type: 'relationship', relationTo: 'customers' },
  ],
};

export const LaunchpadDatabases: CollectionConfig = {
  slug: 'launchpad-databases',
  labels: { singular: 'Database', plural: 'Databases' },
  admin: { group: GROUP, useAsTitle: 'name', defaultColumns: ['name', 'engine', 'organisation', 'status'] },
  access: orgAccess,
  hooks: auditHooks('launchpad-databases'),
  fields: [
    organisation,
    { name: 'project', type: 'relationship', relationTo: 'launchpad-projects', required: true, index: true },
    { type: 'row', fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'engine', type: 'select', required: true, options: [{ label: 'PostgreSQL', value: 'postgresql' }, { label: 'MySQL', value: 'mysql' }, { label: 'Redis', value: 'redis' }] },
      { name: 'status', type: 'select', defaultValue: 'creating', options: [{ label: 'Creating', value: 'creating' }, { label: 'Running', value: 'running' }, { label: 'Stopped', value: 'stopped' }, { label: 'Failed', value: 'failed' }, { label: 'Suspended', value: 'suspended' }] },
    ] },
    { name: 'connectionEncrypted', type: 'text', access: { read: () => false }, admin: { hidden: true } },
    { name: 'linkedApps', type: 'relationship', relationTo: 'launchpad-apps', hasMany: true, admin: { description: 'Apps that get this database’s connection variables' } },
    providerRef,
  ],
};

export const LaunchpadAppDomains: CollectionConfig = {
  slug: 'launchpad-app-domains',
  labels: { singular: 'App domain', plural: 'App domains' },
  admin: { group: GROUP, useAsTitle: 'hostname', defaultColumns: ['hostname', 'app', 'dnsStatus', 'sslStatus', 'verifiedAt'] },
  access: orgAccess,
  hooks: auditHooks('launchpad-app-domains'),
  fields: [
    organisation,
    { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', required: true, index: true },
    // One hostname can only ever be attached to one app on the whole platform (prevents domain hijacking)
    { name: 'hostname', type: 'text', required: true, unique: true, index: true },
    { name: 'domain', type: 'relationship', relationTo: 'domains', admin: { description: 'Set when the domain is registered with RemoteGeeks' } },
    { name: 'verifyToken', type: 'text', admin: { readOnly: true } },
    { type: 'row', fields: [
      { name: 'dnsStatus', type: 'select', defaultValue: 'pending', options: [{ label: 'Waiting for DNS', value: 'pending' }, { label: 'Verified', value: 'ok' }, { label: 'Pointing elsewhere', value: 'wrong' }] },
      { name: 'sslStatus', type: 'select', defaultValue: 'pending', options: [{ label: 'Pending', value: 'pending' }, { label: 'Active', value: 'active' }, { label: 'Error', value: 'error' }] },
    ] },
    { type: 'row', fields: [{ name: 'verifiedAt', type: 'date', admin: ts }, { name: 'lastCheckedAt', type: 'date', admin: ts }, { name: 'nextCheckAt', type: 'date', admin: { ...ts, description: 'Checks back off over time: every minute at first, then every few hours' } }] },
    { name: 'lastCheck', type: 'json', admin: { readOnly: true } },
    { name: 'disabledReason', type: 'text', admin: { readOnly: true } },
  ],
};

export const LaunchpadGithubInstallations: CollectionConfig = {
  slug: 'launchpad-github-installations',
  labels: { singular: 'GitHub connection', plural: 'GitHub connections' },
  admin: { group: GROUP, useAsTitle: 'accountLogin', defaultColumns: ['accountLogin', 'organisation', 'repositorySelection', 'createdAt'] },
  access: orgAccess,
  hooks: auditHooks('launchpad-github-installations'),
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'installationId', type: 'text', required: true, index: true }, { name: 'accountLogin', type: 'text', required: true }, { name: 'accountType', type: 'text' }] },
    { name: 'repositorySelection', type: 'select', defaultValue: 'selected', options: [{ label: 'All repositories', value: 'all' }, { label: 'Selected repositories', value: 'selected' }] },
    { name: 'mock', type: 'checkbox', defaultValue: false, admin: { description: 'Demo connection (no GitHub App configured)' } },
    { name: 'suspendedAt', type: 'date', admin: ts },
  ],
};

export const LaunchpadAiMessages: CollectionConfig = {
  slug: 'launchpad-ai-messages',
  labels: { singular: 'AI message', plural: 'AI assistant messages' },
  admin: { group: GROUP, useAsTitle: 'text', defaultColumns: ['app', 'role', 'text', 'createdAt'] },
  access: orgAccess,
  defaultSort: 'createdAt',
  fields: [
    organisation,
    { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', index: true, admin: { description: 'Empty for “deploy with a prompt” planning' } },
    { name: 'thread', type: 'select', index: true, options: [{ label: 'One app', value: 'app' }, { label: 'Whole account', value: 'account' }, { label: 'Deploy with a prompt', value: 'plan' }], admin: { description: 'Which assistant: empty on older messages (app set = one app, otherwise deploy with a prompt)' } },
    { name: 'role', type: 'select', required: true, options: [{ label: 'Customer', value: 'user' }, { label: 'Assistant', value: 'assistant' }] },
    { name: 'text', type: 'textarea', required: true },
    // Proposed actions: [{ id, tool, input, summary, destructive, status: proposed|applied|dismissed|failed, result, at }]
    { name: 'proposals', type: 'json' },
    { name: 'engine', type: 'text', admin: { readOnly: true, description: 'Model used, or “offline” (built-in troubleshooter)' } },
    { name: 'author', type: 'relationship', relationTo: 'customers' },
  ],
};

export const LaunchpadApiTokens: CollectionConfig = {
  slug: 'launchpad-api-tokens',
  labels: { singular: 'API token', plural: 'API tokens' },
  admin: { group: GROUP, useAsTitle: 'name', defaultColumns: ['name', 'organisation', 'prefix', 'expiresAt', 'lastUsedAt', 'revokedAt'] },
  access: orgAccess,
  hooks: auditHooks('launchpad-api-tokens'),
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'name', type: 'text', required: true }, { name: 'prefix', type: 'text', required: true, admin: { readOnly: true, description: 'First characters, to recognise the token' } }] },
    // Only a SHA-256 hash is stored; the token itself is shown once, when it is created
    { name: 'tokenHash', type: 'text', required: true, unique: true, index: true, access: { read: () => false }, admin: { hidden: true } },
    {
      name: 'scopes', type: 'select', hasMany: true, required: true,
      options: [
        { label: 'Read apps, logs and status', value: 'read' },
        { label: 'Deploy, redeploy and roll back', value: 'deploy' },
        { label: 'Change variables and settings', value: 'configure' },
        { label: 'Add and remove domains', value: 'domains' },
      ],
    },
    { type: 'row', fields: [{ name: 'expiresAt', type: 'date', admin: ts }, { name: 'lastUsedAt', type: 'date', admin: ts }, { name: 'revokedAt', type: 'date', admin: ts }] },
    { name: 'createdBy', type: 'relationship', relationTo: 'customers' },
  ],
};

/** Disk usage per account, reported by the storage agent on each app server (hard XFS project quota). */
export const LaunchpadStorage: CollectionConfig = {
  slug: 'launchpad-storage',
  labels: { singular: 'Account storage', plural: 'Account storage' },
  admin: { group: GROUP, useAsTitle: 'id', defaultColumns: ['organisation', 'usedBytes', 'quotaGb', 'reportedAt'], description: 'Written by the storage agent; the quota comes from the account’s plan.' },
  access: { ...orgAccess, create: staff('admin'), update: staff('admin') },
  fields: [
    { ...organisation, unique: true } as Field,
    { type: 'row', fields: [
      { name: 'quotaGb', type: 'number', admin: { readOnly: true, description: 'Hard limit currently applied on the server' } },
      { name: 'usedBytes', type: 'number', admin: { readOnly: true } },
      { name: 'reportedAt', type: 'date', admin: ts },
    ] },
    { name: 'volumes', type: 'json', admin: { readOnly: true, description: 'Docker volumes counted for this account' } },
    // The key the account's backups are encrypted with. Losing it means losing the backups: never edit or delete it.
    { name: 'backupKeyEncrypted', type: 'text', access: { read: () => false, update: () => false }, admin: { hidden: true } },
  ],
};

/**
 * Backups of an app (its saved folder and its databases), as reported by the backup agent on the app server. The
 * copies themselves are encrypted in cloud storage (ops/launchpad-backup-agent); this is the list customers see.
 */
export const LaunchpadBackups: CollectionConfig = {
  slug: 'launchpad-backups',
  labels: { singular: 'Backup', plural: 'Backups' },
  admin: { group: GROUP, useAsTitle: 'snapshotId', defaultColumns: ['app', 'takenAt', 'kind', 'sizeBytes', 'organisation'] },
  access: { ...orgAccess, create: staff('admin'), update: staff('admin') },
  defaultSort: '-takenAt',
  fields: [
    organisation,
    { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', index: true },
    { type: 'row', fields: [
      { name: 'snapshotId', type: 'text', required: true, index: true, admin: { readOnly: true } },
      { name: 'takenAt', type: 'date', required: true, index: true, admin: ts },
      { name: 'kind', type: 'select', defaultValue: 'scheduled', options: [{ label: 'Scheduled', value: 'scheduled' }, { label: 'Before a restore', value: 'before-restore' }, { label: 'On request', value: 'manual' }] },
    ] },
    { type: 'row', fields: [
      { name: 'sizeBytes', type: 'number', admin: { readOnly: true, description: 'Size of everything in this backup' } },
      { name: 'files', type: 'checkbox', admin: { readOnly: true, description: 'Includes the app’s saved folder' } },
      { name: 'databases', type: 'number', admin: { readOnly: true, description: 'Databases included' } },
    ] },
  ],
};

/** A restore asked for in the portal, carried out by the backup agent. */
export const LaunchpadBackupJobs: CollectionConfig = {
  slug: 'launchpad-backup-jobs',
  labels: { singular: 'Restore', plural: 'Restores' },
  admin: { group: GROUP, useAsTitle: 'id', defaultColumns: ['app', 'status', 'createdAt', 'finishedAt'] },
  access: { ...orgAccess, create: staff('admin'), update: staff('admin') },
  defaultSort: '-createdAt',
  fields: [
    organisation,
    { name: 'app', type: 'relationship', relationTo: 'launchpad-apps', index: true },
    { name: 'backup', type: 'relationship', relationTo: 'launchpad-backups' },
    { type: 'row', fields: [
      { name: 'snapshotId', type: 'text', required: true, admin: { readOnly: true } },
      { name: 'takenAt', type: 'date', admin: { ...ts, description: 'When the backup being restored was made' } },
    ] },
    { type: 'row', fields: [
      { name: 'status', type: 'select', defaultValue: 'queued', index: true, options: [{ label: 'Waiting', value: 'queued' }, { label: 'Restoring', value: 'running' }, { label: 'Done', value: 'done' }, { label: 'Failed', value: 'failed' }] },
      { name: 'startedAt', type: 'date', admin: ts },
      { name: 'finishedAt', type: 'date', admin: ts },
    ] },
    { name: 'error', type: 'text', admin: { readOnly: true } },
    { name: 'requestedBy', type: 'relationship', relationTo: 'customers' },
  ],
};

/**
 * Files uploaded to deploy without GitHub (a zip in the portal, or files sent by an AI tool). The files themselves are
 * our own archive on the media volume (media/launchpad-bundles); this is the record of each version.
 */
export const LaunchpadBundles: CollectionConfig = {
  slug: 'launchpad-bundles',
  labels: { singular: 'Uploaded files', plural: 'Uploaded files' },
  admin: { group: GROUP, useAsTitle: 'label', defaultColumns: ['label', 'organisation', 'app', 'version', 'sizeBytes', 'createdAt'] },
  access: { ...orgAccess, create: () => false, update: () => false },
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'app', type: 'relationship', relationTo: 'launchpad-apps', index: true }, { name: 'version', type: 'number', required: true, defaultValue: 1 }] },
    { name: 'label', type: 'text', admin: { readOnly: true } },
    { type: 'row', fields: [{ name: 'fileCount', type: 'number' }, { name: 'sizeBytes', type: 'number' }, { name: 'via', type: 'select', defaultValue: 'upload', options: [{ label: 'Portal upload', value: 'upload' }, { label: 'AI tool', value: 'ai' }] }] },
    { name: 'sha256', type: 'text', admin: { readOnly: true } },
    // Name of the archive on disk (random, never the customer's file name)
    { name: 'file', type: 'text', required: true, access: { read: () => false }, admin: { hidden: true } },
    { name: 'createdBy', type: 'relationship', relationTo: 'customers' },
  ],
};

/** Apps that registered themselves for "Sign in with RemoteGeeks" to Launchpad's MCP server (OAuth dynamic client registration, e.g. Claude). */
export const LaunchpadOAuthClients: CollectionConfig = {
  slug: 'launchpad-oauth-clients',
  labels: { singular: 'Connector app', plural: 'Connector apps' },
  admin: { group: GROUP, useAsTitle: 'name', defaultColumns: ['name', 'redirectUris', 'createdAt'], description: 'Created automatically when an AI app (e.g. Claude) registers to connect. Customers approve each connection separately.' },
  access: { read: staff('admin', 'support'), create: () => false, update: staff('admin'), delete: staff('admin') },
  fields: [
    { type: 'row', fields: [{ name: 'name', type: 'text', required: true }, { name: 'clientId', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true } }] },
    { name: 'secretHash', type: 'text', access: { read: () => false }, admin: { hidden: true } },
    { name: 'redirectUris', type: 'json', required: true, admin: { readOnly: true } },
    { name: 'clientUri', type: 'text', admin: { readOnly: true } },
    { name: 'registeredFromIp', type: 'text', admin: { readOnly: true } },
  ],
};

/** One customer's approval of a connector app for one account: the sign-in code, then rotating access/refresh tokens. */
export const LaunchpadOAuthGrants: CollectionConfig = {
  slug: 'launchpad-oauth-grants',
  labels: { singular: 'Connected app', plural: 'Connected apps' },
  admin: { group: GROUP, useAsTitle: 'clientName', defaultColumns: ['clientName', 'organisation', 'scopes', 'lastUsedAt', 'revokedAt'] },
  access: { ...orgAccess, create: () => false },
  // Approvals and revocations are audited in lib/launchpad/oauth.ts (token rotation every hour would flood the log)
  fields: [
    organisation,
    { type: 'row', fields: [{ name: 'client', type: 'relationship', relationTo: 'launchpad-oauth-clients', required: true, index: true }, { name: 'clientName', type: 'text', admin: { readOnly: true } }] },
    { name: 'customer', type: 'relationship', relationTo: 'customers', required: true },
    { name: 'scopes', type: 'select', hasMany: true, required: true, options: ['read', 'deploy', 'configure', 'domains'].map((v) => ({ label: v, value: v })) },
    { name: 'resource', type: 'text', required: true, admin: { readOnly: true, description: 'The MCP address the tokens are for' } },
    { name: 'redirectUri', type: 'text', admin: { readOnly: true } },
    // Hashes only (SHA-256). The sign-in code is single use; tokens rotate on every refresh.
    { name: 'codeHash', type: 'text', index: true, access: { read: () => false }, admin: { hidden: true } },
    { name: 'codeChallenge', type: 'text', access: { read: () => false }, admin: { hidden: true } },
    { name: 'codeExpiresAt', type: 'date', admin: { hidden: true } },
    { name: 'accessHash', type: 'text', index: true, access: { read: () => false }, admin: { hidden: true } },
    { name: 'accessExpiresAt', type: 'date', admin: ts },
    { name: 'refreshHash', type: 'text', index: true, access: { read: () => false }, admin: { hidden: true } },
    { name: 'previousRefreshHash', type: 'text', index: true, access: { read: () => false }, admin: { hidden: true } },
    { name: 'rotatedAt', type: 'date', admin: { hidden: true } },
    { name: 'refreshExpiresAt', type: 'date', admin: ts },
    { type: 'row', fields: [{ name: 'approvedAt', type: 'date', admin: ts }, { name: 'lastUsedAt', type: 'date', admin: ts }, { name: 'revokedAt', type: 'date', admin: ts }] },
  ],
};

export const launchpadCollections = [LaunchpadProjects, LaunchpadApps, LaunchpadDeployments, LaunchpadEnvVars, LaunchpadDatabases, LaunchpadAppDomains, LaunchpadGithubInstallations, LaunchpadAiMessages, LaunchpadApiTokens, LaunchpadOAuthClients, LaunchpadOAuthGrants, LaunchpadBundles, LaunchpadStorage, LaunchpadBackups, LaunchpadBackupJobs];
