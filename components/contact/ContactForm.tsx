'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import type { contact as ContactContent, ContactInput } from '@/content/contact';
import { validateContact, type ContactErrors, type ContactField, type ContactPayload } from '@/lib/contact';
import { Icon, ArrowIcon } from '@/components/Icon';
import s from './contact.module.css';

type Status = 'idle' | 'pending' | 'sent';

const empty = (topic: string): ContactPayload => ({ topic, name: '', email: '', company: '', website: '', message: '' });

export function ContactForm({ content: contact, initialTopic, initialMessage }: { content: typeof ContactContent; /** From a plan's "Contact us" button */ initialTopic?: string; initialMessage?: string }) {
  const f = contact.form;
  const [values, setValues] = useState<ContactPayload>(() => ({ ...empty(initialTopic ?? f.defaultTopic), message: initialMessage ?? '' }));
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const topicLabel = f.topics.find((t) => t.value === values.topic)?.label ?? '';

  const message = (field: ContactField) => {
    const code = errors[field];
    return code ? f.errors[field]?.[code] ?? f.errors[field]?.required : undefined;
  };

  const set = (field: ContactField, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    // Once the user has tried to submit, re-validate live so messages clear as they fix things.
    if (submitted) setErrors(validateContact(next));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (status === 'pending') return;
    setSubmitted(true);
    setFormError(null);
    const found = validateContact(values);
    setErrors(found);
    const firstInvalid = (Object.keys(found) as ContactField[])[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setStatus('pending');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; errors?: ContactErrors } | null;
      if (res.ok && data?.ok) {
        setStatus('sent');
        return;
      }
      if (data?.errors) setErrors(data.errors);
      else setFormError(f.errors.generic);
      setStatus('idle');
    } catch {
      setFormError(f.errors.generic);
      setStatus('idle');
    }
  };

  const reset = () => {
    setValues((v) => empty(v.topic));
    setErrors({});
    setSubmitted(false);
    setFormError(null);
    setStatus('idle');
  };

  if (status === 'sent') {
    return (
      <div key="sent" className={`fade-in ${s.success}`} role="status" aria-live="polite">
        <span className={s.successIcon}><Icon name="check" size={28} stroke="var(--accent)" strokeWidth={2.2} /></span>
        <span className={s.successTitle}>{f.success.title}</span>
        <span className={s.successText}>{f.success.text.replace('{topic}', topicLabel)}</span>
        <button type="button" className="btn btn--light" onClick={reset}>{f.success.again}</button>
      </div>
    );
  }

  const renderField = (field: ContactInput) => {
    const err = message(field.name);
    const id = `contact-${field.name}`;
    const common = {
      id,
      name: field.name,
      className: `input ${err ? s.invalid : ''}`,
      placeholder: field.placeholder,
      value: values[field.name],
      'aria-invalid': err ? true : undefined,
      'aria-describedby': err ? `${id}-error` : undefined,
      'aria-required': field.optional ? undefined : true,
    };
    return (
      <label key={field.name} htmlFor={id} className="field">
        <span>
          {field.label}
          {field.optional && <> <span className={s.optional}>{f.optionalLabel}</span></>}
        </span>
        {field.multiline ? (
          <textarea {...common} rows={6} onChange={(e) => set(field.name, e.target.value)} />
        ) : (
          <input
            {...common}
            type={field.type ?? 'text'}
            autoComplete={field.autoComplete}
            onChange={(e) => set(field.name, e.target.value)}
          />
        )}
        {err && <span id={`${id}-error`} className={`fade-in ${s.error}`}>{err}</span>}
      </label>
    );
  };

  const pending = status === 'pending';

  return (
    <form key="form" ref={formRef} className={`fade-in ${s.form}`} onSubmit={onSubmit} noValidate aria-busy={pending}>
      <div className={s.topicGroup}>
        <span className={s.topicLabel}>{f.topicLabel}</span>
        <div role="radiogroup" aria-label={f.topicAria} className={s.topics}>
          {f.topics.map((t) => {
            const on = t.value === values.topic;
            return (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={on}
                className={`${s.topic} ${on ? s.topicOn : ''}`}
                onClick={() => set('topic', t.value)}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={s.grid}>{f.fields.map(renderField)}</div>
      {renderField(f.message)}

      {formError && <p role="alert" className={`fade-in ${s.formError}`}>{formError}</p>}

      <div className={s.footer}>
        <span className={s.consent}>
          {f.consent.before}<Link href={f.consent.link.href} className={s.consentLink}>{f.consent.link.label}</Link>{f.consent.after}
        </span>
        <button type="submit" className={`btn btn--dark ${s.submit}`} disabled={pending}>
          {pending ? (
            <><span className={s.spinner} aria-hidden="true" />{f.pending}</>
          ) : (
            <>{f.submit}<ArrowIcon /></>
          )}
        </button>
      </div>
    </form>
  );
}
