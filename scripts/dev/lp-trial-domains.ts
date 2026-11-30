/** Dev only: toggle custom domains on the trial allowance locally. Run: npx tsx --env-file=.env scripts/dev/lp-trial-domains.ts on|off */
if (process.env.NODE_ENV === 'production') throw new Error('Dev fixture only');
import { getPayload } from 'payload';
import config from '../../payload.config';
const payload = await getPayload({ config });
const s = await payload.findGlobal({ slug: 'launchpad-settings', overrideAccess: true });
await payload.updateGlobal({ slug: 'launchpad-settings', overrideAccess: true, data: { trial: { ...s.trial, customDomains: process.argv[2] !== 'off' } } });
console.log('trial custom domains', process.argv[2] !== 'off' ? 'on' : 'off');
process.exit(0);
