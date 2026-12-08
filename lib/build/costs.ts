import 'server-only';
import type { Payload } from 'payload';
import { sql } from '@payloadcms/db-postgres';
import type { BuildSetting } from '@/cms/payload-types';
import { notifyStaff } from '@/lib/orders/notify';
import { buildEntitlements, type BuildEntitlements } from './plans';
import { creditPools } from './credits';
import { shareMicrosPerMessage } from './topups';

/**
 * What RemoteGeeks Build spends on AI, and the limits on it (docs/build-plan.md, 4.3):
 *  - each customer: a hidden monthly ceiling from their plan; near it they're told, at it building pauses until their
 *    next month (or they upgrade)
 *  - the whole business: a daily budget (staff emailed at 50/80/100%; Basic pauses at 100%, everyone at 200%), and a
 *    kill switch in Build settings
 * The real cost of every AI answer is on its build-messages row (costMicros), so the numbers here are exact.
 */

const BASIC = 'build-basic';
const WARN_AT = 0.8;
/** A message never gets less room than this, so it can finish what it starts (the ceiling may be passed by this much) */
const MIN_MESSAGE_MICROS = 150_000;

type Db = { execute: (q: unknown) => Promise<{ rows: Record<string, unknown>[] }> };
export const db = (payload: Payload) => (payload.db as unknown as { drizzle: Db }).drizzle;

/** AI spend since a moment, for one account or for everyone, in millionths of a dollar. */
export async function spendSince(payload: Payload, since: Date, organisationId?: number): Promise<number> {
  const org = organisationId ? sql`AND organisation_id = ${organisationId}` : sql``;
  const { rows } = await db(payload).execute(sql`SELECT COALESCE(SUM(cost_micros), 0)::bigint AS micros FROM build_messages WHERE role = 'assistant' AND created_at >= ${since.toISOString()} ${org}`);
  return Number(rows[0]?.micros ?? 0);
}

export const startOfDay = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const startOfMonth = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/** The customer's current paid month: from one month before the period ends; without a plan, the calendar month. */
export function periodOf(ent: Pick<BuildEntitlements, 'periodEnd'>, now = new Date()): { start: Date; end: Date } {
  if (ent.periodEnd) {
    const end = new Date(ent.periodEnd);
    if (end > now) {
      const start = new Date(end);
      start.setUTCMonth(start.getUTCMonth() - 1);
      return { start, end };
    }
  }
  const start = startOfMonth(now);
  return { start, end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)) };
}

export async function buildSettings(payload: Payload): Promise<BuildSetting> {
  return payload.findGlobal({ slug: 'build-settings', depth: 0, overrideAccess: true });
}

/** The customer's ceiling in micros (0 = none): their plan's, or the no-plan one for test messages. */
export function ceilingOf(ent: BuildEntitlements, settings: Pick<BuildSetting, 'noPlanCapUsd'>): number {
  if (ent.plan) return ent.costCapMicros;
  return Math.round((settings.noPlanCapUsd ?? 3) * 1_000_000);
}

export type Gate =
  | { ok: true; budgetMicros: number | null; notice: string | null }
  | { ok: false; error: string; upgrade: boolean };

const BUSY = 'Building is paused for a short while. Please try again later; your messages are kept.';
const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * May this account build right now, and how much may this message spend? Checked before every message.
 * `budgetMicros`: what's left under the customer's ceiling (null = no ceiling).
 */
export async function costGate(payload: Payload, organisationId: number, now = new Date()): Promise<Gate> {
  const [settings, ent] = await Promise.all([buildSettings(payload), buildEntitlements(payload, organisationId)]);
  const basicTier = !ent.plan || ent.plan.slug === BASIC;

  // Kill switch
  if (settings.pause === 'all' || (settings.pause === 'basic' && basicTier)) return { ok: false, error: BUSY, upgrade: false };

  // The whole business, today
  const budget = Math.round((settings.dailyBudgetUsd ?? 50) * 1_000_000);
  if (budget > 0) {
    const today = await spendSince(payload, startOfDay(now));
    void budgetAlerts(payload, settings, today, budget, now);
    if (today >= budget * 2 || (today >= budget && basicTier)) return { ok: false, error: BUSY, upgrade: false };
  }

  // This customer, this month
  const planCeiling = ceilingOf(ent, settings);
  if (!planCeiling) return { ok: true, budgetMicros: null, notice: null };
  const { start, end } = periodOf(ent, now);
  // Top-up messages bring their own share: those still left, and those used this month
  const pools = ent.plan ? await creditPools(payload, organisationId, start) : null;
  const ceiling = planCeiling + (pools ? Math.round((Math.max(pools.topup, 0) + pools.topupUsedSince) * shareMicrosPerMessage(ent.plan?.slug)) : 0);
  const spent = await spendSince(payload, start, organisationId);
  const more = ent.plan ? `Top up or upgrade to keep building now.` : '';
  if (spent >= ceiling) {
    return {
      ok: false, upgrade: true,
      error: ent.plan
        ? `You’ve reached this month’s fair-use limit on the ${ent.plan.name} plan, so building is paused until ${day(end)}. ${more}`
        : 'You’ve used this month’s test allowance. Choose a plan to keep building.',
    };
  }
  const notice = spent >= ceiling * WARN_AT ? `You’re close to this month’s fair-use limit${ent.plan ? ` on the ${ent.plan.name} plan` : ''}. Building pauses when you reach it, until ${day(end)}. ${ent.plan ? 'A top-up or a bigger plan gives more room.' : ''}`.trim() : null;
  return { ok: true, budgetMicros: Math.max(ceiling - spent, MIN_MESSAGE_MICROS), notice };
}

/** Emails staff once per level per day when today's spend passes 50%, 80% and 100% of the daily budget. */
async function budgetAlerts(payload: Payload, settings: BuildSetting, today: number, budget: number, now: Date) {
  try {
    const level = [100, 80, 50].find((l) => today >= (budget * l) / 100);
    if (!level) return;
    const date = now.toISOString().slice(0, 10);
    const sent = settings.alertDay === date ? settings.alertLevel ?? 0 : 0;
    if (level <= sent) return;
    await payload.updateGlobal({ slug: 'build-settings', overrideAccess: true, data: { alertDay: date, alertLevel: level } });
    const usd = (m: number) => `$${(m / 1_000_000).toFixed(2)}`;
    const what = level >= 100 ? 'Basic building is paused for the rest of the day (UTC); everyone else pauses at twice the budget.' : 'Nothing is paused yet.';
    await notifyStaff(payload, `Build AI spend at ${level}% of today's budget`, `RemoteGeeks Build has spent ${usd(today)} on AI today, ${level}% of the ${usd(budget)} daily budget. ${what}\n\nSee Admin → dashboard → AI costs, or change the budget in Build settings.`, { today, budget, level });
  } catch (err) {
    payload.logger.warn({ err }, 'build budget alert failed');
  }
}

/* ---------- The staff report (admin dashboard → AI costs) ---------- */

const LIVE = sql.raw(`('active', 'past_due', 'provisioning')`);
type Row = Record<string, unknown>;

/** This calendar month's AI spend by message kind, by Build plan (with revenue), and the 20 costliest accounts. */
export async function costReport(payload: Payload, now = new Date()) {
  const since = startOfMonth(now).toISOString();
  const run = (q: unknown) => db(payload).execute(q).then((r) => r.rows).catch((err) => { payload.logger.warn({ err }, 'AI costs query failed'); return [] as Row[]; });
  const [settings, today, kinds, plans, top] = await Promise.all([
    buildSettings(payload),
    spendSince(payload, startOfDay(now)).catch(() => 0),
    run(sql`SELECT kind, COUNT(*) AS n, COALESCE(SUM(cost_micros), 0)::bigint AS cost,
              COUNT(*) FILTER (WHERE status = 'failed') AS failed,
              COUNT(*) FILTER (WHERE engine LIKE 'standin-fallback%') AS fallbacks
            FROM build_messages WHERE role = 'assistant' AND created_at >= ${since} GROUP BY kind ORDER BY kind`),
    run(sql`SELECT p.name, p.slug, p.monthly_price AS price, p.build_cost_cap_usd AS cap, COUNT(DISTINCT s.id) AS subs, COALESCE(SUM(m.cost), 0)::bigint AS cost
            FROM services s JOIN plans p ON p.id = s.plan_id
            LEFT JOIN (SELECT organisation_id, SUM(cost_micros) AS cost FROM build_messages WHERE role = 'assistant' AND created_at >= ${since} GROUP BY organisation_id) m ON m.organisation_id = s.organisation_id
            WHERE s.product = 'build' AND s.status IN ${LIVE}
            GROUP BY p.id ORDER BY p.monthly_price`),
    run(sql`SELECT o.id, o.name, COUNT(*) AS n, SUM(m.cost_micros)::bigint AS cost,
              (SELECT p.name FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.organisation_id = o.id AND s.product = 'build' AND s.status IN ${LIVE} ORDER BY s.created_at DESC LIMIT 1) AS plan,
              (SELECT p.build_cost_cap_usd FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.organisation_id = o.id AND s.product = 'build' AND s.status IN ${LIVE} ORDER BY s.created_at DESC LIMIT 1) AS cap
            FROM build_messages m JOIN organisations o ON o.id = m.organisation_id
            WHERE m.role = 'assistant' AND m.created_at >= ${since}
            GROUP BY o.id ORDER BY cost DESC LIMIT 20`),
  ]);
  return { settings, today, kinds, plans, top };
}
