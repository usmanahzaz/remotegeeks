'use client';

import { useEffect, useState } from 'react';
import s from './webmail.module.css';

/**
 * RemoteGeeks webmail entry. We never ask for or handle the mailbox password: the address is
 * remembered on this device and the customer signs in on the email platform's secure page.
 */
const SIGN_IN = 'https://app.titan.email/login/';
const KEY = 'rg-webmail-email';
const valid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export function WebmailEntry({ domain, email: initial, site }: { domain: string; email: string; site: string }) {
  const [email, setEmail] = useState(initial);
  const [error, setError] = useState('');
  const [going, setGoing] = useState(false);

  useEffect(() => {
    if (initial) return;
    try {
      const saved = localStorage.getItem(KEY) ?? '';
      if (saved && (!domain || saved.endsWith(`@${domain}`))) setEmail(saved);
      else if (domain) setEmail(`@${domain}`);
    } catch { if (domain) setEmail(`@${domain}`); }
  }, [domain, initial]);

  async function go(ev: React.FormEvent) {
    ev.preventDefault();
    const v = email.trim().toLowerCase();
    if (!valid(v)) { setError('Enter your full email address, like you@yourbusiness.com'); return; }
    setGoing(true);
    try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
    try { await navigator.clipboard.writeText(v); } catch { /* clipboard blocked: they can type it */ }
    window.location.assign(SIGN_IN);
  }

  return (
    <main className={s.page}>
      <section className={s.brand} aria-hidden="true">
        <div className={s.brandInner}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${site}/images/logo.png`} alt="" className={s.logoLight} />
          <h2>Professional Email<br /><span>for your business.</span></h2>
          <ul>
            <li>Your name, your domain</li>
            <li>Webmail, phone and desktop</li>
            <li>Spam and virus protection</li>
          </ul>
        </div>
      </section>

      <section className={s.panel}>
        <form className={s.card} onSubmit={go} noValidate>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${site}/images/logo.png`} alt="RemoteGeeks" className={s.logo} />
          <div className={s.head}>
            <h1>Sign in to webmail</h1>
            <p>Professional Email for your business.</p>
          </div>
          <label className={s.field}>
            <span>Email address</span>
            <input type="email" name="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} placeholder="you@yourbusiness.com" autoFocus required />
          </label>
          {error && <span className={s.error} role="alert">{error}</span>}
          <button type="submit" className={s.button} disabled={going}>{going ? 'Opening secure sign-in…' : 'Continue'}</button>
          <p className={s.fine}>
            Next you’ll enter your mailbox password on our email platform’s secure sign-in page. We’ve copied your address so you can paste it there. RemoteGeeks never sees your password.
          </p>
          <div className={s.links}>
            <a href={`${site}/panel/email`}>Manage your email</a>
            <a href={`${site}/contact`}>Need help?</a>
          </div>
        </form>
        <p className={s.powered}>Powered by <a href="https://remotegeeks.com">RemoteGeeks</a></p>
      </section>
    </main>
  );
}
