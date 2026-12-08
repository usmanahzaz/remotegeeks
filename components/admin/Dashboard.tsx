import type { Payload } from 'payload';
import { dashboardStats, reconciliation } from '@/lib/admin/stats';
import { LaunchpadAdmin } from './LaunchpadAdmin';
import { BuildAdmin } from './BuildAdmin';
import d from './dashboard.module.css';

/** Business overview at the top of the admin home: money, services, renewals and what needs attention. */
const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n >= 1000 ? 0 : 2 }).format(n);
const change = (a: number, b: number) => (b === 0 ? (a > 0 ? 'new this month' : '—') : `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}% vs last month`);
const ago = (iso: string | null) => {
  if (!iso) return '';
  const h = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  return h < 1 ? 'under an hour' : h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
};

export async function Dashboard({ payload, user }: { payload: Payload; user?: { role?: string } | null }) {
  if (!user || user.role === 'content') return null; // content editors only need the pages
  const [s, checks] = await Promise.all([dashboardStats(payload), reconciliation(payload)]);
  const max = Math.max(1, ...s.months.map((m) => m.revenue - m.refunds));
  const a = s.attention;
  const lowBalance = s.supplier.balance != null && s.supplier.lowBalanceAlert != null && s.supplier.balance < s.supplier.lowBalanceAlert;

  const attention = [
    a.failed && { tone: 'bad', text: `${a.failed} order item${a.failed > 1 ? 's' : ''} failed — retry or refund`, href: '/admin/collections/order-items?where[status][equals]=failed' },
    a.waitingFunds && { tone: 'bad', text: `${a.waitingFunds} waiting for ResellerClub funds — top up your balance`, href: '/admin/collections/order-items?where[status][equals]=waiting_funds' },
    lowBalance && { tone: 'bad', text: `ResellerClub balance is ${usd(s.supplier.balance!)}, below your alert level`, href: '/admin/globals/supplier-settings' },
    a.waitingSupplier && { tone: 'warn', text: `${a.waitingSupplier} waiting for supplier access (connection off or refused)`, href: '/admin/collections/order-items?where[status][equals]=waiting_supplier' },
    a.openTickets && { tone: 'warn', text: `${a.openTickets} ticket${a.openTickets > 1 ? 's' : ''} waiting for a reply${a.oldestTicketAt ? ` — oldest ${ago(a.oldestTicketAt)}` : ''}`, href: '/admin/collections/tickets?where[status][equals]=open' },
    a.unpaidRenewals && { tone: 'warn', text: `${a.unpaidRenewals} renewal${a.unpaidRenewals > 1 ? 's' : ''} unpaid (card declined)`, href: '/admin/collections/orders?where[status][equals]=awaiting_payment' },
    a.lowMargin && { tone: 'warn', text: `${a.lowMargin} product${a.lowMargin > 1 ? 's are' : ' is'} below your minimum margin`, href: '/admin/collections/tlds' },
    a.noAutoRenew && { tone: 'info', text: `${a.noAutoRenew} domain${a.noAutoRenew > 1 ? 's expire' : ' expires'} within 14 days with auto-renew off`, href: '/admin/collections/domains?where[autoRenew][equals]=false' },
  ].filter(Boolean) as { tone: string; text: string; href: string }[];

  return (
    <div className={d.wrap}>
      <div className={d.head}>
        <h2>Business overview</h2>
        <span>Supplier: {s.supplier.mode === 'off' ? 'off' : s.supplier.mode}{s.supplier.balance != null ? ` · balance ${usd(s.supplier.balance)}` : ''}</span>
      </div>

      <div className={d.kpis}>
        <div className={d.kpi}><span>Revenue this month</span><strong>{usd(s.netThis)}</strong><small>{change(s.netThis, s.netLast)}</small></div>
        <div className={d.kpi}><span>Est. gross profit</span><strong>{usd(s.profitThis)}</strong><small>{s.netThis ? `${Math.round((s.profitThis / s.netThis) * 100)}% margin` : 'after supplier costs'}{s.unknownCost ? ` · ${s.unknownCost} item${s.unknownCost > 1 ? 's' : ''} without a cost` : ''}</small></div>
        <div className={d.kpi}><span>Net contribution</span><strong>{usd(s.netContributionThis)}</strong><small>after supplier costs and {usd(s.feesThis)} card fees</small></div>
        <div className={d.kpi}><span>Orders this month</span><strong>{s.thisMonth.orders}</strong><small>{s.thisMonth.refunds ? `${usd(s.thisMonth.refunds)} refunded` : 'no refunds'}</small></div>
        <div className={d.kpi}><span>Active services</span><strong>{s.services.domains + s.services.email + s.services.workspace}</strong><small>{s.services.domains} domains · {s.services.email} email ({s.services.mailboxes} mailboxes) · {s.services.workspace} Google Workspace ({s.services.gwSeats} users)</small></div>
        <div className={d.kpi}><span>Renewals in 30 days</span><strong>{s.renewals.domains + s.renewals.email}</strong><small>about {usd(s.renewals.expected)} expected</small></div>
        <div className={d.kpi}><span>New customers</span><strong>{s.services.newOrgs}</strong><small>accounts this month</small></div>
      </div>

      <div className={d.grid}>
        <section className={d.card}>
          <h3>Needs attention</h3>
          {attention.length === 0 ? <p className={d.muted}>All clear — nothing needs you right now.</p> : (
            <ul className={d.list}>
              {attention.map((x) => <li key={x.text}><a href={x.href} className={d[x.tone]}>{x.text}</a></li>)}
            </ul>
          )}
        </section>

        <section className={d.card}>
          <h3>Revenue, last 6 months</h3>
          <div className={d.chart} role="img" aria-label="Monthly revenue bars">
            {s.months.map((m) => {
              const v = m.revenue - m.refunds;
              return (
                <div key={m.key} className={d.bar} title={`${m.label}: ${usd(v)} revenue, ${usd(m.cost)} wholesale, ${usd(m.fees)} fees`}>
                  <span className={d.barValue}>{v ? usd(v) : ''}</span>
                  <i style={{ height: `${Math.max(2, (v / max) * 100)}%` }}><b style={{ height: v ? `${Math.min(100, (m.cost / v) * 100)}%` : 0 }} /></i>
                  <small>{m.label}</small>
                </div>
              );
            })}
          </div>
          <p className={d.legend}><span className={d.swatchRev} />Revenue <span className={d.swatchCost} />Est. supplier cost{s.testOrders ? ` · includes ${s.testOrders} test order${s.testOrders > 1 ? 's' : ''}` : ''}</p>
        </section>
      </div>

      <div className={d.grid}>
        <section className={d.card}>
          <h3>Profit by product, last 6 months</h3>
          {s.products.length === 0 ? <p className={d.muted}>No paid orders yet.</p> : (
            <table className={d.table}>
              <thead><tr><td className={d.muted}>Product</td><td className={d.muted}>Revenue</td><td className={d.muted}>Wholesale</td><td className={d.muted}>Gross</td><td className={d.muted}>Fees</td><td className={d.muted}>Net</td></tr></thead>
              <tbody>
                {s.products.map((r) => (
                  <tr key={r.name}><td>{r.name}</td><td>{usd(r.revenue)}</td><td>{usd(r.cost)}</td><td>{usd(r.gross)}</td><td>{usd(r.fees)}</td><td><strong>{usd(r.net)}</strong></td></tr>
                ))}
              </tbody>
            </table>
          )}
          <p className={d.legend}>Revenue after refunds. Wholesale = cost recorded at provisioning (estimated from current costs for older items). Edit any item’s cost in Order items.</p>
        </section>

        <section className={d.card}>
          <h3>Top customers, last 6 months</h3>
          {s.customers.length === 0 ? <p className={d.muted}>No paid orders yet.</p> : (
            <table className={d.table}>
              <thead><tr><td className={d.muted}>Customer</td><td className={d.muted}>Revenue</td><td className={d.muted}>Gross</td><td className={d.muted}>Net</td></tr></thead>
              <tbody>
                {s.customers.map((r) => (
                  <tr key={r.id}><td><a href={`/admin/collections/organisations/${r.id}`}>{r.name}</a></td><td>{usd(r.revenue)}</td><td>{usd(r.gross)}</td><td><strong>{usd(r.net)}</strong></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <div className={d.grid}>
        <section className={d.card}>
          <h3>Recent orders</h3>
          {s.recent.length === 0 ? <p className={d.muted}>No orders yet.</p> : (
            <table className={d.table}>
              <tbody>
                {s.recent.map((o) => (
                  <tr key={o.id}>
                    <td><a href={`/admin/collections/orders/${o.id}`}>{o.reference}</a></td>
                    <td className={d.muted}>{typeof o.organisation === 'object' ? o.organisation?.name : ''}</td>
                    <td>{usd(o.total)}</td>
                    <td><span className={`${d.pill} ${d[`st_${o.status}`] ?? ''}`}>{o.status.replace(/_/g, ' ')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className={d.card}>
          <h3>Reconciliation</h3>
          <ul className={d.checks}>
            {checks.map((c) => (
              <li key={c.label}>
                <span className={c.count ? d.checkBad : d.checkOk}>{c.count ? c.count : '✓'}</span>
                <div>
                  {c.count ? <a href={c.href}>{c.label}</a> : <span>{c.label}</span>}
                  {c.count > 0 && <small>{c.fix}</small>}
                </div>
              </li>
            ))}
          </ul>
          {s.supplier.lastSync && <p className={d.legend}>Last price sync: {s.supplier.lastSync}</p>}
        </section>
      </div>
      <LaunchpadAdmin payload={payload} />
      <BuildAdmin payload={payload} />
    </div>
  );
}
