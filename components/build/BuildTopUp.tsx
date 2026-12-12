'use client';

import { payFrom } from '@/components/pay/pay';
import { useState } from 'react';
import { startTopUp } from '@/lib/build/billing-actions';
import { BuildIcon } from './BuildIcon';
import ps from './plans.module.css';

/** "Need more messages?": a one-off top-up on top of the plan. */
export function BuildTopUp({ messages, price, canPay, projectId }: { messages: number; price: string; canPay: boolean; projectId: number | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const buy = async () => {
    setBusy(true);
    setError('');
    await payFrom(startTopUp(projectId), setError, { details: { points: [
      `${messages} messages added as soon as you pay`,
      'Kept from month to month while your plan lasts',
      'Used after your plan’s monthly messages',
      'Paid once: nothing renews',
    ] } });
    setBusy(false);
  };

  return (
    <section className={`card ${ps.topup}`} aria-labelledby="topup-title">
      <div className={ps.topupText}>
        <h3 id="topup-title"><BuildIcon name="sparkle" size={18} />Need more messages?</h3>
        <p className={ps.blurb}>Add {messages} messages for {price}, once. They’re kept from month to month while your plan lasts, and used after your plan’s messages.</p>
        {error && <p className={`${ps.notice} ${ps.warn}`} role="alert">{error}</p>}
      </div>
      <button type="button" className="btn btn--dark btn--sm" disabled={!canPay || busy} onClick={() => void buy()}>
        {busy ? 'Opening checkout…' : `Add ${messages} messages for ${price}`}
      </button>
      {!canPay && <p className={ps.small}>Only account owners and billing members can buy messages.</p>}
    </section>
  );
}
