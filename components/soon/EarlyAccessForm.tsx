'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { INTERESTS, validateEarlyAccess, type EarlyAccessErrors } from '@/lib/early-access';
import type { comingSoon } from '@/content/coming-soon';
import s from './soon.module.css';

type Form = (typeof comingSoon)['form'];

export function EarlyAccessForm({ form: f }: { form: Form }) {
  const [errors, setErrors] = useState<EarlyAccessErrors>({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const errs = validateEarlyAccess(data);
    setErrors(errs);
    setFormError('');
    if (Object.keys(errs).length) return;
    setPending(true);
    try {
      const res = await fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) setSent(true);
      else if (json.errors) setErrors(json.errors);
      else setFormError(f.error);
    } catch {
      setFormError(f.error);
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className={`fade-in ${s.success}`} role="status" aria-live="polite">
        <span className={s.successIcon}><Icon name="check" size={26} stroke="var(--accent)" strokeWidth={2.2} /></span>
        <h2 className={s.successTitle}>{f.successTitle}</h2>
        <p className={s.successText}>{f.successText}</p>
      </div>
    );
  }

  const err = (k: keyof EarlyAccessErrors) =>
    errors[k] ? <span id={`ea-${k}-error`} className={`fade-in ${s.error}`}>{errors[k]}</span> : null;
  const aria = (k: keyof EarlyAccessErrors) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `ea-${k}-error` : undefined });

  return (
    <form className={s.form} onSubmit={onSubmit} noValidate aria-busy={pending}>
      <div className={s.formHead}>
        <h2 className={s.formTitle}>{f.title}</h2>
        <p className="muted">{f.text}</p>
      </div>
      <div className={s.row}>
        <label className="field">{f.nameLabel}
          <input name="name" className={`input ${errors.name ? s.invalid : ''}`} autoComplete="name" {...aria('name')} />
          {err('name')}
        </label>
        <label className="field">{f.emailLabel}
          <input name="email" type="email" className={`input ${errors.email ? s.invalid : ''}`} autoComplete="email" {...aria('email')} />
          {err('email')}
        </label>
      </div>
      <label className="field">{f.companyLabel} <span className={s.optional}>(optional)</span>
        <input name="company" className="input" autoComplete="organization" />
      </label>
      <label className="field">{f.interestLabel}
        <select name="interest" defaultValue="" className={`input ${errors.interest ? s.invalid : ''}`} {...aria('interest')}>
          <option value="" disabled>Choose one</option>
          {INTERESTS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
        </select>
        {err('interest')}
      </label>
      <label className="field">{f.messageLabel} <span className={s.optional}>(optional)</span>
        <textarea name="message" className="input" rows={3} placeholder={f.messagePlaceholder} />
      </label>
      {/* Honeypot: hidden from people, bots fill it in */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className={s.hp} />
      {formError && <p role="alert" className={`fade-in ${s.error}`}>{formError}</p>}
      <button type="submit" className="btn btn--dark btn--lg" disabled={pending}>
        {pending ? f.pending : f.button}
        {!pending && <Icon name="arrow" size={16} />}
      </button>
      <p className={s.privacy}>{f.privacy}</p>
    </form>
  );
}
