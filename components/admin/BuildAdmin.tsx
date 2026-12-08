import type { Payload } from 'payload';
import { costReport } from '@/lib/build/costs';
import d from './dashboard.module.css';

/**
 * "AI costs": what RemoteGeeks Build spends on the Claude API, against the daily budget and each plan's price.
 * Every number comes from the cost recorded on each AI answer (build-messages), so it matches Anthropic's bill
 * (plan previews before sign-up, about $0.001 each, aren't included).
 */

const usd = (micros: number) => `$${(micros / 1_000_000).toFixed(micros >= 100_000_000 ? 0 : 2)}`;
const money = (n: number) => `$${n.toFixed(n >= 100 ? 0 : 2)}`;
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
const num = (v: unknown) => Number(v ?? 0);

export async function BuildAdmin({ payload }: { payload: Payload }) {
  const { settings, today, kinds, plans, top } = await costReport(payload);
  const budget = Math.round((settings.dailyBudgetUsd ?? 50) * 1_000_000);
  const monthCost = kinds.reduce((n, k) => n + num(k.cost), 0);
  const monthMessages = kinds.reduce((n, k) => n + num(k.n), 0);
  const fallbacks = kinds.reduce((n, k) => n + num(k.fallbacks), 0);
  const failed = kinds.reduce((n, k) => n + num(k.failed), 0);
  const revenue = plans.reduce((n, p) => n + num(p.subs) * num(p.price), 0);
  const noPlanCap = (settings.noPlanCapUsd ?? 3) * 1_000_000;
  const pause = settings.pause === 'all' ? 'Paused for everyone' : settings.pause === 'basic' ? 'Paused for Basic' : null;
  const todayTone = budget && today >= budget ? d.bad : budget && today >= budget * 0.8 ? d.warn : undefined;
  const KIND: Record<string, string> = { build: 'First builds', change: 'Changes', chat: 'Questions', plan: 'Plans' };

  return (
    <div className={d.grid} style={{ marginTop: 16 }}>
      <section className={d.card}>
        <h3>AI costs (RemoteGeeks Build)</h3>
        <ul className={d.list}>
          {pause && <li><a href="/admin/globals/build-settings" className={d.bad}>Building: {pause}</a></li>}
          <li className={todayTone}>Today: {usd(today)} {budget ? <>of the {usd(budget)} daily budget ({pct(today, budget)})</> : '(no daily budget set)'}</li>
          <li>This month: {usd(monthCost)} on {monthMessages} AI answer{monthMessages === 1 ? '' : 's'}{monthMessages ? `, ${usd(monthCost / monthMessages)} each on average` : ''}</li>
          <li>Build plan revenue: {money(revenue)} a month · AI cost so far {pct(monthCost / 1_000_000, revenue)} of it</li>
          {failed > 0 && <li><a href="/admin/collections/build-messages?where[status][equals]=failed">{failed} answer{failed === 1 ? '' : 's'} discarded this month (didn’t build, or the AI was unreachable); nothing was charged</a></li>}
          {fallbacks > 0 && <li className={d.warn}><a href="/admin/collections/build-messages?where[engine][like]=standin-fallback">{fallbacks} first build{fallbacks === 1 ? '' : 's'} used the plan-made site because the AI couldn’t produce one</a></li>}
          <li><a href="/admin/globals/build-settings">Build settings</a>: kill switch, daily budget{budget ? ` (${usd(budget)})` : ''}, ceiling without a plan ({usd(noPlanCap)})</li>
        </ul>
        {kinds.length > 0 && (
          <table className={d.table}>
            <thead><tr><td className={d.muted}>This month</td><td className={d.muted}>Answers</td><td className={d.muted}>AI cost</td><td className={d.muted}>Average</td></tr></thead>
            <tbody>
              {kinds.map((k) => (
                <tr key={String(k.kind)}><td>{KIND[String(k.kind)] ?? String(k.kind)}</td><td>{num(k.n)}</td><td>{usd(num(k.cost))}</td><td>{num(k.n) ? usd(num(k.cost) / num(k.n)) : '—'}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={d.card}>
        <h3>Build plans: revenue and AI cost this month</h3>
        {plans.length === 0 ? <p className={d.muted}>No Build subscriptions yet.</p> : (
          <table className={d.table}>
            <thead><tr><td className={d.muted}>Plan</td><td className={d.muted}>Subscribers</td><td className={d.muted}>Revenue</td><td className={d.muted}>AI cost</td><td className={d.muted}>Left after AI</td><td className={d.muted}>Ceiling each</td></tr></thead>
            <tbody>
              {plans.map((p) => {
                const rev = num(p.subs) * num(p.price);
                const cost = num(p.cost) / 1_000_000;
                return <tr key={String(p.slug)}><td>{String(p.name)}</td><td>{num(p.subs)}</td><td>{money(rev)}</td><td>{money(cost)}</td><td><strong className={rev - cost < 0 ? d.bad : undefined}>{money(rev - cost)}</strong></td><td>{num(p.cap) ? money(num(p.cap)) : 'none'}</td></tr>;
              })}
            </tbody>
          </table>
        )}
        <p className={d.legend}>Revenue is this month’s plan prices; hosting and card fees aren’t taken off. Change a plan’s hidden ceiling in Plans → the plan → Build.</p>
      </section>

      <section className={d.card}>
        <h3>Top 20 accounts by AI cost this month</h3>
        {top.length === 0 ? <p className={d.muted}>No AI use this month.</p> : (
          <table className={d.table}>
            <thead><tr><td className={d.muted}>Account</td><td className={d.muted}>Plan</td><td className={d.muted}>Answers</td><td className={d.muted}>AI cost</td><td className={d.muted}>Of ceiling</td></tr></thead>
            <tbody>
              {top.map((r) => {
                const cap = r.plan ? num(r.cap) * 1_000_000 : noPlanCap;
                const share = cap ? num(r.cost) / cap : 0;
                return <tr key={String(r.id)}><td><a href={`/admin/collections/organisations/${String(r.id)}`}>{String(r.name)}</a></td><td>{r.plan ? String(r.plan) : 'no plan'}</td><td>{num(r.n)}</td><td>{usd(num(r.cost))}</td><td className={share >= 1 ? d.bad : share >= 0.8 ? d.warn : undefined}>{cap ? pct(num(r.cost), cap) : '—'}</td></tr>;
              })}
            </tbody>
          </table>
        )}
        <p className={d.legend}>“Of ceiling” uses the calendar month; the pause itself follows each account’s own billing month.</p>
      </section>
    </div>
  );
}
