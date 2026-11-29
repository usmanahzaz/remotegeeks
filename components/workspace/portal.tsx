'use client';

import { useActionState } from 'react';
import { addGoogleVerification, type DnsActionState } from '@/lib/email/actions';
import p from '@/components/panel/panel.module.css';
import x from '@/components/email/setup.module.css';

/** Paste Google's ownership TXT value; we add it to the domain's DNS where we manage it. */
export function GoogleVerificationForm({ domain }: { domain: string }) {
  const [state, action, pending] = useActionState(addGoogleVerification, {} as DnsActionState);
  return (
    <form action={action} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <input type="hidden" name="domain" value={domain} />
      <label className="field">
        <span className={p.fieldRow}><span>Google’s verification value</span><span className={p.fieldHint}>starts with google-site-verification=</span></span>
        <input name="value" className="input" placeholder="google-site-verification=…" autoComplete="off" required />
      </label>
      <button type="submit" className="btn btn--dark btn--sm" style={{ alignSelf: 'flex-start' }} disabled={pending}>{pending ? 'Adding…' : 'Add it to my DNS'}</button>
      {state.error && <div className={`${x.msg} ${x.msgErr}`} role="alert">{state.error}</div>}
      {state.ok && <div className={`${x.msg} ${x.msgOk}`} role="status">{state.ok}</div>}
    </form>
  );
}
