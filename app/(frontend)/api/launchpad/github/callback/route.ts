import { getPayloadClient } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { audit } from '@/cms/audit';
import { customerOrgs, idOf } from '@/lib/launchpad/route-auth';
import { githubApp } from '@/lib/launchpad/github';
import { exchangeOAuthCode, githubAppConfig, installUrl, isOwnOrigin, stateSecret, userInstallationIds, userMayLinkInstallation, verifyState } from '@/lib/launchpad/github/app';

export const dynamic = 'force-dynamic';

/**
 * Where GitHub sends the customer after signing in with GitHub, or installing (or changing) the Launchpad GitHub App.
 * GitHub App settings: Callback URL = this route, "Request user authorization (OAuth) during installation" on.
 *
 * GitHub always returns to the one address in the app settings (portal.…). The customer may have started on another of
 * our addresses, where their sign-in lives, so the round trip first hops back there (the address is inside our signed
 * `state`, so it can't be pointed anywhere else).
 *
 * Checks, in order: signed-in customer, our signed `state` (same customer, same account, not expired),
 * owner/developer role, and, through the customer's own GitHub sign-in, which installations their GitHub account really
 * can access. Only those are linked to the account.
 *   - with `installation_id` (just installed or changed): that installation
 *   - without (GitHub sign-in from "Connect GitHub"): every install they can access; none yet → on to the install page
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = await currentOrigin();
  const back = (status: string, installation?: number) =>
    Response.redirect(`${origin}/panel/launchpad?new=github&github=${status}${installation ? `&installation=${installation}` : ''}`, 303);

  const cfg = githubAppConfig();
  const app = githubApp();
  if (!cfg || !app) return back('error');

  const rawState = url.searchParams.get('state') ?? '';
  const state = verifyState(stateSecret(), rawState);
  if (state?.origin && state.origin !== origin && isOwnOrigin(state.origin)) return Response.redirect(`${state.origin}${url.pathname}${url.search}`, 303);

  const who = await customerOrgs();
  if (!who) return Response.redirect(`${origin}/panel/login?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`, 303);

  if (!state || state.customerId !== who.customerId || !who.orgIds.includes(state.organisationId)) return back('expired');

  const payload = await getPayloadClient();
  const membership = await payload.find({ collection: 'memberships', where: { and: [{ customer: { equals: who.customerId } }, { organisation: { equals: state.organisationId } }, { role: { in: ['owner', 'developer'] } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!membership.docs[0]) return back('denied');

  // An organisation owner on GitHub has to approve the request first; nothing to link yet
  if (url.searchParams.get('setup_action') === 'request') return back('requested');

  const installationParam = url.searchParams.get('installation_id');
  const code = url.searchParams.get('code') ?? '';
  if ((installationParam !== null && !/^\d{1,20}$/.test(installationParam)) || !code) return back('error');

  try {
    const userToken = await exchangeOAuthCode(cfg, code);
    const accessible = userToken ? await userInstallationIds(userToken) : null;
    if (!accessible) return back('error');

    let ids: string[];
    if (installationParam) {
      if (!accessible.includes(installationParam)) {
        await audit(payload, { action: 'launchpad.github_link_refused', actorType: 'customer', actorId: String(who.customerId), entity: 'organisations', entityId: String(state.organisationId), meta: { installationId: installationParam } });
        return back('denied');
      }
      ids = [installationParam];
    } else {
      // Not installed on any of their GitHub accounts yet: continue to GitHub's install page (same state, same round trip)
      if (!accessible.length) return Response.redirect(installUrl(cfg.slug!, rawState), 303);
      ids = accessible;
    }

    let first: number | undefined;
    for (const installationId of ids) {
      const inst = await app.getInstallation(installationId);
      if (!inst?.account) continue;
      // Only someone who can already read every repository the installation covers may link it to an account
      if (!(await userMayLinkInstallation(userToken!, { id: installationId, account: inst.account }, () => app.listRepos(installationId)))) {
        await audit(payload, { action: 'launchpad.github_link_refused', actorType: 'customer', actorId: String(who.customerId), entity: 'organisations', entityId: String(state.organisationId), meta: { installationId, account: inst.account.login, reason: 'cannot read every repository of the installation' } });
        if (installationParam) return back('denied');
        continue;
      }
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
      await audit(payload, { action: 'launchpad.github_connected', actorType: 'customer', actorId: String(who.customerId), entity: 'launchpad-github-installations', entityId: String(rec.id), meta: { account: inst.account.login, selection: inst.repository_selection, organisation: idOf(rec.organisation), via: installationParam ? 'install' : 'sign-in' } });
      first ??= rec.id;
    }
    return first ? back('connected', first) : back('error');
  } catch (err) {
    console.error('[launchpad] GitHub callback failed', err instanceof Error ? err.message : err);
    return back('error');
  }
}
