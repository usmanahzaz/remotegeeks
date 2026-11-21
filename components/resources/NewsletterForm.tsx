'use client';

import { useState, type FormEvent } from 'react';
import s from './resources.module.css';

export function NewsletterForm({
  emailLabel,
  placeholder,
  submit,
  done,
}: {
  emailLabel: string;
  placeholder: string;
  submit: string;
  done: string;
}) {
  const [subbed, setSubbed] = useState(false);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubbed(true);
  };

  return (
    <form className={s.form} onSubmit={onSubmit}>
      <label className={s.formField}>
        <span className="sr-only">{emailLabel}</span>
        <input type="email" name="email" required autoComplete="email" placeholder={placeholder} className="input" disabled={subbed} />
      </label>
      <button type="submit" className={`btn btn--dark ${s.submit}`} disabled={subbed} aria-live="polite">
        {subbed ? <span key="done" className="fade-in">{done}</span> : submit}
      </button>
    </form>
  );
}
