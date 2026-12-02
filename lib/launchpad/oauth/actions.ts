'use server';

import { revalidatePath } from 'next/cache';
import { requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { checkAuthorize, OAuthError, OAUTH_SCOPES, withParams, type AuthorizeParams, type OAuthScope } from './core';
import { createAuthorization, disconnectApp, findClient } from './store';

type Out = { ok: true; url: string } | { ok: false; error: string };
const KEYS = ['response_type', 'client_id', 'redirect_uri', 'state', 'scope', 'code_challenge', 'code_challenge_method', 'resource'] as const;
const paramsOf = (query: string): AuthorizeParams => {
  const q = new URLSearchParams(query);
  return Object.fromEntries(KEYS.filter((k) => q.has(k)).map((k) => [k, q.get(k)!]));
};

/** The customer chose Allow on the consent screen: make a sign-in code and send them back to the app. */
export async function approveConnection(query: string, organisationId: number, chosen: string[]): Promise<Out> {
  try {
    const ctx = await requirePanel();
    const origin = await currentOrigin();
    const p = paramsOf(query);
    const check = checkAuthorize(p, await findClient(p.client_id), origin);
    if (!check.ok) return 'redirect' in check ? { ok: true, url: check.redirect } : { ok: false, error: check.show };
    const membership = ctx.organisations.find((o) => o.organisation.id === organisationId && (o.role === 'owner' || o.role === 'developer'));
    if (!membership) return { ok: false, error: 'Only owners and developers of that account can connect apps to it.' };
    const scopes = check.scopes.filter((s) => s === 'read' || chosen.includes(s)) as OAuthScope[];
    if (!scopes.every((s) => (OAUTH_SCOPES as readonly string[]).includes(s))) return { ok: false, error: 'Unknown permission.' };
    const code = await createAuthorization({ clientId: p.client_id!, customerId: ctx.customer.id, organisationId, scopes, redirectUri: check.redirectUri, codeChallenge: check.codeChallenge, resource: check.resource });
    return { ok: true, url: withParams(check.redirectUri, { code, state: check.state, iss: origin }) };
  } catch (err) {
    if (err instanceof OAuthError) return { ok: false, error: err.message };
    console.error('[launchpad] oauth approve failed', err);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}

/** Cancel: tell the app the customer said no. */
export async function denyConnection(query: string): Promise<Out> {
  await requirePanel();
  const origin = await currentOrigin();
  const p = paramsOf(query);
  const check = checkAuthorize(p, await findClient(p.client_id), origin);
  if (!check.ok) return 'redirect' in check ? { ok: true, url: check.redirect } : { ok: true, url: '/panel/launchpad/ai-tools' };
  return { ok: true, url: withParams(check.redirectUri, { error: 'access_denied', error_description: 'The user didn’t allow the connection.', state: check.state, iss: origin }) };
}

/** "Disconnect" on the AI tools page. */
export async function disconnectConnectedApp(id: number): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const ctx = await requirePanel();
    if (ctx.role !== 'owner' && ctx.role !== 'developer') return { ok: false, error: 'Only account owners and developers can disconnect apps.' };
    await disconnectApp(ctx.organisation.id, ctx.customer.id, id);
    revalidatePath('/panel/launchpad/ai-tools');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof OAuthError ? err.message : 'Something went wrong. Please try again.' };
  }
}
