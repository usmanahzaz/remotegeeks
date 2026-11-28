'use client';

import { startTransition, useActionState, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Field, Notice } from '@/components/panel/forms';
import { ContactFields } from '@/components/domains/ContactFields';
import { placeEmailOrder, type EmailCheckoutState } from '@/lib/email/actions';
import type { EmailPlanPrice } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import type { Contact } from '@/lib/suppliers/types';
import s from '@/components/domains/domains.module.css';
import e from './email.module.css';
import p from '@/components/panel/panel.module.css';

export function EmailCheckout(props: { plans: EmailPlanPrice[]; initialPlan?: string; initialInterval?: string; domains: string[]; initialDomain?: string; needsContact: boolean; contact: Partial<Contact>; countries: { code: string; name: string }[] }) {
  const { plans, domains } = props;
  const [plan, setPlan] = useState(plans.find((x) => x.slug === props.initialPlan)?.slug ?? plans.find((x) => x.featured)?.slug ?? plans[0].slug);
  const current = plans.find((x) => x.slug === plan)!;
  const [interval, setBilling] = useState<'month' | 'year'>(props.initialInterval === 'year' ? 'year' : 'month');
  const [seats, setSeats] = useState(Math.max(current.minMailboxes, 1));
  const [domain, setDomain] = useState(props.initialDomain && domains.includes(props.initialDomain) ? props.initialDomain : domains[0] ?? '__other');
  const [source, setSource] = useState<'mine' | 'elsewhere' | 'new'>(domains.length && domain !== '__other' ? 'mine' : 'elsewhere');
  const [otherDomain, setOtherDomain] = useState(props.initialDomain && !domains.includes(props.initialDomain) ? props.initialDomain : '');
  // Keep choices in the address bar so a reload (or coming back from domain search) keeps the order
  useEffect(() => {
    const u = new URL(window.location.href);
    u.searchParams.set('plan', plan);
    u.searchParams.set('interval', interval);
    const d = source === 'mine' ? domain : source === 'elsewhere' ? otherDomain : '';
    if (d && d !== '__other') u.searchParams.set('domain', d); else u.searchParams.delete('domain');
    window.history.replaceState(null, '', u);
  }, [plan, interval, domain, source, otherDomain]);
  const [state, action, pending] = useActionState(async (prev: EmailCheckoutState, fd: FormData) => {
    const r = await placeEmailOrder(prev, fd);
    if (r.redirectTo) window.location.assign(r.redirectTo);
    return r;
  }, {} as EmailCheckoutState);
  const fe = state.fieldErrors ?? {};
  const yearly = interval === 'year' && current.yearly != null;
  const unit = yearly ? current.yearly! : current.monthly;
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
                  <span className={e.planPrice}>{formatUsd(x.monthly)}<small> / mailbox / month</small></span>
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
          <h2 className={s.sectionTitle}><span className={s.step}>2</span>Domain and mailboxes</h2>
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
              <span>Search for a name, register it, then come back here — your plan and mailboxes stay selected.</span>
              <a className="btn btn--dark btn--sm" href={`/panel/domains${otherDomain ? `?q=${encodeURIComponent(otherDomain)}` : ''}`} target="_blank" rel="noopener">Find a domain ↗</a>
            </div>
          )}
          <div className={e.seatsRow}>
            <div>
              <strong>Mailboxes</strong>
              <span>One per person or address (e.g. you@, sales@). Add more any time.</span>
            </div>
            <div className={e.stepper}>
              <button type="button" onClick={() => setSeats((n) => Math.max(current.minMailboxes, n - 1))} aria-label="One fewer mailbox" disabled={seats <= current.minMailboxes}>−</button>
              <input name="seats" type="number" value={seats} min={current.minMailboxes} max={300} onChange={(ev) => setSeats(Math.max(1, Math.min(300, Number(ev.target.value) || 1)))} aria-label="Number of mailboxes" />
              <button type="button" onClick={() => setSeats((n) => Math.min(300, n + 1))} aria-label="One more mailbox">+</button>
            </div>
          </div>
          {fe.seats && <span className={p.fieldError}>{fe.seats}</span>}
        </section>

        {props.needsContact && (
          <section className={`card enter ${s.section}`} style={{ ['--delay' as string]: '120ms' }}>
            <h2 className={s.sectionTitle}><span className={s.step}>3</span>Account contact</h2>
            <p className={s.sectionLead}>Needed once to set up your account with our email partner.</p>
            <ContactFields contact={props.contact} fe={fe} countries={props.countries} />
          </section>
        )}
      </div>

      <aside className={`card enter ${s.summary}`} style={{ ['--delay' as string]: '90ms' }}>
        <h2 className={s.sectionTitle}>Summary</h2>
        <div className={s.sumRow}><span>{current.name}</span><span>{formatUsd(unit)} × {seats}</span></div>
        <div className={s.sumRow}><span>{source === 'mine' ? domain : source === 'elsewhere' ? otherDomain || 'Your domain' : 'New domain'}</span><span>{seats} mailbox{seats > 1 ? 'es' : ''}</span></div>
        <div className={s.sumTotal}><span>{yearly ? 'Per year' : 'Per month'}</span><strong>{formatUsd(total)}</strong></div>
        <label className={p.check}><input type="checkbox" name="terms" /><span>I agree to the <a href="/legal/terms" target="_blank" className="link-inline">terms of service</a> and <a href="/legal/refunds" target="_blank" className="link-inline">refund policy</a>.</span></label>
        {fe.terms && <span className={p.fieldError}>{fe.terms}</span>}
        <button type="submit" className="btn btn--accent btn--block" disabled={pending || source === 'new'} aria-busy={pending} style={{ opacity: pending ? 0.8 : 1 }}>
          {pending ? <><span className={p.spinner} aria-hidden="true" />Setting up your order…</> : 'Continue to payment'}
        </button>
        <p className={s.fine}>Billed {yearly ? 'yearly' : 'monthly'} until you cancel. Adding mailboxes later is charged pro rata.</p>
      </aside>
    </form>
  );
}
