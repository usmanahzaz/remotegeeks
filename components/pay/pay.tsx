'use client';

import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { preconnect } from 'react-dom';
import type { Appearance, Stripe, StripeCheckoutLoadActionsSuccess, StripeCheckoutSession } from '@stripe/stripe-js';
import s from './pay.module.css';

/*
 * Paying on our own site, in our own design. The server makes a Checkout session in Stripe's "custom" mode and gives
 * a /panel/pay address with the publishable key and the session's client secret after the #. We draw the order
 * summary and the pay button ourselves; the card and address fields are Stripe's (in their secure frames), styled
 * to match. Paying sends the whole page to the session's return address, like Stripe's page did.
 */

type Pay = { key: string; secret: string; back: string | null };
/** What the buyer gets, from the page the pay button is on (the plan's features), shown in the summary. */
export type PayDetails = { points: string[] };
type PayOpts = { backOnClose?: boolean; details?: PayDetails };

const safeBack = (b: string | null) => (b && /^\/(?![/\\])/.test(b) ? b : null);

export function parsePay(url: string): Pay | null {
  const u = new URL(url, window.location.origin);
  if (u.origin !== window.location.origin || !/^\/(panel\/)?pay$/.test(u.pathname)) return null;
  const h = new URLSearchParams(u.hash.slice(1));
  const key = h.get('k');
  const secret = h.get('s');
  return key && secret ? { key, secret, back: safeBack(u.searchParams.get('back')) } : null;
}

/*
 * Stripe.js starts loading as soon as a page with a pay button opens, and the connections to Stripe are opened
 * early, so the pay window doesn't wait for them.
 */
let script: Promise<typeof import('@stripe/stripe-js')> | null = null;
const loader = () => (script ??= import('@stripe/stripe-js'));
const STRIPE_HOSTS = ['https://js.stripe.com', 'https://api.stripe.com', 'https://m.stripe.network', 'https://b.stripecdn.com'];
export function warmPay() {
  STRIPE_HOSTS.forEach((h) => preconnect(h, { crossOrigin: 'anonymous' }));
  void loader();
}
if (typeof window !== 'undefined') window.setTimeout(warmPay, 0);

/** Each step's time in this browser, sent to our log ([pay-timing]) once the form is ready or fails. */
type Timing = Record<string, number | boolean | string>;
const sendTiming = (t: Timing) => {
  try { navigator.sendBeacon('/api/pay-timing', JSON.stringify(t)); } catch { /* not important */ }
};
const clients = new Map<string, Promise<Stripe | null>>();
const stripeFor = (key: string) => {
  if (!clients.has(key)) clients.set(key, loader().then((m) => m.loadStripe(key)));
  return clients.get(key)!;
};

const APPEARANCE: Appearance = {
  theme: 'stripe',
  variables: {
    colorPrimary: '#141413',
    colorBackground: '#ffffff',
    colorText: '#141413',
    colorTextSecondary: '#5e5d59',
    colorTextPlaceholder: '#8a8983',
    colorDanger: '#b42318',
    colorIcon: '#73726c',
    fontFamily: 'Satoshi, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontSizeBase: '15px',
    fontWeightNormal: '450',
    fontWeightMedium: '550',
    borderRadius: '12px',
    spacingUnit: '4px',
    gridRowSpacing: '14px',
    gridColumnSpacing: '12px',
  },
  rules: {
    '.Input': { border: '1px solid #d1cfc5', boxShadow: 'none', padding: '12px 14px' },
    '.Input:hover': { borderColor: '#a8a69c' },
    '.Input:focus': { borderColor: '#141413', boxShadow: '0 0 0 3px rgba(169, 80, 47, 0.16)' },
    '.Input--invalid': { borderColor: '#b42318', boxShadow: 'none' },
    '.Label': { fontWeight: '550', color: '#3d3d3a', marginBottom: '6px' },
    '.Tab': { border: '1px solid #e8e6dc', boxShadow: 'none', backgroundColor: '#faf9f5' },
    '.Tab:hover': { borderColor: '#d1cfc5' },
    '.Tab--selected': { borderColor: '#141413', backgroundColor: '#ffffff', boxShadow: '0 0 0 1px #141413' },
    '.Block': { borderColor: '#e8e6dc', boxShadow: 'none' },
  },
};

/** The order summary and payment form. `onClose` for the pop-up; without it, a full page. */
export function PaymentPanel({ pay, onClose, started, details }: { pay: Pay | null; onClose?: () => void; started?: number; details?: PayDetails }) {
  const payRef = useRef<HTMLDivElement>(null);
  const addrRef = useRef<HTMLDivElement>(null);
  const actions = useRef<StripeCheckoutLoadActionsSuccess | null>(null);
  const [session, setSession] = useState<StripeCheckoutSession | null>(null);
  const [ready, setReady] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!pay) return;
    let gone = false;
    let teardown: (() => void) | null = null;
    const t0 = started ?? performance.now();
    const since = () => performance.now() - t0;
    const timing: Timing = { live: pay.key.startsWith('pk_live_'), secret: since(), scriptCached: !!script };
    let sent = false;
    const report = (extra: Timing) => { if (sent) return; sent = true; sendTiming({ ...timing, ...extra }); };
    (async () => {
      const stripe = await stripeFor(pay.key);
      timing.stripe = since();
      if (!stripe || gone) throw new Error('Stripe did not load');
      const checkout = stripe.initCheckoutElementsSdk({
        clientSecret: pay.secret,
        elementsOptions: { appearance: APPEARANCE, fonts: [{ family: 'Satoshi', src: `url(${window.location.origin}/fonts/satoshi-variable.woff2)`, weight: '300 900' }] },
      });
      checkout.on('change', (next) => { if (!gone) setSession(next); });
      // The card and address fields start loading straight away, alongside the order summary
      const payment = checkout.createPaymentElement({ layout: { type: 'tabs' } });
      payment.on('ready', () => { timing.fields = since(); if (!gone) setReady(true); if (timing.summary) report({}); });
      payment.on('loaderror', () => report({ fieldsError: true }));
      payment.mount(payRef.current!);
      // Always asked for (checkoutReturn): on the receipt, and it decides the tax
      const address = checkout.createBillingAddressElement();
      address.mount(addrRef.current!);
      teardown = () => { payment.destroy(); address.destroy(); };
      const loaded = await checkout.loadActions();
      timing.summary = since();
      if (loaded.type === 'error') throw new Error(loaded.error.message);
      if (gone) return;
      actions.current = loaded.actions;
      setSession(loaded.actions.getSession());
      if (timing.fields) report({});
    })().catch((err) => { console.error('[pay] could not load', err); report({ failed: true }); if (!gone) setFailed(true); });
    // Still not ready after 20 seconds: say where it got to
    const slow = window.setTimeout(() => report({ slow: true }), 20000);
    return () => { gone = true; window.clearTimeout(slow); teardown?.(); };
  }, [pay, started]);

  const confirm = async () => {
    if (!actions.current || paying) return;
    setPaying(true);
    setError('');
    const r = await actions.current.confirm().catch(() => null);
    // Success: Stripe takes the page to the return address
    if (!r || r.type === 'error') { setPaying(false); setError(r?.error.message ?? 'We couldn’t reach Stripe. Check your connection and try again.'); }
  };

  const setup = !!session && !session.lineItems.length;
  const rec = session?.recurring;
  const per = rec ? ` / ${rec.intervalCount > 1 ? `${rec.intervalCount} ${rec.interval}s` : rec.interval}` : '';
  const total = session?.total.total.amount ?? '';
  const button = setup ? 'Save card' : rec ? `Start plan · ${total}${per}` : `Pay ${total}`;
  const taxPending = session?.tax.status === 'requires_billing_address';

  return (
    <div className={`${s.panel} ${onClose ? '' : s.panelPage}`}>
      <aside className={s.summary}>
        <div className={s.brand}>
          <svg width="22" height="22" viewBox="300 295 680 665" fill="currentColor" aria-hidden="true"><path d="M303 307H448V448C466 365 528 297 625 297L663 300V440C651 438 638 437 625 437C520 437 452 512 448 615V673H303Z" /><path d="M668 529H975V625C975 812 830 954 641 956V820C731 818 800 762 823 673H668Z" /></svg>
          <span>RemoteGeeks</span>
        </div>
        {!session ? (
          <div className={s.skeleton} aria-hidden="true"><i /><i /><i /><i /></div>
        ) : setup ? (
          <>
            <h2 className={s.product}>Add a card</h2>
            <p className={s.note}>Your new card is saved for this payment and the ones after it. Nothing is charged now.</p>
          </>
        ) : (
          <>
            <p className={s.kicker}>{rec ? 'Your plan' : 'Your order'}</p>
            <h2 className={s.product}>{session.lineItems[0]?.name}{session.lineItems.length > 1 ? ` + ${session.lineItems.length - 1} more` : ''}</h2>
            <p className={s.price}>{total}<span>{per}</span></p>
            <ul className={s.items}>
              {session.lineItems.map((li) => (
                <li key={li.id}>
                  <div><b>{li.name}{li.quantity > 1 ? ` × ${li.quantity}` : ''}</b>{li.description && <span>{li.description}</span>}</div>
                  <span>{li.subtotal.amount}</span>
                </li>
              ))}
            </ul>
            {!!details?.points.length && (
              <div className={s.included}>
                <p className={s.includedTitle}>What’s included</p>
                <ul>
                  {details.points.slice(0, 8).map((x) => (
                    <li key={x}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{x}</li>
                  ))}
                </ul>
              </div>
            )}
            <dl className={s.totals}>
              <div><dt>Subtotal</dt><dd>{session.total.subtotal.amount}</dd></div>
              {session.total.discount.minorUnitsAmount > 0 && <div><dt>Discount</dt><dd>−{session.total.discount.amount}</dd></div>}
              <div><dt>Tax</dt><dd>{taxPending ? <em>After your address</em> : session.total.taxExclusive.amount}</dd></div>
              <div className={s.grand}><dt>{rec ? 'Due today' : 'Total'}</dt><dd>{total}</dd></div>
            </dl>
            {/* Promo codes are switched on for plans (allow_promotion_codes), not for one-off orders */}
            {rec && <p className={s.renews}>{renewal(rec.interval, rec.intervalCount, total)}</p>}
            {rec && <Promo session={session} actions={actions.current} />}
          </>
        )}
      </aside>

      <section className={s.form} aria-label="Payment details">
        <div className={s.formHead}>
          <h2 className={s.formTitle}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            {setup ? 'Card details' : 'Payment details'}
          </h2>
          {onClose && (
            <button type="button" className={s.close} onClick={onClose} aria-label="Close payment">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          )}
        </div>
        {failed ? (
          <p className={s.failed}>The payment form didn’t load. Close this and press the button again, or refresh the page.</p>
        ) : (
          <>
            {session?.email && <p className={s.email}>Receipt goes to <b>{session.email}</b></p>}
            {!ready && <div className={s.fieldsSkeleton} aria-hidden="true"><i /><i /><i /></div>}
            <div ref={payRef} className={ready ? '' : s.hiddenUntilReady} />
            <h3 className={s.label}>Billing address</h3>
            <div ref={addrRef} />
            {error && <p className={s.error} role="alert">{error}</p>}
            <button type="button" className={`btn btn--dark ${s.payBtn}`} onClick={confirm} disabled={!ready || paying}>
              {paying ? <><span className={s.btnSpin} aria-hidden="true" />Processing…</> : ready ? button : 'Loading…'}
            </button>
            <p className={s.secure}>
              Payments are processed by <b>Stripe</b>. Your card details are encrypted and never stored by RemoteGeeks.
            </p>
          </>
        )}
      </section>
    </div>
  );
}

/** "Renews on 12 January for US$20.00. Cancel any time in Billing." */
function renewal(interval: string, count: number, amount: string): string {
  const d = new Date();
  if (interval === 'year') d.setFullYear(d.getFullYear() + count);
  else if (interval === 'week') d.setDate(d.getDate() + 7 * count);
  else if (interval === 'day') d.setDate(d.getDate() + count);
  else d.setMonth(d.getMonth() + count);
  const when = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(interval === 'year' ? { year: 'numeric' } : {}) });
  return `Renews on ${when} for ${amount}, then every ${count > 1 ? `${count} ${interval}s` : interval}. Cancel any time in Billing.`;
}

function Promo({ session, actions }: { session: StripeCheckoutSession; actions: StripeCheckoutLoadActionsSuccess | null }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const applied = session.discountAmounts?.find((d) => d.promotionCode);
  if (!actions) return null;
  if (applied) {
    return (
      <p className={s.promoOn}>
        <span><b>{applied.promotionCode}</b> applied</span>
        <button type="button" className="link-inline" onClick={() => { void actions.removePromotionCode(); }}>Remove</button>
      </p>
    );
  }
  if (!open) return <button type="button" className={`link-inline ${s.promoLink}`} onClick={() => setOpen(true)}>Add a promo code</button>;
  return (
    <form className={s.promo} onSubmit={async (e) => {
      e.preventDefault();
      if (!code.trim()) return;
      setBusy(true); setMsg('');
      const r = await actions.applyPromotionCode(code.trim()).catch(() => null);
      setBusy(false);
      if (!r || r.type === 'error') setMsg(r?.error.message ?? 'That code didn’t work.');
    }}>
      <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Promo code" aria-label="Promo code" autoFocus autoCapitalize="characters" />
      <button type="submit" className="btn btn--light btn--sm" disabled={busy}>{busy ? '…' : 'Apply'}</button>
      {msg && <span className={s.promoErr} role="alert">{msg}</span>}
    </form>
  );
}

function PayDialog({ target, backOnClose, onDone, details }: { target: string | Promise<string | null>; backOnClose: boolean; onDone: () => void; details?: PayDetails }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [started] = useState(() => performance.now());
  const closed = useRef(false);
  const [pay, setPay] = useState<Pay | null>(null);
  const back = useRef<string | null>(null);

  useEffect(() => {
    dlg.current?.showModal();
    document.documentElement.style.overflow = 'hidden';
    Promise.resolve(target).catch(() => null).then((url) => {
      if (closed.current) return;
      if (!url) { closed.current = true; onDone(); return; }
      const p = parsePay(url);
      if (!p) { window.location.assign(url); return; } // Stripe's own page, or a test payment page
      back.current = p.back;
      setPay(p);
    });
  }, [target, onDone]);

  const close = () => {
    if (closed.current) return;
    closed.current = true;
    if (backOnClose && back.current) window.location.assign(back.current);
    else onDone();
  };

  return (
    <dialog ref={dlg} className={s.dialog} aria-label="Secure payment" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === dlg.current) close(); }}>
      <PaymentPanel pay={pay} onClose={close} started={started} details={details} />
    </dialog>
  );
}

/**
 * Opens the payment window straight away and fills it when `target` (the pay address, or a promise of it) arrives.
 * A null target (the server refused: the caller shows why) or closing the window resolves the promise; going to
 * Stripe's own page or paying never does. `backOnClose`: closing goes to the order that was placed.
 */
export function goPay(target: string | Promise<string | null>, opts: PayOpts = {}): Promise<void> {
  if (typeof target === 'string' && !parsePay(target)) {
    window.location.assign(target);
    return new Promise(() => {});
  }
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = () => {
      document.documentElement.style.overflow = '';
      root.unmount();
      host.remove();
      resolve();
    };
    root.render(<PayDialog target={target} backOnClose={!!opts.backOnClose} onDone={done} details={opts.details} />);
  });
}

const NO_SERVER = 'We couldn’t reach the server. Try again.';

/**
 * Opens the payment window at once while `start` (a server action that makes the Checkout session) runs. If the
 * server refuses, the window closes and `onError` gets the reason. Resolves when the window is closed.
 */
export async function payFrom(start: Promise<{ ok?: boolean; url?: string | null; error?: string | null } | null>, onError: (message: string) => void, opts: PayOpts = {}): Promise<void> {
  let problem = '';
  await goPay(start.then(
    (r) => { if (r && r.ok !== false && r.url) return r.url; problem = r?.error || NO_SERVER; return null; },
    () => { problem = NO_SERVER; return null; },
  ), opts);
  if (problem) onError(problem);
}
