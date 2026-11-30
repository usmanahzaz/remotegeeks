/**
 * Local development only: a clean demo account ("Kitefield") with a few Launchpad apps on the simulated
 * engine, used to take product screenshots for the /launchpad page. Writes a session token to the file
 * given as the first argument (never printed).
 *   npx tsx --conditions=react-server --env-file=.env scripts/dev/launchpad-demo.ts /path/to/token.txt
 */
import crypto from 'crypto';
import fs from 'fs';
import { getPayload } from 'payload';
import config from '@payload-config';
import { createApp } from '@/lib/launchpad/service';

if (process.env.NODE_ENV === 'production') throw new Error('Development only');
const out = process.argv[2];
if (!out) throw new Error('Pass a file path for the token');
const payload = await getPayload({ config });

// Demo customer + organisation
const email = 'demo@kitefield.test';
const password = crypto.randomBytes(18).toString('base64url');
let customer = (await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, overrideAccess: true })).docs[0];
let orgId: number;
if (!customer) {
  customer = await payload.create({ collection: 'customers', overrideAccess: true, data: { name: 'Sam Rivera', email, password, _verified: true } as never });
  const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: 'Kitefield', billingEmail: email } });
  await payload.create({ collection: 'memberships', overrideAccess: true, data: { customer: customer.id, organisation: org.id, role: 'owner' } });
  orgId = org.id;
} else {
  await payload.update({ collection: 'customers', id: customer.id, overrideAccess: true, data: { password } as never });
  const m = (await payload.find({ collection: 'memberships', where: { customer: { equals: customer.id } }, limit: 1, depth: 0, overrideAccess: true })).docs[0];
  orgId = typeof m.organisation === 'object' ? m.organisation.id : m.organisation;
}

// The demo account is on the Pro plan (local data only), so screenshots show a paid account
const pro = (await payload.find({ collection: 'plans', where: { slug: { equals: 'launchpad-pro' } }, limit: 1, overrideAccess: true })).docs[0];
const hasService = await payload.count({ collection: 'services', where: { and: [{ organisation: { equals: orgId } }, { product: { equals: 'launchpad' } }] }, overrideAccess: true });
if (pro && !hasService.totalDocs) {
  await payload.create({ collection: 'services', overrideAccess: true, context: { skipStripeSync: true }, data: { label: 'Launchpad', organisation: orgId, plan: pro.id, product: 'launchpad', status: 'active', interval: 'month' } as never });
}

// Enough room on the local trial for a few apps
const s = await payload.findGlobal({ slug: 'launchpad-settings', overrideAccess: true });
await payload.updateGlobal({ slug: 'launchpad-settings', overrideAccess: true, data: { trialEnabled: true, trial: { ...s.trial, maxApps: 10, maxDatabases: 5, customDomains: true } } });

// --reset: remove the demo account's Launchpad data first (local database only)
if (process.argv.includes('--reset')) {
  for (const collection of ['launchpad-deployments', 'launchpad-env-vars', 'launchpad-ai-messages', 'launchpad-apps', 'launchpad-projects', 'launchpad-github-installations'] as const) {
    await payload.delete({ collection, where: { organisation: { equals: orgId } }, overrideAccess: true });
  }
}

const existing = await payload.count({ collection: 'launchpad-apps', where: { organisation: { equals: orgId } }, overrideAccess: true });
if (!existing.totalDocs) {
  const inst = await payload.create({ collection: 'launchpad-github-installations', overrideAccess: true, data: { organisation: orgId, installationId: `demo-${orgId}`, accountLogin: 'kitefield', accountType: 'Organization', repositorySelection: 'all', mock: true } });
  const actor = { customerId: customer.id, via: 'user' as const };
  const node = { packageManager: 'npm', runtimeVersion: '20' };
  const store = await createApp({
    organisationId: orgId, projectName: 'Kitefield', name: 'storefront',
    source: { kind: 'github', repo: 'kitefield/store', branch: 'main', installationId: inst.id },
    build: { framework: 'Next.js', buildPack: 'nixpacks', ...node, installCommand: 'npm ci', buildCommand: 'npm run build', startCommand: 'npm start', rootDirectory: '/' },
    port: 3000, healthCheckPath: '/', env: [{ key: 'NODE_ENV', value: 'production' }, { key: 'STRIPE_SECRET_KEY', value: 'demo-not-a-real-key' }],
    commit: { sha: 'a41f9c2', message: 'Add checkout page', author: 'sam' },
  }, actor);
  const projectId = typeof store.app.project === 'object' ? store.app.project.id : store.app.project;
  await createApp({
    organisationId: orgId, projectId, name: 'api',
    source: { kind: 'github', repo: 'kitefield/express-api', branch: 'main', installationId: inst.id },
    build: { framework: 'Express', buildPack: 'nixpacks', ...node, installCommand: 'npm ci', startCommand: 'node server.js', rootDirectory: '/' },
    port: 8080, healthCheckPath: '/health', env: [{ key: 'DATABASE_URL', value: 'postgres://demo' }],
    commit: { sha: 'e19b7c0', message: 'Add search endpoint', author: 'ana' },
  }, actor);
  await createApp({
    organisationId: orgId, projectId, name: 'payments',
    source: { kind: 'github', repo: 'kitefield/payments', branch: 'main', installationId: inst.id },
    build: { framework: 'Next.js', buildPack: 'nixpacks', ...node, installCommand: 'npm ci', buildCommand: 'npm run build', startCommand: 'npm start', rootDirectory: '/' },
    port: 3000, healthCheckPath: '/', env: [],
    commit: { sha: 'dead0b1', message: 'Add payments', author: 'sam' },
  }, actor);
  await createApp({
    organisationId: orgId, projectName: 'Analytics', name: 'dashboard',
    source: { kind: 'github', repo: 'kitefield/flask-dashboard', branch: 'main', installationId: inst.id },
    build: { framework: 'Flask', buildPack: 'nixpacks', packageManager: 'pip', runtimeVersion: '3.12', startCommand: 'python app.py', rootDirectory: '/' },
    port: 5001, healthCheckPath: '/', env: [],
    commit: { sha: 'f00d1e5', message: 'Charts for weekly sales', author: 'ria' },
  }, actor);
}

const { token } = await payload.login({ collection: 'customers', data: { email, password } });
fs.writeFileSync(out, token ?? '', { mode: 0o600 });
payload.logger.info(`Demo account ready: ${email} (org ${orgId})`);
process.exit(0);
