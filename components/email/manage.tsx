'use client';

import { useActionState, useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { addMailbox, changeSeats, openEmailAdmin, removeMailbox, resetMailboxPassword, type EmailManageState } from '@/lib/email/actions';
import { changeWorkspaceSeats } from '@/lib/workspace/actions';
import type { Mailbox } from '@/lib/suppliers/email-types';
import { formatUsd } from '@/lib/pricing/rules';
import e from './email.module.css';
import s from '@/components/domains/domains.module.css';
import p from '@/components/panel/panel.module.css';

function Msg({ state }: { state: EmailManageState }) {
  if (state.error) return <div className={`fade-in ${s.inlineMsg} ${s.inlineErr}`} role="alert">{state.error}</div>;
  if (state.ok) return <div className={`fade-in ${s.inlineMsg} ${s.inlineOk}`} role="status">{state.ok}</div>;
  return null;
}
const Spin = () => <span className={p.spinner} aria-hidden="true" />;

export function SeatsControl({ domain, seats, min, used, unit, period, canChange, product = 'email' }: { domain: string; seats: number; min: number; used: number | null; unit: number | null; period: string; canChange: boolean; product?: 'email' | 'workspace' }) {
  const [state, action, pending] = useActionState(product === 'workspace' ? changeWorkspaceSeats : changeSeats, {});
  const noun = product === 'workspace' ? 'users' : 'mailboxes';
  const [n, setN] = useState(seats);
  const floor = Math.max(min, used ?? 0);
  return (
    <form action={action} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <input type="hidden" name="domain" value={domain} />
      <div className={e.usage}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <span>{used != null ? <><strong>{used}</strong> of {seats} {noun} in use</> : <><strong>{seats}</strong> {noun} in your plan</>}</span>
          {unit != null && <span style={{ color: 'var(--muted)' }}>{formatUsd(unit * seats)} / {period}</span>}
        </div>
        {used != null && <div className={e.usageBar}><i style={{ width: `${Math.min(100, (used / Math.max(1, seats)) * 100)}%` }} /></div>}
      </div>
      {canChange && (
        <div className={e.seatsRow}>
          <div><strong>Change the number of {noun}</strong><span>{n !== seats && unit != null ? `New price: ${formatUsd(unit * n)} / ${period} (charged pro rata)` : 'Charged or credited pro rata on your next invoice.'}</span></div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div className={e.stepper}>
              <button type="button" onClick={() => setN((x) => Math.max(floor, x - 1))} disabled={n <= floor} aria-label={`One fewer of ${noun}`}>−</button>
              <input name="seats" type="number" value={n} min={floor} max={300} onChange={(ev) => setN(Math.max(1, Math.min(300, Number(ev.target.value) || 1)))} aria-label={noun} />
              <button type="button" onClick={() => setN((x) => Math.min(300, x + 1))} aria-label={`One more of ${noun}`}>+</button>
            </div>
            <button type="submit" className="btn btn--dark btn--sm" disabled={pending || n === seats}>{pending ? <><Spin />Saving…</> : 'Update'}</button>
          </div>
        </div>
      )}
      <Msg state={state} />
    </form>
  );
}

function MailboxRow({ domain, m, canManage }: { domain: string; m: Mailbox; canManage: boolean }) {
  const [open, setOpen] = useState<'reset' | 'delete' | null>(null);
  const [rs, resetAction, resetting] = useActionState(resetMailboxPassword, {});
  const [ds, deleteAction, deleting] = useActionState(removeMailbox, {});
  const initials = (m.name || m.address).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  return (
    <div className={e.mailbox}>
      <span className={e.avatar}>{initials}</span>
      <span className={e.mailboxMain}><strong>{m.address}</strong><span>{m.name ?? ''}{m.quotaGb ? ` · ${m.quotaGb} GB` : ''}{m.status === 'suspended' ? ' · suspended' : ''}</span></span>
      {canManage && (
        <span style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setOpen(open === 'reset' ? null : 'reset')}>Reset password</button>
          <button type="button" className={s.remove} onClick={() => setOpen(open === 'delete' ? null : 'delete')} aria-label={`Delete ${m.address}`}><Icon name="close" size={15} strokeWidth={2} /></button>
        </span>
      )}
      {open === 'reset' && (
        <form action={resetAction} className={`fade-in ${e.inlineForm}`}>
          <input type="hidden" name="domain" value={domain} /><input type="hidden" name="address" value={m.address} />
          <input name="password" type="password" placeholder="New password (10+ characters)" autoComplete="new-password" required />
          <button type="submit" className="btn btn--dark btn--sm" disabled={resetting}>{resetting ? <><Spin />Saving…</> : 'Set password'}</button>
        </form>
      )}
      {open === 'delete' && (
        <form action={deleteAction} className={`fade-in ${e.inlineForm}`}>
          <input type="hidden" name="domain" value={domain} /><input type="hidden" name="address" value={m.address} />
          <input name="confirm" placeholder={`Type ${m.address} to delete it and its email`} autoComplete="off" required />
          <button type="submit" className="btn btn--sm" style={{ background: '#a1281f', color: '#fff' }} disabled={deleting}>{deleting ? <><Spin />Deleting…</> : 'Delete mailbox'}</button>
        </form>
      )}
      {(rs.error || rs.ok || ds.error) && <div style={{ width: '100%' }}><Msg state={rs.error || rs.ok ? rs : ds} /></div>}
    </div>
  );
}

export function Mailboxes({ domain, mailboxes, seats, canManage }: { domain: string; mailboxes: Mailbox[]; seats: number; canManage: boolean }) {
  const [state, action, pending] = useActionState(addMailbox, {});
  const full = mailboxes.length >= seats;
  return (
    <>
      {mailboxes.length === 0 ? (
        <div style={{ padding: 20, fontSize: 14, color: 'var(--muted)' }}>No mailboxes yet. Create the first one below — for example your own address.</div>
      ) : mailboxes.map((m) => <MailboxRow key={m.address} domain={domain} m={m} canManage={canManage} />)}
      {canManage && (full ? (
        <div className={s.inlineMsg} style={{ color: 'var(--muted)', borderTop: '1px solid var(--line)' }}>All {seats} mailboxes are in use. Add more above to create another.</div>
      ) : (
        <form action={action} className={e.addForm}>
          <input type="hidden" name="domain" value={domain} />
          <label className={s.small}>Address<span className={e.addressInput}><input name="localPart" placeholder="name" autoComplete="off" required /><span>@{domain}</span></span></label>
          <label className={s.small}>Name<input name="name" placeholder="Their full name" autoComplete="off" required /></label>
          <label className={s.small}>Password<input name="password" type="password" placeholder="10+ characters" autoComplete="new-password" required /></label>
          <button type="submit" className="btn btn--dark btn--sm" disabled={pending}>{pending ? <><Spin />Creating…</> : 'Create mailbox'}</button>
        </form>
      ))}
      <Msg state={state} />
    </>
  );
}

export function EmailAdminButton({ domain }: { domain: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 6 }}>
      <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => start(async () => { const r = await openEmailAdmin(domain); if (r.url) window.open(r.url, '_blank', 'noopener'); else setError(r.error ?? null); })}>
        {pending ? <><Spin />Opening…</> : <>Open in a new tab <Icon name="arrow" size={14} className="arrow" /></>}
      </button>
      {error && <span className={s.inlineErr} style={{ fontSize: 13 }}>{error}</span>}
    </span>
  );
}
