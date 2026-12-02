import 'server-only';
import { redirect } from 'next/navigation';
import { getEntitlements, type Entitlements } from './entitlements';

/**
 * Launchpad needs a paid plan before anything can be deployed. An account with no plan (and no trial allowance) is
 * sent to the plans; everything behind this call can assume there is an allowance to deploy into.
 * Accounts whose plan ended or is unpaid keep access to their apps (the billing banner explains), so they pass.
 */
export async function requirePlan(organisationId: number): Promise<Entitlements> {
  const ent = await getEntitlements(organisationId);
  if (ent.source === 'none') redirect('/panel/launchpad/plans?need=1');
  return ent;
}
