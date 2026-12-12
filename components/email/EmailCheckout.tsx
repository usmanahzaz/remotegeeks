'use client';

import { goPay } from '@/components/pay/pay';
import { startTransition, useActionState, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Field, Notice } from '@/components/panel/forms';
import { ContactFields } from '@/components/domains/ContactFields';
import { placeEmailOrder, type EmailCheckoutState } from '@/lib/email/actions';
import { placeWorkspaceOrder } from '@/lib/workspace/actions';
/** The plan fields this form needs (Premium Email and Google Workspace plans both have them). */
type CheckoutPlan = { slug: string; name: string; blurb: string | null; featured: boolean; minMailboxes: number; monthly: number; yearly: number | null; features: string[]; intro?: { percent: number; months: number } | null };
import { formatUsd } from '@/lib/pricing/rules';
import type { Contact } from '@/lib/suppliers/types';
import s from '@/components/domains/domains.module.css';
import e from './email.module.css';
import p from '@/components/panel/panel.module.css';

export function EmailCheckout(props: { plans: CheckoutPlan[]; initialPlan?: string; initialInterval?: string; initialSeats?: number; domains: string[]; initialDomain?: string; needsContact: boolean; contact: Partial<Contact>; countries: { code: string; name: string }[]; product?: 'email' | 'workspace'; adminName?: { first: string; last: string; email: string }; embedded?: boolean }) {
  const { plans, domains } = props;
  const gw = props.product === 'workspace';
  const unitWord = gw ? 'user' : 'mailbox';
  const [plan, setPlan] = useState(plans.find((x) => x.slug === props.initialPlan)?.slug ?? plans.find((x) => x.featured)?.slug ?? plans[0].slug);
  const current = plans.find((x) => x.slug === plan)!;
  const [interval, setBilling] = useState<'month' | 'year'>(props.initialInterval === 'year' ? 'year' : 'month');
  const [seats, setSeats] = useState(Math.max(current.minMailboxes, props.initialSeats ?? 1, 1));
  const [domain, setDomain] = useState(props.initialDomain && domains.includes(props.initialDomain) ? props.initialDomain : domains[0] ?? '__other');
  const [source, setSource] = useState<'mine' | 'elsewhere' | 'new'>(domains.length && domain !== '__other' ? 'mine' : 'elsewhere');
  const [otherDomain, setOtherDomain] = useState(props.initialDomain && !domains.includes(props.initialDomain) ? props.initialDomain : '');
  // Keep choices in the address bar so a reload (or coming back from domain search) keeps the order
  useEffect(() => {
    if (props.embedded) return; // inside the builder: its address stays as it is
    const u = new URL(window.location.href);
    u.searchParams.set('plan', plan);
    u.searchParams.set('interval', interval);
    const d = source === 'mine' ? domain : source === 'elsewhere' ? otherDomain : '';
    if (d && d !== '__other') u.searchParams.set('domain', d); else u.searchParams.delete('domain');
    window.history.replaceState(null, '', u);
  }, [plan, interval, domain, source, otherDomain, props.embedded]);
  const [state, action, pending] = useActionState(async (prev: EmailCheckoutState, fd: FormData) => {
    const r = await (gw ? placeWorkspaceOrder : placeEmailOrder)(prev, fd);
    if (r.redirectTo) void goPay(r.redirectTo, { backOnClose: true }); // payment pop-up; closing it goes to the order
    return r;
  }, {} as EmailCheckoutState);
  const fe = state.fieldErrors ?? {};
  const yearly = interval === 'year' && current.yearly != null;
  const intro = !yearly && current.intro ? current.intro : null;
  const unit = yearly ? current.yearly! : intro ? Math.round(current.monthly * (1 - intro.percent / 100) * 100) / 100 : current.monthly;
  const total = Math.round(unit * seats * 100) / 100;
  const saving = current.yearly != null ? Math.round((1 - current.yearly / (current.monthly * 12)) * 100) : 0;

  return (
    <form className={s.checkout} noValidate onSubmit={(ev) => { ev.preventDefault(); const fd = new FormData(ev.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="interval" value={yearly ? 'year' : 'month'} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {state.error && <Notice tone="error">{state.error}</Notice>}

        <section className={`card enter ${s.section}`}>
          <h2 className={s.sectionTitle}><span className={s.step}>1</span>Choose a plan</h2>
          <div className={e.planPick}>
            {plans.map((x) => (
              <label key={x.slug} className={e.planOption}>
                <input type="radio" name="planPick" checked={plan === x.slug} onChange={() => { setPlan(x.slug); setSeats((n) => Math.max(n, x.minMailboxes)); }} />
                <span className={e.planBody}>
                  <span className={e.planName}>{x.name}{x.featured && <span className={e.badge}>Most popular</span>}</span>
                  <span className={e.planPrice}>{formatUsd(x.intro ? Math.round(x.monthly * (1 - x.intro.percent / 100) * 100) / 100 : x.monthly)}<small> / {unitWord} / month</small></span>
                  {x.intro && <span className={e.planMeta} style={{ color: 'var(--green)' }}>{x.intro.percent}% off for {x.intro.months} months, then {formatUsd(x.monthly)}</span>}
                  {x.blurb && <span className={e.planMeta}>{x.blurb}</span>}
                  {x.features.slice(0, 3).map((f) => <span key={f} className={e.planMeta}><Icon name="check" size={12} strokeWidth={2.6} /> {f}</span>)}
                </span>
              </label>
            ))}
          </div>
          {current.yearly != null && (
            <div className={s.tabs} role="tablist" aria-label="Billing period">
              <button type="button" role="tab" aria-selected={!yearly} onClick={() => setBilling('month')}>Monthly</button>
              <button type="button" role="tab" aria-selected={yearly} onClick={() => setBilling('year')}>Yearly{saving > 0 && <span className={e.save}> save {saving}%</span>}</button>
            </div>
          )}
        </section>

        <section className={`card enter ${s.section}`} style={{ ['--delay' as string]: '60ms' }}>
          <h2 className={s.sectionTitle}><span className={s.step}>2</span>Domain and {gw ? 'users' : 'mailboxes'}</h2>
          <div className={e.sourcePick} role="radiogroup" aria-label="Which domain">
            {domains.length > 0 && (
              <label className={e.sourceOption}>
                <input type="radio" name="source" checked={source === 'mine'} onChange={() => { setSource('mine'); if (domain === '__other') setDomain(domains[0]); }} />
                <span><b>A domain in my account</b><small>We set up the DNS for you automatically</small></span>
              </label>
            )}
            <label className={e.sourceOption}>
              <input type="radio" name="source" checked={source === 'elsewhere'} onChange={() => setSource('elsewhere')} />
              <span><b>A domain I own elsewhere</b><small>GoDaddy, Namecheap, Cloudflare… we show you the records to add</small></span>
            </label>
            <label className={e.sourceOption}>
              <input type="radio" name="source" checked={source === 'new'} onChange={() => setSource('new')} />
              <span><b>I need a new domain</b><small>Register one first — it takes about a minute</small></span>
            </label>
          </div>
          {source === 'mine' && (
            <label className="field">
              <span className={p.fieldRow}><span>Domain</span></span>
              <select name="domain" value={domain} onChange={(ev) => setDomain(ev.target.value)} className={`input ${fe.domain ? p.inputError : ''}`}>
                {domains.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              {fe.domain && <span className={p.fieldError}>{fe.domain}</span>}
            </label>
          )}
          {source === 'elsewhere' && (
            <>
              <input type="hidden" name="domain" value="__other" />
              <Field name="otherDomain" label="Your domain" placeholder="yourbrand.com" defaultValue={otherDomain} onInput={(ev) => setOtherDomain(ev.currentTarget.value.trim().toLowerCase())} error={fe.domain} hint="After payment we’ll show you exactly which DNS records to add" autoComplete="off" />
            </>
          )}
          {source === 'new' && (
            <div className={e.newDomain}>
              <span>Search for a name, register it, then come back here — your plan and {gw ? 'users' : 'mailboxes'} stay selected.</span>
              <a className="btn btn--dark btn--sm" href={`/panel/domains${otherDomain ? `?q=${encodeURIComponent(otherDomain)}` : ''}`} target="_blank" rel="noopener">Find a domain ↗</a>
            </div>
          )}
          <div className={e.seatsRow}>
            <div>
              <strong>{gw ? 'Users' : 'Mailboxes'}</strong>
              <span>{gw ? 'One per person who needs their own Gmail, Drive and apps. Aliases like sales@ are free.' : 'One per person or address (e.g. you@, sales@). Add more any time.'}</span>
            </div>
            <div className={e.stepper}>
              <button type="button" onClick={() => setSeats((n) => Math.max(current.minMailboxes, n - 1))} aria-label={`One fewer ${unitWord}`} disabled={seats <= current.minMailboxes}>−</button>
              <input name="seats" type="number" value={seats} min={current.minMailboxes} max={300} onChange={(ev) => setSeats(Math.max(1, Math.min(300, Number(ev.target.value) || 1)))} aria-label={`Number of ${unitWord === "user" ? "users" : "mailboxes"}`} />
              <button type="button" onClick={() => setSeats((n) => Math.min(300, n + 1))} aria-label={`One more ${unitWord}`}>+</button>
            </div>
          </div>
          {fe.seats && <span className={p.fieldError}>{fe.seats}</span>}
        </section>

        {gw && (
          <section className={`card enter ${s.section}`} style={{ ['--delay' as string]: '100ms' }}>
            <h2 className={s.sectionTitle}><span className={s.step}>3</span>Your Google admin account</h2>
            <p className={s.sectionLead}>The first user on your domain. You’ll sign in to Google Admin with it to create everyone else. Sign-in details go to the backup email below.</p>
            <label className="field">
              <span className={p.fieldRow}><span>Admin address</span></span>
              <span className={e.addressInput}><input name="adminUser" defaultValue="admin" autoComplete="off" required className={fe.adminUser ? p.inputError : ''} /><span>@{(source === 'mine' ? domain : otherDomain) || 'yourdomain.com'}</span></span>
              {fe.adminUser && <span className={p.fieldError}>{fe.adminUser}</span>}
            </label>
            <div className={s.grid2}>
              <Field name="firstName" label="First name" defaultValue={props.adminName?.first} error={fe.firstName} autoComplete="given-name" />
              <Field name="lastName" label="Last name" defaultValue={props.adminName?.last} error={fe.lastName} autoComplete="family-name" />
            </div>
            <Field name="alternateEmail" label="Backup email" type="email" defaultValue={props.adminName?.email} error={fe.alternateEmail} hint="An address outside this domain" autoComplete="email" />
          </section>
        )}

        {props.needsContact && (
          <section className={`card enter ${s.section}`} style={{ ['--delay' as string]: '120ms' }}>
            <h2 className={s.sectionTitle}><span className={s.step}>{gw ? 4 : 3}</span>Account contact</h2>
            <p className={s.sectionLead}>Needed once to set up your account with our email partner.</p>
            <ContactFields contact={props.contact} fe={fe} countries={props.countries} />
          </section>
        )}
      </div>

      <aside className={`card enter ${s.summary}`} style={{ ['--delay' as string]: '90ms' }}>
        <h2 className={s.sectionTitle}>Summary</h2>
        <div className={s.sumRow}><span>{current.name}</span><span>{formatUsd(unit)} × {seats}</span></div>
        <div className={s.sumRow}><span>{source === 'mine' ? domain : source === 'elsewhere' ? otherDomain || 'Your domain' : 'New domain'}</span><span>{seats} {gw ? `user${seats > 1 ? 's' : ''}` : `mailbox${seats > 1 ? 'es' : ''}`}</span></div>
        <div className={s.sumTotal}><span>{yearly ? 'Per year' : 'Per month'}</span><strong>{formatUsd(total)}</strong></div>
        <label className={p.check}><input type="checkbox" name="terms" /><span>I agree to the <a href="/legal/terms" target="_blank" className="link-inline">terms of service</a> and <a href="/legal/refunds" target="_blank" className="link-inline">refund policy</a>.</span></label>
        {fe.terms && <span className={p.fieldError}>{fe.terms}</span>}
        <button type="submit" className="btn btn--accent btn--block" disabled={pending || source === 'new'} aria-busy={pending} style={{ opacity: pending ? 0.8 : 1 }}>
          {pending ? <><span className={p.spinner} aria-hidden="true" />Setting up your order…</> : 'Continue to payment'}
        </button>
        {intro && <p className={s.fine} style={{ color: 'var(--green)' }}>{intro.percent}% off for your first {intro.months} months, then {formatUsd(Math.round(current.monthly * seats * 100) / 100)} per month.</p>}
        <p className={s.fine}>Billed {yearly ? 'yearly' : 'monthly'} until you cancel. Adding {gw ? 'users' : 'mailboxes'} later is charged pro rata.</p>
      </aside>
    </form>
  );
}
