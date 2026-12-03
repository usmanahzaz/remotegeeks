'use client';

import { useState, type FormEvent } from 'react';
import s from './resources.module.css';

/** Saves the address to Inbox → Newsletter (/api/newsletter). `website` is a honeypot for bots. */
export function NewsletterForm({
  emailLabel,
  placeholder,
  submit,
  done,
  error,
  source,
}: {
  emailLabel: string;
  placeholder: string;
  submit: string;
  done: string;
  error?: string;
  source: string;
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState('sending');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), website: form.get('website'), source }),
      });
      setState(res.ok ? 'done' : 'error');
    } catch {
      setState('error');
    }
  };

  const locked = state === 'sending' || state === 'done';
  return (
    <form className={s.form} onSubmit={onSubmit}>
      <label className={s.formField}>
        <span className="sr-only">{emailLabel}</span>
        <input type="email" name="email" required autoComplete="email" placeholder={placeholder} className="input" disabled={locked} aria-invalid={state === 'error' || undefined} />
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className={s.honeypot} />
      <button type="submit" className={`btn btn--dark ${s.submit}`} disabled={locked}>
        {state === 'done' ? <span key="done" className="fade-in">{done}</span> : submit}
      </button>
      <p className={s.formMsg} role="status" aria-live="polite">{state === 'error' ? error : ''}</p>
    </form>
  );
}
