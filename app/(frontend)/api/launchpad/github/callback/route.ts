import { getPayloadClient } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { audit } from '@/cms/audit';
import { customerOrgs, idOf } from '@/lib/launchpad/route-auth';
import { githubApp } from '@/lib/launchpad/github';
import { exchangeOAuthCode, githubAppConfig, stateSecret, userCanAccessInstallation, verifyState } from '@/lib/launchpad/github/app';

export const dynamic = 'force-dynamic';

/**
 * Where GitHub sends the customer after installing (or changing) the Launchpad GitHub App.
 * GitHub App settings: Callback URL = this route, "Request user authorization (OAuth) during installation" on.
 *
 * Checks, in order: signed-in customer, our signed `state` (same customer, same account, not expired),
 * owner/developer role, and, through the customer's own GitHub sign-in, that their GitHub account really
 * can access `installation_id`. Only then is the installation linked to the account.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = await currentOrigin();
  const back = (status: string, installation?: number) =>
    Response.redirect(`${origin}/panel/launchpad/new/github?github=${status}${installation ? `&installation=${installation}` : ''}`, 303);

  const who = await customerOrgs();
  if (!who) return Response.redirect(`${origin}/panel/login?next=${encodeURIComponent(`/api/launchpad/github/callback${url.search}`)}`, 303);

  const cfg = githubAppConfig();
  const app = githubApp();
  if (!cfg || !app) return back('error');

  const state = verifyState(stateSecret(), url.searchParams.get('state') ?? '');
  if (!state || state.customerId !== who.customerId || !who.orgIds.includes(state.organisationId)) return back('expired');

  const payload = await getPayloadClient();
  const membership = await payload.find({ collection: 'memberships', where: { and: [{ customer: { equals: who.customerId } }, { organisation: { equals: state.organisationId } }, { role: { in: ['owner', 'developer'] } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!membership.docs[0]) return back('denied');

  // An organisation owner on GitHub has to approve the request first; nothing to link yet
  if (url.searchParams.get('setup_action') === 'request') return back('requested');

  const installationId = url.searchParams.get('installation_id') ?? '';
  const code = url.searchParams.get('code') ?? '';
  if (!/^\d{1,20}$/.test(installationId) || !code) return back('error');

  try {
    const userToken = await exchangeOAuthCode(cfg, code);
    if (!userToken || !(await userCanAccessInstallation(userToken, installationId))) {
      await audit(payload, { action: 'launchpad.github_link_refused', actorType: 'customer', actorId: String(who.customerId), entity: 'organisations', entityId: String(state.organisationId), meta: { installationId } });
      return back('denied');
    }
    const inst = await app.getInstallation(installationId);
    if (!inst?.account) return back('error');

    const data = {
      organisation: state.organisationId,
      installationId,
      accountLogin: inst.account.login,
      accountType: inst.account.type,
      repositorySelection: inst.repository_selection,
      mock: false,
      suspendedAt: inst.suspended_at ?? null,
    };
    const existing = await payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: state.organisationId } }, { installationId: { equals: installationId } }] }, limit: 1, depth: 0, overrideAccess: true });
    const rec = existing.docs[0]
      ? await payload.update({ collection: 'launchpad-github-installations', id: existing.docs[0].id, overrideAccess: true, data })
      : await payload.create({ collection: 'launchpad-github-installations', overrideAccess: true, data });
    await audit(payload, { action: 'launchpad.github_connected', actorType: 'customer', actorId: String(who.customerId), entity: 'launchpad-github-installations', entityId: String(rec.id), meta: { account: inst.account.login, selection: inst.repository_selection, organisation: idOf(rec.organisation) } });
    return back('connected', rec.id);
  } catch (err) {
    console.error('[launchpad] GitHub callback failed', err instanceof Error ? err.message : err);
    return back('error');
  }
}
