'use client';

import { useState } from 'react';
import { Field } from '@/components/panel/forms';
import type { Contact } from '@/lib/suppliers/types';
import s from './domains.module.css';
import p from '@/components/panel/panel.module.css';

/** Owner / account contact fields, shared by the domain and email checkouts. */
export function ContactFields({ contact, values, fe, countries }: { contact: Partial<Contact>; values?: Record<string, string>; fe: Record<string, string>; countries: { code: string; name: string }[] }) {
  const v = (k: keyof Contact) => values?.[k] ?? contact[k] ?? '';
  const [country, setCountry] = useState(String(contact.country ?? '').toUpperCase());
  return (
    <>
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
    </>
  );
}
