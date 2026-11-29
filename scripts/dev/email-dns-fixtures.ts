/**
 * Local development only: email services for a test customer, one per DNS hosting scenario.
 *   npx tsx --env-file=.env scripts/dev/email-dns-fixtures.ts customer@example.test
 */
import { getPayload } from 'payload';
import config from '@payload-config';

if (process.env.NODE_ENV === 'production') throw new Error('Development only');
const email = process.argv[2];
if (!email) throw new Error('Pass the test customer email');
const payload = await getPayload({ config });
const s = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
console.log('supplier mode:', s.mode, 'ALLOW_MOCK_SUPPLIER', process.env.ALLOW_MOCK_SUPPLIER);
const { docs: cust } = await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, overrideAccess: true });
const { docs: mem } = await payload.find({ collection: 'memberships', where: { customer: { equals: cust[0].id } }, limit: 1, depth: 0, overrideAccess: true });
const org = mem[0].organisation as number;
const { docs: plans } = await payload.find({ collection: 'email-plans', where: { enabled: { equals: true } }, limit: 1, overrideAccess: true });

// A: registered here on RemoteGeeks DNS (mock zone) · B: Cloudflare (example.com) · C: Route 53 (canva.com), Namecheap (namecheap.com)
// D: registered here but DNS really on Cloudflare (discord.com)
const fixtures = [
  { domain: 'scenario-a.test', registered: 'supplier' },
  { domain: 'scenario-auto.test', registered: 'supplier' }, // left alone: the worker should set it up by itself
  { domain: 'example.com' },
  { domain: 'canva.com' },
  { domain: 'namecheap.com' },
  { domain: 'discord.com', registered: 'supplier' },
] as const;
for (const f of fixtures) {
  if ('registered' in f) {
    const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: f.domain } }, limit: 1, overrideAccess: true });
    if (!docs[0]) await payload.create({ collection: 'domains', overrideAccess: true, context: { skipAudit: true }, data: { name: f.domain, organisation: org, status: 'active', dnsMode: f.registered, supplierOrderId: `mock-dom-${f.domain}` } as never });
  }
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: 'email' }, domain: { equals: f.domain }, organisation: { equals: org } }, limit: 1, overrideAccess: true });
  if (!docs[0]) await payload.create({ collection: 'services', overrideAccess: true, context: { skipAudit: true }, data: { label: f.domain, organisation: org, product: 'email', status: 'active', interval: 'month', domain: f.domain, emailPlan: plans[0]?.id, quantity: 1, supplierOrderId: `mock-mail-${f.domain}`, activatedAt: new Date().toISOString() } as never });
  console.log('ready:', f.domain);
}
process.exit(0);
