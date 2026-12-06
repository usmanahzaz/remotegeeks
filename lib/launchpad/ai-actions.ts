'use server';

import { revalidatePath } from 'next/cache';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { ProviderError } from './provider';
import { getEntitlements } from './entitlements';
import { askAssistant, type Turn } from './ai/assistant';
import { applyProposal, type Proposal } from './ai/tools';
import { applyRefusal, markSpoken, withSpokenNote } from './ai/confirm-policy';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const MANAGE = ['owner', 'developer'];

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof ProviderError) return { ok: false, error: err.userMessage };
  console.error('[launchpad] assistant action failed', err);
  return { ok: false, error: 'Something went wrong on our side. Please try again in a moment.' };
}

async function ctxFor(ref: string) {
  const c = await requirePanel();
  if (!MANAGE.includes(c.role)) throw new ProviderError('Only account owners and developers can use the assistant on apps.');
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: ref } }, { organisation: { equals: c.organisation.id } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) throw new ProviderError('That app doesn’t exist, or belongs to another account.');
  return { ...c, app: docs[0], payload };
}

/** AI requests used this calendar month by the organisation (customer questions count, not answers). */
export async function aiUsage(organisationId: number) {
  const payload = await getPayloadClient();
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const used = await payload.count({ collection: 'launchpad-ai-messages', where: { and: [{ organisation: { equals: organisationId } }, { role: { equals: 'user' } }, { createdAt: { greater_than_equal: start } }] }, overrideAccess: true });
  return used.totalDocs;
}

/** `spoken`: the question came from the microphone. Its suggestions then always need the card's second confirmation. */
export async function askAI(ref: string, question: string, opts: { spoken?: boolean } = {}): Promise<Result> {
  try {
    const q = question.trim().slice(0, 2000);
    if (!q) return { ok: false, error: 'Type a question first.' };
    const { app, organisation, customer, payload } = await ctxFor(ref);
    if (!(await allowed('lpedit', `ai:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const ent = await getEntitlements(organisation.id);
    if (ent.state === 'suspended') return { ok: false, error: 'The assistant is paused while your Launchpad account is suspended for billing.' };
    if ((await aiUsage(organisation.id)) >= ent.aiRequestsPerMonth) return { ok: false, error: `You’ve used this month’s ${ent.aiRequestsPerMonth} assistant requests. They reset on the 1st, or upgrade for more.` };

    const prev = await payload.find({ collection: 'launchpad-ai-messages', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 12, depth: 0, overrideAccess: true });
    const turns: Turn[] = prev.docs.reverse().map((m) => ({ role: m.role, text: m.text, proposals: (m.proposals as Proposal[] | null) ?? null }));
    await payload.create({ collection: 'launchpad-ai-messages', overrideAccess: true, data: { organisation: organisation.id, app: app.id, thread: 'app', role: 'user', text: q, author: customer.id } });
    const answer = await askAssistant(app, opts.spoken ? withSpokenNote(q) : q, turns);
    await payload.create({ collection: 'launchpad-ai-messages', overrideAccess: true, data: { organisation: organisation.id, app: app.id, thread: 'app', role: 'assistant', text: answer.text.slice(0, 20_000), proposals: markSpoken(answer.proposals, opts.spoken === true), engine: answer.engine } });
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

async function findProposal(ref: string, messageId: number, proposalId: string) {
  const c = await ctxFor(ref);
  const msg = await c.payload.findByID({ collection: 'launchpad-ai-messages', id: messageId, depth: 0, overrideAccess: true }).catch(() => null);
  const msgApp = msg ? (typeof msg.app === 'object' && msg.app ? msg.app.id : msg.app) : null;
  if (!msg || msgApp !== c.app.id || msg.role !== 'assistant') throw new ProviderError('That suggestion isn’t available any more.');
  const proposals = ((msg.proposals as Proposal[] | null) ?? []).map((p) => ({ ...p }));
  const p = proposals.find((x) => x.id === proposalId);
  if (!p) throw new ProviderError('That suggestion isn’t available any more.');
  return { ...c, msg, proposals, p };
}

export async function applyAI(ref: string, messageId: number, proposalId: string, opts: { value?: string; confirmed?: boolean } = {}): Promise<Result<{ result: string }>> {
  try {
    const { app, customer, payload, msg, proposals, p } = await findProposal(ref, messageId, proposalId);
    // Only a click on the card gets here; spoken and risky suggestions also need its "Yes, apply" step
    const refused = applyRefusal(p, opts);
    if (refused) return { ok: false, error: refused };
    if (p.needsValue && opts.value !== undefined && opts.value.length > 32_000) return { ok: false, error: 'That value is too long (32 KB maximum).' };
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
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true, result: p.result ?? 'Done.' };
  } catch (err) { return fail(err); }
}

export async function dismissAI(ref: string, messageId: number, proposalId: string): Promise<Result> {
  try {
    const { payload, msg, proposals, p } = await findProposal(ref, messageId, proposalId);
    if (p.status === 'proposed') { p.status = 'dismissed'; p.at = new Date().toISOString(); }
    await payload.update({ collection: 'launchpad-ai-messages', id: msg.id, overrideAccess: true, data: { proposals } });
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}
