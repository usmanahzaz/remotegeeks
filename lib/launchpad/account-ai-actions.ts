'use server';

import { revalidatePath } from 'next/cache';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { ProviderError } from './provider';
import { getEntitlements } from './entitlements';
import { aiUsage } from './ai-actions';
import { askAccountAssistant } from './ai/account-assistant';
import { applyProposal, type Proposal } from './ai/tools';
import { applyRefusal, markSpoken, withSpokenNote } from './ai/confirm-policy';
import type { Turn } from './ai/assistant';

/**
 * The account assistant (Launchpad → Assistant). The account always comes from the signed-in session, never from
 * the request. Asking counts against the plan's monthly assistant requests, like the per-app assistant.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const MANAGE = ['owner', 'developer'];
const PATH = '/panel/launchpad/assistant';

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof ProviderError) return { ok: false, error: err.userMessage };
  console.error('[launchpad] account assistant action failed', err);
  return { ok: false, error: 'Something went wrong on our side. Please try again in a moment.' };
}

async function ctx() {
  const c = await requirePanel();
  if (!MANAGE.includes(c.role)) throw new ProviderError('Only account owners and developers can use the assistant.');
  return { ...c, payload: await getPayloadClient() };
}

/** `spoken`: the question came from the microphone. Its suggestions then always need the card's second confirmation. */
export async function askAccountAI(question: string, opts: { spoken?: boolean } = {}): Promise<Result> {
  try {
    const q = question.trim().slice(0, 2000);
    if (!q) return { ok: false, error: 'Type a question first.' };
    const { organisation, customer, payload } = await ctx();
    if (!(await allowed('lpedit', `ai:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const ent = await getEntitlements(organisation.id);
    if (ent.state === 'suspended') return { ok: false, error: 'The assistant is paused while your Launchpad account is suspended for billing.' };
    if (ent.aiRequestsPerMonth <= 0) return { ok: false, error: 'The assistant comes with every Launchpad plan. Pick a plan to start using it.' };
    if ((await aiUsage(organisation.id)) >= ent.aiRequestsPerMonth) return { ok: false, error: `You’ve used this month’s ${ent.aiRequestsPerMonth} assistant requests. They reset on the 1st, or upgrade for more.` };

    const prev = await payload.find({ collection: 'launchpad-ai-messages', where: { and: [{ organisation: { equals: organisation.id } }, { thread: { equals: 'account' } }] }, sort: '-createdAt', limit: 12, depth: 0, overrideAccess: true });
    const turns: Turn[] = prev.docs.reverse().map((m) => ({ role: m.role, text: m.text, proposals: (m.proposals as Proposal[] | null) ?? null }));
    await payload.create({ collection: 'launchpad-ai-messages', overrideAccess: true, data: { organisation: organisation.id, thread: 'account', role: 'user', text: q, author: customer.id } });
    const answer = await askAccountAssistant(organisation.id, customer.id, opts.spoken ? withSpokenNote(q) : q, turns);
    await payload.create({ collection: 'launchpad-ai-messages', overrideAccess: true, data: { organisation: organisation.id, thread: 'account', role: 'assistant', text: answer.text.slice(0, 20_000), proposals: markSpoken(answer.proposals, opts.spoken === true), engine: answer.engine } });
    revalidatePath(PATH);
    return { ok: true };
  } catch (err) { return fail(err); }
}

async function findProposal(messageId: number, proposalId: string) {
  const c = await ctx();
  const msg = await c.payload.findByID({ collection: 'launchpad-ai-messages', id: messageId, depth: 0, overrideAccess: true }).catch(() => null);
  const msgOrg = msg ? (typeof msg.organisation === 'object' && msg.organisation ? msg.organisation.id : msg.organisation) : null;
  if (!msg || msgOrg !== c.organisation.id || msg.thread !== 'account' || msg.role !== 'assistant') throw new ProviderError('That suggestion isn’t available any more.');
  const proposals = ((msg.proposals as Proposal[] | null) ?? []).map((p) => ({ ...p }));
  const p = proposals.find((x) => x.id === proposalId);
  if (!p) throw new ProviderError('That suggestion isn’t available any more.');
  return { ...c, msg, proposals, p };
}

export async function applyAccountAI(messageId: number, proposalId: string, opts: { value?: string; confirmed?: boolean } = {}): Promise<Result<{ result: string }>> {
  try {
    const { organisation, customer, payload, msg, proposals, p } = await findProposal(messageId, proposalId);
    // Only a click on the card gets here; spoken and risky suggestions also need its "Yes, apply" step
    const refused = applyRefusal(p, opts);
    if (refused) return { ok: false, error: refused };
    if (p.needsValue && opts.value !== undefined && opts.value.length > 32_000) return { ok: false, error: 'That value is too long (32 KB maximum).' };
    if (p.tool === 'deploy_template') {
      // A new app from the template gallery: same checks as the gallery's own button
      if (!customer._verified) return { ok: false, error: 'Please confirm your email address before your first deployment (check your inbox for the link).' };
      if (!(await allowed('order', `lpcreate:${organisation.id}`))) return { ok: false, error: TOO_MANY };
      const { deployTemplate } = await import('./template-deploy');
      const { findTemplate } = await import('./templates');
      const t = findTemplate(String(p.input.template ?? ''));
      if (!t) throw new ProviderError('That template isn’t available any more.');
      const r = await deployTemplate({ organisationId: organisation.id, slug: t.slug }, { customerId: customer.id, via: 'ai' });
      Object.assign(p, { status: 'applied', at: new Date().toISOString(), result: `${t.name} is being set up. It’s usually ready in a few minutes.`, link: `/panel/launchpad/apps/${r.ref}`, app: r.ref });
      await payload.update({ collection: 'launchpad-ai-messages', id: msg.id, overrideAccess: true, data: { proposals } });
      revalidatePath(PATH);
      revalidatePath('/panel/launchpad');
      return { ok: true, result: p.result ?? 'Done.' };
    }
    // The app is looked up again in the signed-in account: a suggestion can never act on another account's app
    const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: String(p.app ?? '') } }, { organisation: { equals: organisation.id } }] }, limit: 1, depth: 0, overrideAccess: true });
    const app = docs[0];
    if (!app) throw new ProviderError('That app doesn’t exist any more.');
    try {
      p.result = await applyProposal(app, p, { customerId: customer.id, via: 'ai' }, opts.value);
      p.status = 'applied';
    } catch (err) {
      p.status = err instanceof ProviderError ? 'proposed' : 'failed';
      p.result = err instanceof ProviderError ? err.userMessage : 'Couldn’t apply this change.';
      await payload.update({ collection: 'launchpad-ai-messages', id: msg.id, overrideAccess: true, data: { proposals } });
      throw err;
    }
    p.at = new Date().toISOString();
    if (p.needsValue) p.input = { ...p.input, value: null }; // never store what the customer typed
    await payload.update({ collection: 'launchpad-ai-messages', id: msg.id, overrideAccess: true, data: { proposals } });
    revalidatePath(PATH);
    return { ok: true, result: p.result ?? 'Done.' };
  } catch (err) { return fail(err); }
}

export async function dismissAccountAI(messageId: number, proposalId: string): Promise<Result> {
  try {
    const { payload, msg, proposals, p } = await findProposal(messageId, proposalId);
    if (p.status === 'proposed') { p.status = 'dismissed'; p.at = new Date().toISOString(); }
    await payload.update({ collection: 'launchpad-ai-messages', id: msg.id, overrideAccess: true, data: { proposals } });
    revalidatePath(PATH);
    return { ok: true };
  } catch (err) { return fail(err); }
}
