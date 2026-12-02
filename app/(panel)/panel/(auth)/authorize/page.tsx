import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { checkAuthorize, type AuthorizeParams } from '@/lib/launchpad/oauth/core';
import { findClient } from '@/lib/launchpad/oauth/store';
import { OAuthConsent } from '@/components/launchpad/OAuthConsent';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Connect an app · RemoteGeeks', robots: { index: false } };

const KEYS = ['response_type', 'client_id', 'redirect_uri', 'state', 'scope', 'code_challenge', 'code_challenge_method', 'resource'] as const;

/** Consent screen for "Sign in with RemoteGeeks" (OAuth authorization endpoint, see lib/launchpad/oauth/core.ts). */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params: AuthorizeParams = Object.fromEntries(KEYS.filter((k) => typeof sp[k] === 'string').map((k) => [k, sp[k] as string]));
  const ctx = await requirePanel(); // signs the customer in first, then comes back here
  const origin = await currentOrigin();
  const client = await findClient(params.client_id);
  const check = checkAuthorize(params, client, origin);
  if (!check.ok && 'redirect' in check) redirect(check.redirect);
  if (!check.ok || !client) {
    return (
      <>
        <h1 className={s.authTitle}>Can’t connect this app</h1>
        <p className={s.authLead}>{check.ok ? 'Unknown app.' : check.show}</p>
        <p className={s.authFoot}><Link href="/panel/launchpad/ai-tools" className="link-inline">Go to AI tools</Link></p>
      </>
    );
  }
  const accounts = ctx.organisations.filter((o) => o.role === 'owner' || o.role === 'developer').map((o) => ({ id: o.organisation.id, name: o.organisation.name }));
  if (!accounts.length) {
    return (
      <>
        <h1 className={s.authTitle}>Can’t connect this app</h1>
        <p className={s.authLead}>Only account owners and developers can connect apps to Launchpad. Ask an owner to make you a developer.</p>
      </>
    );
  }
  const query = new URLSearchParams(params as Record<string, string>).toString();
  return <OAuthConsent appName={client.name} returnHost={new URL(check.redirectUri).host} accounts={accounts} scopes={check.scopes} query={query} email={ctx.customer.email} />;
}
