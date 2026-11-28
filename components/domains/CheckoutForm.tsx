'use client';

import Link from 'next/link';
import { startTransition, useActionState, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Field, Notice } from '@/components/panel/forms';
import { placeDomainOrder, type CheckoutState } from '@/lib/domains/actions';
import { formatUsd } from '@/lib/pricing/rules';
import type { Contact } from '@/lib/suppliers/types';
import { EmptyState } from '@/components/panel/ui';
import { lineTotal, useCart } from './cart';
import s from './domains.module.css';
import p from '@/components/panel/panel.module.css';

export function CheckoutForm({ contact, countries, hasDefaultDns }: { contact: Partial<Contact>; countries: { code: string; name: string }[]; hasDefaultDns: boolean }) {
  const cart = useCart();
  const [state, action, pending] = useActionState(async (prev: CheckoutState, fd: FormData) => {
    const r = await placeDomainOrder(prev, fd);
    if (r.redirectTo) {
      cart.clear();
      window.location.assign(r.redirectTo); // Stripe Checkout is on another site
    }
    return r;
  }, {} as CheckoutState & { redirectTo?: string });
  const [nsMode, setNsMode] = useState<'default' | 'custom'>(hasDefaultDns ? 'default' : 'custom');
  const fe = state.fieldErrors ?? {};
  const v = (k: keyof Contact) => state.values?.[k] ?? contact[k] ?? '';
  const [country, setCountry] = useState(String(contact.country ?? '').toUpperCase());

  useEffect(() => { if (state.error || Object.keys(fe).length) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [state, fe]);

  if (!cart.ready) return <div className={`card ${s.section}`} style={{ minHeight: 200 }} aria-busy="true" />;
  if (!cart.lines.length && !('redirectTo' in state && state.redirectTo)) {
    return (
      <section className={`card ${p.panelCard}`}>
        <EmptyState icon="globe" title="Your cart is empty" text="Search for a domain and add it to your cart to check out.">
          <Link href="/panel/domains" className="btn btn--dark btn--sm">Find a domain</Link>
        </EmptyState>
      </section>
    );
  }

  const total = cart.lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const transfers = cart.lines.filter((l) => l.kind === 'transfer');

  return (
    // Submitted by hand (not <form action>) so React doesn't clear what the customer typed if there's an error
    <form className={s.checkout} noValidate onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="cart" value={JSON.stringify(cart.lines.map(({ domain, kind, years }) => ({ domain, kind, years })))} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {state.error && <Notice tone="error">{state.error}</Notice>}

        <section className={`card enter ${s.section}`}>
          <h2 className={s.sectionTitle}><span className={s.step}>1</span>Your domains</h2>
          <div>
            {cart.lines.map((l) => (
              <div key={l.domain} className={s.line}>
                <span className={s.lineName}>
                  <strong>{l.domain}</strong>
                  <span>{l.kind === 'transfer' ? 'Transfer · includes 1 extra year' : `Registration · renews at ${formatUsd(l.renew)}/yr`}</span>
                </span>
                {l.kind === 'register' ? (
                  <select className={s.years} value={l.years} onChange={(e) => cart.setYears(l.domain, Number(e.target.value))} aria-label={`Years for ${l.domain}`}>
                    {Array.from({ length: l.maxYears - l.minYears + 1 }, (_, i) => l.minYears + i).map((y) => <option key={y} value={y}>{y} year{y > 1 ? 's' : ''}</option>)}
                  </select>
                ) : <span />}
                <span className={s.money}>{formatUsd(lineTotal(l))}</span>
                <button type="button" className={s.remove} onClick={() => cart.remove(l.domain)} aria-label={`Remove ${l.domain}`}><Icon name="close" size={15} strokeWidth={2} /></button>
                {l.kind === 'transfer' && (
                  <div className={s.authRow}>
                    <Field name={`auth:${l.domain}`} label={`Transfer code for ${l.domain}`} placeholder="Auth / EPP code from your current registrar" error={fe[`auth:${l.domain}`]} autoComplete="off" required />
                  </div>
                )}
              </div>
            ))}
          </div>
          {transfers.length > 0 && <p className={s.fine}>Before transferring, unlock the domain at your current registrar. The transfer code is only used for this transfer and stored encrypted.</p>}
        </section>

        <section className={`card enter ${s.section}`} style={{ ['--delay' as string]: '60ms' }}>
          <h2 className={s.sectionTitle}><span className={s.step}>2</span>Domain owner</h2>
          <p className={s.sectionLead}>The registry needs the owner’s real contact details. With WHOIS privacy on, they’re hidden from public lookups.</p>
          <div className={s.grid2}>
            <Field name="name" label="Full name" defaultValue={v('name')} error={fe.name} autoComplete="name" required />
            <Field name="company" label="Company (optional)" defaultValue={v('company')} autoComplete="organization" />
          </div>
          <Field name="email" label="Email" type="email" defaultValue={v('email')} error={fe.email} autoComplete="email" hint="The registry may email here to confirm the address" required />
          <Field name="address1" label="Street address" defaultValue={v('address1')} error={fe.address1} autoComplete="address-line1" required />
          <div className={s.grid2}>
            <Field name="city" label="City" defaultValue={v('city')} error={fe.city} autoComplete="address-level2" required />
            <Field name="state" label="State / province (optional)" defaultValue={v('state')} autoComplete="address-level1" />
          </div>
          <div className={s.grid2}>
            <label className="field">
              <span className={p.fieldRow}><span>Country</span></span>
              <select name="country" value={country} onChange={(e) => setCountry(e.target.value)} className={`input ${fe.country ? p.inputError : ''}`} autoComplete="country" required>
                <option value="" disabled>Choose…</option>
                {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              {fe.country && <span className={p.fieldError}>{fe.country}</span>}
            </label>
            <Field name="zipcode" label="Postal code" defaultValue={v('zipcode')} error={fe.zipcode} autoComplete="postal-code" required />
          </div>
          <div className={s.grid3}>
            <Field name="phoneCc" label="Country code" defaultValue={v('phoneCc')} error={fe.phoneCc} placeholder="92" autoComplete="tel-country-code" required />
            <Field name="phone" label="Phone" type="tel" defaultValue={v('phone')} error={fe.phone} placeholder="300 1234567" autoComplete="tel-national" required />
          </div>
        </section>

        <section className={`card enter ${s.section}`} style={{ ['--delay' as string]: '120ms' }}>
          <h2 className={s.sectionTitle}><span className={s.step}>3</span>Settings</h2>
          <div className={s.choice}>
            {hasDefaultDns && (
              <label><input type="radio" name="nsMode" value="default" checked={nsMode === 'default'} onChange={() => setNsMode('default')} /><span>RemoteGeeks DNS<small>Recommended. Manage DNS records right here in the portal.</small></span></label>
            )}
            <label><input type="radio" name="nsMode" value="custom" checked={nsMode === 'custom'} onChange={() => setNsMode('custom')} /><span>My own nameservers<small>E.g. Cloudflare or your web host. You can change this later.</small></span></label>
          </div>
          {nsMode === 'custom' && (
            <div className={s.grid2}>
              {[1, 2, 3, 4].map((i) => <Field key={i} name={`ns${i}`} label={`Nameserver ${i}${i > 2 ? ' (optional)' : ''}`} placeholder={`ns${i}.example.com`} defaultValue={state.values?.[`ns${i}`]} error={i === 1 ? fe.ns1 : undefined} autoComplete="off" />)}
            </div>
          )}
          <label className={p.check}><input type="checkbox" name="privacy" value="on" defaultChecked={state.values ? state.values.privacy === 'on' : true} /><span><strong>WHOIS privacy</strong> — hide the owner’s details from public lookups (free)</span></label>
        </section>
      </div>

      <aside className={`card enter ${s.summary}`} style={{ ['--delay' as string]: '90ms' }}>
        <h2 className={s.sectionTitle}>Order summary</h2>
        {cart.lines.map((l) => (
          <div key={l.domain} className={s.sumRow}><span>{l.domain}{l.kind === 'register' ? ` · ${l.years}y` : ' · transfer'}</span><span>{formatUsd(lineTotal(l))}</span></div>
        ))}
        <div className={s.sumTotal}><span>Total</span><strong>{formatUsd(total)}</strong></div>
        <label className={p.check}>
          <input type="checkbox" name="terms" />
          <span>I agree to the terms of service and the domain registration agreement.</span>
        </label>
        {fe.terms && <span className={p.fieldError}>{fe.terms}</span>}
        <button type="submit" className="btn btn--accent btn--block" disabled={pending} aria-busy={pending} style={{ opacity: pending ? 0.8 : 1 }}>
          {pending ? <><span className={p.spinner} aria-hidden="true" />Checking availability…</> : 'Continue to payment'}
        </button>
        <p className={s.fine}>Prices are in US dollars. We confirm availability again before you pay. Your domain is registered as soon as payment clears.</p>
      </aside>
    </form>
  );
}
