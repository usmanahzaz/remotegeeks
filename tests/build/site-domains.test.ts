/**
 * Own domains on Geekie sites follow the Geekie plan, not the Launchpad plan: a Launchpad plan or billing change leaves
 * them alone, and a Geekie plan change switches only them. Against the local database; the domains aren't verified, so
 * nothing is sent to a server. Cleans up after itself.
 * Run: npm run test:build (needs the local database).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { getPayload } from 'payload';
import config from '@payload-config';
import { setBuildSiteDomainsEnabled, setDomainsEnabled } from '@/lib/launchpad/domains';
import { BUILD_SITE } from '@/lib/launchpad/build-sites';

const payload = await getPayload({ config });
const tag = `t${Date.now()}`;
const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: `Site domains ${tag}` } as never });
const project = await payload.create({ collection: 'launchpad-projects', overrideAccess: true, data: { organisation: org.id, name: 'Test', slug: `test-${tag}` } as never });
const app = (ref: string, template?: string) => payload.create({ collection: 'launchpad-apps', overrideAccess: true, data: { organisation: org.id, project: project.id, name: ref, ref: `${ref}-${tag}`, status: 'created', source: template ? { kind: 'upload', template } : { kind: 'github' } } as never });
const geekie = await app('geekie', BUILD_SITE);
const other = await app('other');
const domain = (a: { id: number }, host: string) => payload.create({ collection: 'launchpad-app-domains', overrideAccess: true, data: { organisation: org.id, app: a.id, hostname: `${host}-${tag}.example.com`, verifyToken: 'x', dnsStatus: 'pending', sslStatus: 'pending' } as never });
const onGeekie = await domain(geekie, 'site');
const onOther = await domain(other, 'app');
const reason = async (id: number) => (await payload.findByID({ collection: 'launchpad-app-domains', id, overrideAccess: true })).disabledReason ?? null;

after(async () => {
  await payload.delete({ collection: 'launchpad-app-domains', where: { organisation: { equals: org.id } }, overrideAccess: true });
  await payload.delete({ collection: 'launchpad-apps', where: { organisation: { equals: org.id } }, overrideAccess: true });
  await payload.delete({ collection: 'launchpad-projects', id: project.id, overrideAccess: true });
  await payload.delete({ collection: 'organisations', id: org.id, overrideAccess: true }).catch(() => undefined);
  process.exit(0);
});

test('a Launchpad plan change leaves domains on Geekie sites alone', async () => {
  await setDomainsEnabled(payload, org.id, false, 'Not included in your plan');
  assert.equal(await reason(onOther.id), 'Not included in your plan');
  assert.equal(await reason(onGeekie.id), null);
  await setDomainsEnabled(payload, org.id, true, 'Not included in your plan');
  assert.equal(await reason(onOther.id), null);
});

test('a Geekie plan change switches only domains on Geekie sites', async () => {
  await setBuildSiteDomainsEnabled(payload, org.id, false, 'Not included in your Geekie plan');
  assert.equal(await reason(onGeekie.id), 'Not included in your Geekie plan');
  assert.equal(await reason(onOther.id), null);
  await setBuildSiteDomainsEnabled(payload, org.id, true, 'Not included in your Geekie plan');
  assert.equal(await reason(onGeekie.id), null);
});
