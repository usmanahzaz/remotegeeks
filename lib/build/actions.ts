'use server';

import { allowed, hit, TOO_MANY } from '@/lib/rate-limit';
import { audit } from '@/cms/audit';
import { getCustomer, getPayloadClient, requirePanel } from '@/lib/panel/session';
import type { BuildProject } from '@/cms/payload-types';
import { buildOpen } from './flags';
import { makePlan, refusedIdea, standinPlan, type Plan } from './plan';
import { buildAccess } from './ready';
import { runBuild, type BuildStep, type HistoryTurn, type RunResult } from './agent';
import { NO_USAGE } from './model';
import { creditBalance, ensureTestCredits, spendCredits } from './credits';
import { costGate } from './costs';
import { buildEntitlements } from './plans';
import { starterFiles, type Files } from './template';
import { LiveRefusal, liveState, publish, takeOffline, type LiveState } from './live';
import { ProviderError } from '@/lib/launchpad/provider';
import { filesNote, MAX_FILES, readUpload, saveUpload, UploadError, type Upload } from './uploads';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; needCredits?: boolean };
const MANAGE = ['owner', 'developer'];
const MIN_IDEA = 8;
const MAX_IDEA = 4000;
const MAX_MESSAGE = 4000;
const SORRY = 'Something went wrong on our side. Please try again in a moment.';

/* ---------- Plan preview ---------- */

/**
 * The plan shown before building. Accounts with a Geekie plan get it from the AI. Everyone else (signed out, or no
 * plan yet) gets the outline made from the idea's words without AI (`auto`), so a visitor can't spend our AI budget.
 */
export async function planIdea(raw: string): Promise<Result<{ plan: Plan; auto: boolean }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  const idea = String(raw ?? '').trim().slice(0, MAX_IDEA);
  if (idea.length < MIN_IDEA) return { ok: false, error: 'Tell us a little more about what you want to build.' };
  const refused = refusedIdea(idea);
  if (refused) return { ok: false, error: refused };
  const { ready } = await buildAccess().catch(() => ({ ready: false }));
  if (!ready) return { ok: true, plan: standinPlan(idea), auto: true };
  if (!(await allowed('buildplan')) || !hit('buildplanall', 'all')) return { ok: false, error: TOO_MANY };
  try {
    const { plan, engine, costMicros } = await makePlan(idea);
    if (costMicros) console.info(`[build] plan preview ${engine} ${costMicros}µ$`);
    return { ok: true, plan, auto: false };
  } catch (err) {
    console.error('[build] plan failed', err);
    return { ok: false, error: SORRY };
  }
}

/* ---------- Projects ---------- */

async function manager() {
  const c = await requirePanel();
  if (!MANAGE.includes(c.role)) throw new Refusal('Only account owners and developers can build.');
  return { ...c, payload: await getPayloadClient() };
}

class Refusal extends Error {}

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof Refusal || err instanceof LiveRefusal) return { ok: false, error: err.message };
  // Launchpad's messages are written for customers (plan limits, files it can't build)
  if (err instanceof ProviderError) return { ok: false, error: err.userMessage };
  console.error('[build] action failed', err);
  return { ok: false, error: SORRY };
}

/** Starts a project from the plan. The first build runs from the builder screen. */
export async function createProject(rawIdea: string, plan: Plan): Promise<Result<{ id: number }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const { payload, organisation, customer } = await manager();
    const idea = String(rawIdea ?? '').trim().slice(0, MAX_IDEA);
    if (idea.length < MIN_IDEA) return { ok: false, error: 'Tell us a little more about what you want to build.' };
    const refused = refusedIdea(idea);
    if (refused) return { ok: false, error: refused };
    if (!(await allowed('buildmsg', String(organisation.id)))) return { ok: false, error: TOO_MANY };
    // A project only for accounts that can build it: a Geekie plan, or messages left (staging test messages)
    await ensureTestCredits(payload, organisation.id);
    if (!(await buildAccess()).ready) return { ok: false, error: 'Choose a plan to build it. Your idea is saved.', needCredits: true };
    // The plan comes back from the browser, so it's checked again rather than trusted
    const { cleanPlan } = await import('./plan');
    const safePlan = cleanPlan(plan as unknown as Record<string, unknown>, idea);
    const doc = await payload.create({
      collection: 'build-projects', overrideAccess: true,
      data: { organisation: organisation.id, name: safePlan.name, stack: 'site', status: 'draft', idea, plan: safePlan, files: starterFiles(safePlan.name), version: 0, createdBy: customer.id },
    });
    return { ok: true, id: doc.id };
  } catch (err) {
    return fail(err);
  }
}

async function projectFor(payload: Awaited<ReturnType<typeof getPayloadClient>>, organisationId: number, id: number): Promise<BuildProject> {
  const { docs } = await payload.find({ collection: 'build-projects', where: { and: [{ id: { equals: id } }, { organisation: { equals: organisationId } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) throw new Refusal('That project doesn’t exist, or belongs to another account.');
  return docs[0];
}

/* ---------- Messages ---------- */

export type SentMessage = { id: number; role: 'user' | 'assistant'; text: string; steps: BuildStep[]; version: number | null; failed: boolean; at: string };

/** Per-project lock on this server, so two messages can't change the same files at once. */
const g = globalThis as { __rgBuildLocks?: Set<number> };
const locks: Set<number> = (g.__rgBuildLocks ??= new Set<number>());

/**
 * Runs one message (or the first build, when `text` is empty and nothing is built yet). One credit per message that
 * changes something; a failed run, or an answer that changed nothing, is free.
 */
/** Photos and videos for Geekie to use, from the + button. Saved straight away; the message that uses them counts. */
export async function uploadFiles(projectId: number, fd: FormData): Promise<Result<{ files: Upload[] }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const { payload, organisation } = await manager();
    await projectFor(payload, organisation.id, Number(projectId));
    const files = fd.getAll('file').filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f && (f as File).size > 0);
    if (!files.length) return { ok: false, error: 'Choose a photo or video to add.' };
    if (files.length > MAX_FILES) return { ok: false, error: `Add up to ${MAX_FILES} files at a time.` };
    if (!(await allowed('buildupload', String(organisation.id)))) return { ok: false, error: TOO_MANY };
    const saved: Upload[] = [];
    for (const f of files) saved.push(await saveUpload(f));
    return { ok: true, files: saved };
  } catch (err) {
    if (err instanceof UploadError) return { ok: false, error: err.message };
    return fail(err);
  }
}

export async function sendMessage(projectId: number, rawText: string, attachments: string[] = []): Promise<Result<{ messages: SentMessage[]; files: Files; version: number; credits: number; notice: string | null }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  let locked = false;
  try {
    const { payload, organisation, customer } = await manager();
    const project = await projectFor(payload, organisation.id, Number(projectId));
    const firstBuild = (project.version ?? 0) === 0;
    const added = (await Promise.all((Array.isArray(attachments) ? attachments : []).slice(0, MAX_FILES).map((n) => readUpload(String(n))))).filter((u): u is Upload => !!u);
    const typed = String(rawText ?? '').trim().slice(0, MAX_MESSAGE) || (added.length ? 'Use these on the site where they fit best.' : '');
    // The first build can come with photos and videos added on the home page; later messages with the + button
    const text = firstBuild ? 'Build it' + filesNote(added) : typed + filesNote(added);
    if (!text) return { ok: false, error: 'Type what you’d like to change.' };
    const refused = refusedIdea(firstBuild ? text : typed);
    if (refused) return { ok: false, error: refused };
    if (!(await allowed('buildmsg', String(organisation.id)))) return { ok: false, error: TOO_MANY };
    if (locks.has(project.id)) return { ok: false, error: 'Still working on your last message. One moment.' };
    const balance = await creditBalance(payload, organisation.id);
    if (balance < 1) return { ok: false, error: firstBuild ? 'Choose a plan to build your site. Your idea and plan are saved.' : 'You’ve used all your messages. Upgrade to keep building.', needCredits: true };
    // AI spending limits: the kill switch, today's budget, and this account's monthly ceiling
    const gate = await costGate(payload, organisation.id);
    if (!gate.ok) return { ok: false, error: gate.error, needCredits: gate.upgrade };
    locks.add(project.id);
    locked = true;

    const before = await payload.find({ collection: 'build-messages', where: { project: { equals: project.id } }, sort: '-createdAt', limit: 12, depth: 0, overrideAccess: true });
    const history: HistoryTurn[] = before.docs.reverse().map((m) => ({ role: m.role, text: m.text }));
    const userMsg = await payload.create({ collection: 'build-messages', overrideAccess: true, data: { organisation: organisation.id, project: project.id, role: 'user', kind: firstBuild ? 'build' : 'change', text, author: customer.id } });
    await payload.update({ collection: 'build-projects', id: project.id, overrideAccess: true, data: { status: 'building' } });

    const files = (project.files ?? {}) as Files;
    // A run that breaks off (the AI service down) still gets an answer and leaves the project usable; it costs nothing
    const run = await runBuild({ files, plan: (project.plan ?? null) as Plan | null, history, message: text, projectName: project.name, firstBuild, budgetMicros: gate.budgetMicros, database: (await buildEntitlements(payload, organisation.id)).database })
      .catch((err): RunResult => {
        console.error('[build] run broke off', err);
        return { ok: false, files, reply: 'I couldn’t reach the builder just now, so nothing changed and nothing was used from your messages. Please try again in a moment.', steps: [], engine: 'none', usage: NO_USAGE, costMicros: 0 };
      });
    const changed = run.ok && run.steps.length > 0;
    const version = changed ? (project.version ?? 0) + 1 : project.version ?? 0;
    const credits = changed ? 1 : 0;

    const reply = await payload.create({
      collection: 'build-messages', overrideAccess: true,
      data: {
        organisation: organisation.id, project: project.id, role: 'assistant', kind: firstBuild ? 'build' : 'change', text: run.reply, steps: run.steps, status: run.ok ? 'ok' : 'failed',
        version: changed ? version : undefined, credits, engine: run.engine, costMicros: run.costMicros,
        inputTokens: run.usage.input, outputTokens: run.usage.output, cacheReadTokens: run.usage.cacheRead, cacheWriteTokens: run.usage.cacheWrite,
      },
    });
    if (changed) {
      await payload.create({ collection: 'build-versions', overrideAccess: true, data: { organisation: organisation.id, project: project.id, number: version, summary: run.reply.slice(0, 200), files: run.files, message: reply.id } });
      await spendCredits(payload, { organisationId: organisation.id, amount: credits, messageId: reply.id, reason: `${project.name}: ${text}` });
    }
    await payload.update({ collection: 'build-projects', id: project.id, overrideAccess: true, data: { status: run.ok || !firstBuild ? 'ready' : 'failed', ...(changed ? { files: run.files, version } : {}) } });
    const left = await creditBalance(payload, organisation.id);
    return {
      ok: true, files: changed ? run.files : files, version, credits: left, notice: gate.notice,
      messages: [
        { id: userMsg.id, role: 'user', text, steps: [], version: null, failed: false, at: userMsg.createdAt },
        { id: reply.id, role: 'assistant', text: run.reply, steps: run.steps, version: changed ? version : null, failed: !run.ok, at: reply.createdAt },
      ],
    };
  } catch (err) {
    return fail(err);
  } finally {
    if (locked) locks.delete(Number(projectId));
  }
}

/** Undo: makes an earlier version the newest one again (as a new version, so nothing is lost). Free. */
export async function restoreVersion(projectId: number, number: number): Promise<Result<{ files: Files; version: number }>> {
  try {
    const { payload, organisation } = await manager();
    const project = await projectFor(payload, organisation.id, Number(projectId));
    if (locks.has(project.id)) return { ok: false, error: 'Still working on your last message. One moment.' };
    const { docs } = await payload.find({ collection: 'build-versions', where: { and: [{ project: { equals: project.id } }, { number: { equals: Number(number) } }] }, limit: 1, depth: 0, overrideAccess: true });
    if (!docs[0]) return { ok: false, error: 'That version doesn’t exist.' };
    const version = (project.version ?? 0) + 1;
    const files = docs[0].files as Files;
    await payload.create({ collection: 'build-versions', overrideAccess: true, data: { organisation: organisation.id, project: project.id, number: version, summary: `Back to version ${docs[0].number}`, files } });
    await payload.update({ collection: 'build-projects', id: project.id, overrideAccess: true, data: { files, version } });
    return { ok: true, files, version };
  } catch (err) {
    return fail(err);
  }
}

/* ---------- Going live ---------- */

/** Puts the current version online (Launchpad builds it in the background; poll checkLive for progress). */
export async function goLive(projectId: number): Promise<Result<{ live: LiveState }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const { payload, organisation, customer } = await manager();
    const project = await projectFor(payload, organisation.id, Number(projectId));
    if (locks.has(project.id)) return { ok: false, error: 'Still working on your last message. One moment.' };
    if (!(await allowed('buildlive', String(organisation.id)))) return { ok: false, error: TOO_MANY };
    await publish(payload, project, { customerId: customer.id, via: 'ai' });
    return { ok: true, live: await liveState(payload, await projectFor(payload, organisation.id, project.id)) };
  } catch (err) {
    return fail(err);
  }
}

/** Takes the live site offline (the project stays; going live again gives it a new address). */
export async function takeSiteOffline(projectId: number): Promise<Result<{ live: LiveState }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const { payload, organisation, customer } = await manager();
    const project = await projectFor(payload, organisation.id, Number(projectId));
    if (locks.has(project.id)) return { ok: false, error: 'Still working on your last message. One moment.' };
    if (!(await allowed('buildlive', String(organisation.id)))) return { ok: false, error: TOO_MANY };
    await takeOffline(payload, project, { customerId: customer.id, via: 'user' });
    return { ok: true, live: await liveState(payload, await projectFor(payload, organisation.id, project.id)) };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Deletes a project: its live site goes offline, and its files, versions and conversation are removed. The record of
 * what each message cost stays (without the text), so monthly limits and the account's history stay right.
 */
export async function deleteProject(projectId: number): Promise<Result<object>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const { payload, organisation, customer } = await manager();
    const project = await projectFor(payload, organisation.id, Number(projectId));
    if (locks.has(project.id)) return { ok: false, error: 'Still working on your last message. One moment.' };
    if (!(await allowed('buildlive', String(organisation.id)))) return { ok: false, error: TOO_MANY };
    await takeOffline(payload, project, { customerId: customer.id, via: 'user' });
    const msgs = await payload.find({ collection: 'build-messages', where: { project: { equals: project.id } }, limit: 10_000, depth: 0, overrideAccess: true, select: { role: true } });
    await payload.delete({ collection: 'build-versions', where: { project: { equals: project.id } }, overrideAccess: true });
    await payload.delete({ collection: 'build-projects', id: project.id, overrideAccess: true });
    // Last, once the project is gone: the messages lose their text but keep what they cost
    const ids = msgs.docs.map((m) => m.id);
    if (ids.length) await payload.update({ collection: 'build-messages', where: { id: { in: ids } }, overrideAccess: true, data: { text: '(deleted with the project)', steps: null } });
    await audit(payload, { action: 'build.project_deleted', actorType: 'customer', actorId: String(customer.id), entity: 'build-projects', entityId: String(project.id), meta: { organisation: organisation.id, name: project.name } });
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Where the site is: not live yet, going live, live at its address, or what went wrong. */
export async function checkLive(projectId: number): Promise<Result<{ live: LiveState }>> {
  try {
    const { payload, organisation } = await requirePanel().then(async (c) => ({ ...c, payload: await getPayloadClient() }));
    const project = await projectFor(payload, organisation.id, Number(projectId));
    return { ok: true, live: await liveState(payload, project) };
  } catch (err) {
    return fail(err);
  }
}

/** Whether someone is signed in (the plan step decides between "Sign up to build" and "Build it"). */
export async function signedIn(): Promise<boolean> {
  return !!(await getCustomer().catch(() => null));
}
