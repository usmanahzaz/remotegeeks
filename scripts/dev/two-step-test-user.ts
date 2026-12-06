/**
 * Local development only: a verified test customer with two-step sign-in off, for checking the two-step screens.
 * Sets a new random password and writes it to the file given as the first argument (never printed).
 *   npx tsx --env-file=.env scripts/dev/two-step-test-user.ts /path/to/password.txt
 */
import crypto from 'crypto';
import fs from 'fs';
import { getPayload } from 'payload';
import config from '@payload-config';

if (process.env.NODE_ENV === 'production') throw new Error('Development only');
const out = process.argv[2];
if (!out) throw new Error("Pass a file path for the password");
const payload = await getPayload({ config });
const email = 'two-step-test@remotegeeks.test';
const password = crypto.randomBytes(18).toString('base64url');
const found = await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, overrideAccess: true });
let customer = found.docs[0];
if (!customer) {
  customer = await payload.create({ collection: 'customers', overrideAccess: true, data: { name: 'Two Step Tester', email, password, _verified: true } as never, context: { skipAudit: true } });
  const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: 'Two Step Studio', billingEmail: email } });
  await payload.create({ collection: 'memberships', overrideAccess: true, data: { customer: customer.id, organisation: org.id, role: 'owner' } });
} else {
  await payload.update({ collection: 'customers', id: customer.id, overrideAccess: true, data: { password, twoFactorMethod: 'off', loginAttempts: 0, lockUntil: null } as never });
  await payload.db.updateOne({ collection: 'customers', id: customer.id, data: { twoFactor: null, twoFactorMethod: 'off' }, returning: false });
}
fs.writeFileSync(out, password, { mode: 0o600 });
payload.logger.info(`Test customer ready: ${email} (id ${customer.id})`);
process.exit(0);
