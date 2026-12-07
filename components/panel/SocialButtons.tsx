'use client';

import { useState } from 'react';
import type { Provider } from '@/lib/auth/social';
import s from './panel.module.css';
import x from './social.module.css';

/** Brand marks (Google's four-colour G, GitHub's Octocat, LinkedIn's "in"), drawn inline: no extra requests. */
export function ProviderMark({ provider, size = 18 }: { provider: Provider; size?: number }) {
  if (provider === 'google') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    );
  }
  if (provider === 'github') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#0A66C2" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 4.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

const LABEL: Record<Provider, string> = { google: 'Google', github: 'GitHub', linkedin: 'LinkedIn' };

/**
 * "Continue with Google / GitHub / LinkedIn": plain forms that POST to /api/auth/<provider>/start (they work without
 * JavaScript too). Only the providers whose keys are set are passed in.
 */
export function SocialButtons({ providers, from, next, mode = 'signin', verb = 'Continue with', size = 'block' }: {
  providers: Provider[];
  from: 'login' | 'signup' | 'settings';
  next?: string;
  mode?: 'signin' | 'link' | 'reauth';
  verb?: string;
  size?: 'block' | 'sm';
}) {
  const [busy, setBusy] = useState<Provider | null>(null);
  if (!providers.length) return null;
  return (
    <div className={size === 'block' ? x.stack : x.row}>
      {providers.map((p) => (
        <form key={p} method="post" action={`/api/auth/${p}/start`} onSubmit={() => setBusy(p)}>
          <input type="hidden" name="from" value={from} />
          <input type="hidden" name="mode" value={mode} />
          {next && <input type="hidden" name="next" value={next} />}
          <button type="submit" className={`btn btn--light ${size === 'block' ? `btn--block ${x.button}` : 'btn--sm'}`} disabled={busy !== null} aria-busy={busy === p}>
            {busy === p ? <span className={s.spinner} aria-hidden="true" /> : <ProviderMark provider={p} />}
            {verb} {LABEL[p]}
          </button>
        </form>
      ))}
    </div>
  );
}
