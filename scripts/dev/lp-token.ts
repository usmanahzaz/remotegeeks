/** Dev only: creates a Launchpad API token for the owner of a local app and writes it to a file (never printed). Run: npx tsx --env-file=.env scripts/dev/lp-token.ts <app-ref> <out-file> */
if (process.env.NODE_ENV === 'production') throw new Error('Dev fixture only');
import fs from 'fs';
import { getPayload } from 'payload';
import config from '../../payload.config';
import { createToken } from '../../lib/launchpad/tokens';
const [ref, out] = process.argv.slice(2);
const payload = await getPayload({ config });
const { docs } = await payload.find({ collection: 'launchpad-apps', where: { ref: { equals: ref } }, limit: 1, depth: 0, overrideAccess: true });
const app = docs[0];
if (!app) throw new Error(`no app ${ref}`);
const org = typeof app.organisation === 'object' ? app.organisation.id : app.organisation;
const customer = typeof app.createdBy === 'object' && app.createdBy ? app.createdBy.id : (app.createdBy as number);
const { token } = await createToken(org, customer, 'Local API test', ['read', 'deploy', 'configure', 'domains'], 7);
fs.writeFileSync(out, token, { mode: 0o600 });
console.log('token written');
process.exit(0);
