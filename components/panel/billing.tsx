'use client';

import { useActionState } from 'react';
import { startCheckout } from '@/lib/billing/actions';
import type { FormState } from '@/lib/panel/actions';
import { Field, Notice, Submit } from './forms';
import s from './panel.module.css';

/** The order form: domain / project name, then off to Stripe Checkout. */
export function CheckoutForm({ plan, interval, product, disabled }: { plan: string; interval: 'month' | 'year'; product: 'web' | 'cloud'; disabled?: string }) {
  const [state, action] = useActionState<FormState, FormData>(startCheckout, {});
  return (
    <form action={action} className={s.form} noValidate>
      {disabled && <Notice tone="info">{disabled}</Notice>}
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="interval" value={interval} />
      {product === 'web' ? (
        <Field name="label" label="Domain name" placeholder="example.com" hint="One you own or plan to register" defaultValue={state.values?.label} error={state.errors?.label} autoComplete="off" required autoFocus />
      ) : (
        <Field name="label" label="Project name" placeholder="kitefield-production" hint="You can rename it later" defaultValue={state.values?.label} error={state.errors?.label} autoComplete="off" required autoFocus />
      )}
      <Submit variant="accent" pendingLabel="Opening secure checkout…">Continue to secure payment</Submit>
      <p style={{ fontSize: 12, color: 'var(--faint)', textAlign: 'center' }}>Payments are handled by Stripe. Cancel any time from Billing.</p>
    </form>
  );
}
