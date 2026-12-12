'use client';

import s from './pay.module.css';

/*
 * Stripe's payment form in a pop-up on our page (Embedded Checkout). The server gives a /panel/pay address with the
 * publishable key and the session's client secret after the #; anything else (Stripe's own page, a test payment
 * page) is simply opened. When the payment completes, Stripe sends the whole page to the session's return address.
 */

const parse = (url: string) => {
  const u = new URL(url, window.location.origin);
  if (u.origin !== window.location.origin || !/^\/(panel\/)?pay$/.test(u.pathname)) return null;
  const h = new URLSearchParams(u.hash.slice(1));
  const key = h.get('k');
  const secret = h.get('s');
  return key && secret ? { key, secret } : null;
};

/** Mounts the payment form in `el`. Resolves with a function that takes it down again. */
export async function mountPayment(el: HTMLElement, key: string, secret: string): Promise<() => void> {
  const { loadStripe } = await import('@stripe/stripe-js');
  const stripe = await loadStripe(key);
  if (!stripe) throw new Error('Stripe did not load');
  const checkout = await stripe.createEmbeddedCheckoutPage({ fetchClientSecret: async () => secret });
  checkout.mount(el);
  return () => checkout.destroy();
}

/**
 * Pays at `url`: the pop-up for one of our pay addresses, otherwise the page itself. Resolves when the pop-up is
 * closed without paying (so the button can be pressed again); a page change never resolves.
 */
export function goPay(url: string, opts: { backOnClose?: boolean } = {}): Promise<void> {
  const p = parse(url);
  // Closing after an order was placed goes to that order (where "Pay now" is), like cancelling on Stripe's page did
  const back = new URL(url, window.location.origin).searchParams.get('back');
  const onClose = opts.backOnClose && back && /^\/(?![/\\])/.test(back) ? () => window.location.assign(back) : null;
  if (!p) {
    window.location.assign(url);
    return new Promise(() => {});
  }
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = s.dialog;
    dialog.setAttribute('aria-label', 'Secure payment');
    dialog.innerHTML = `
      <div class="${s.head}">
        <span class="${s.title}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Secure payment</span>
        <button type="button" class="${s.close}" aria-label="Close payment">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div class="${s.body}"><div class="${s.loading}" role="status"><span class="${s.spinner}" aria-hidden="true"></span>Loading secure payment…</div><div data-pay-mount></div></div>
      <p class="${s.foot}">Card details go straight to Stripe and are never stored by RemoteGeeks.</p>`;
    document.body.appendChild(dialog);
    const body = dialog.querySelector<HTMLElement>(`.${s.body}`)!;
    let takeDown: (() => void) | null = null;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      try { takeDown?.(); } catch { /* already gone */ }
      dialog.close();
      dialog.remove();
      document.documentElement.style.overflow = '';
      if (onClose) onClose(); else resolve();
    };
    dialog.querySelector('button')!.addEventListener('click', close);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    // Stripe mounts into an empty element of its own
    mountPayment(body.querySelector<HTMLElement>('[data-pay-mount]')!, p.key, p.secret)
      .then((down) => {
        if (closed) { down(); return; }
        takeDown = down;
        body.querySelector(`.${s.loading}`)?.remove();
      })
      // The pop-up couldn't load (blocked script, network): the full pay page still works
      .catch((err) => { console.error('[pay] pop-up could not load', err); if (!closed) window.location.assign(url); });
  });
}
