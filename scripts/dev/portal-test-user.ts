/**
 * Local development only: creates (or reuses) a verified test customer for checking the portal,
 * and writes a session token to the file given as the first argument.
 *   npx tsx --env-file=.env scripts/dev/portal-test-user.ts /path/to/token.txt
 */
import crypto from 'crypto';
import fs from 'fs';
import { getPayload } from 'payload';
import config from '@payload-config';

if (process.env.NODE_ENV === 'production') throw new Error('Development only');
const out = process.argv[2];
if (!out) throw new Error('Pass a file path for the token');

const payload = await getPayload({ config });
const email = 'portal-test@remotegeeks.test';
const password = crypto.randomBytes(18).toString('base64url');
const found = await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, overrideAccess: true });
let customer = found.docs[0];
if (!customer) {
  customer = await payload.create({ collection: 'customers', overrideAccess: true, data: { name: 'Portal Tester', email, password, _verified: true } as never });
  const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: 'Tester Studio', billingEmail: email } });
  await payload.create({ collection: 'memberships', overrideAccess: true, data: { customer: customer.id, organisation: org.id, role: 'owner' } });
} else {
  await payload.update({ collection: 'customers', id: customer.id, overrideAccess: true, data: { password } as never });
}
const { token } = await payload.login({ collection: 'customers', data: { email, password } });
fs.writeFileSync(out, token ?? '', { mode: 0o600 });
payload.logger.info(`Test customer ready: ${email}`);
process.exit(0);
