'use client';

import { useActionState, useOptimistic, useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { Field, Submit } from '@/components/panel/forms';
import { changeDnsRecord, revealAuthCode, toggleDomainSetting, updateNameservers, type ManageState } from '@/lib/domains/actions';
import type { DnsRecord } from '@/lib/suppliers/types';
import s from './domains.module.css';

function Msg({ state }: { state: ManageState }) {
  if (state.error) return <div className={`fade-in ${s.inlineMsg} ${s.inlineErr}`} role="alert">{state.error}</div>;
  if (state.ok) return <div className={`fade-in ${s.inlineMsg} ${s.inlineOk}`} role="status">{state.ok}</div>;
  return null;
}

/** An on/off setting that flips instantly and rolls back if the server refuses. */
export function SettingSwitch({ domain, setting, title, text, value, disabled }: { domain: string; setting: 'locked' | 'privacy' | 'autoRenew'; title: string; text: string; value: boolean; disabled?: boolean }) {
  const [shown, setShown] = useOptimistic(value);
  const [state, setState] = useState<ManageState>({});
  const [pending, start] = useTransition();
  const flip = () =>
    start(async () => {
      setShown(!shown);
      const fd = new FormData();
      fd.set('domain', domain); fd.set('setting', setting); fd.set('value', !shown ? 'on' : 'off');
      setState(await toggleDomainSetting({}, fd));
    });
  return (
    <>
      <div className={s.setting}>
        <div><strong>{title}</strong><span>{text}</span></div>
        <button type="button" role="switch" aria-checked={shown} aria-label={title} className={s.switch} onClick={flip} disabled={pending || disabled} />
      </div>
      <Msg state={state} />
    </>
  );
}

export function NameserversForm({ domain, current, mode, hasDefaultDns, disabled }: { domain: string; current: string[]; mode: string; hasDefaultDns: boolean; disabled?: boolean }) {
  const [state, action] = useActionState(updateNameservers, {});
  const [nsMode, setNsMode] = useState(mode === 'supplier' && hasDefaultDns ? 'supplier' : 'custom');
  return (
    <form action={action} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <input type="hidden" name="domain" value={domain} />
      <div className={s.choice}>
        {hasDefaultDns && <label><input type="radio" name="nsMode" value="supplier" checked={nsMode === 'supplier'} onChange={() => setNsMode('supplier')} disabled={disabled} /><span>RemoteGeeks DNS<small>Manage DNS records below.</small></span></label>}
        <label><input type="radio" name="nsMode" value="custom" checked={nsMode === 'custom'} onChange={() => setNsMode('custom')} disabled={disabled} /><span>Custom nameservers<small>Cloudflare, your web host or another DNS provider.</small></span></label>
      </div>
      {nsMode === 'custom' && (
        <div className={s.grid2}>
          {[0, 1, 2, 3].map((i) => <Field key={i} name={`ns${i + 1}`} label={`Nameserver ${i + 1}${i > 1 ? ' (optional)' : ''}`} defaultValue={mode === 'custom' ? current[i] : ''} placeholder={`ns${i + 1}.example.com`} autoComplete="off" readOnly={disabled} />)}
        </div>
      )}
      {!disabled && <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Submit block={false} pendingLabel="Saving…">Save nameservers</Submit></div>}
      {state.error && <span className={s.inlineErr} role="alert" style={{ fontSize: 13 }}>{state.error}</span>}
      {state.ok && <span className={s.inlineOk} role="status" style={{ fontSize: 13 }}>{state.ok}</span>}
    </form>
  );
}

export function AuthCode({ domain, disabled }: { domain: string; disabled?: boolean }) {
  const [state, action] = useActionState(revealAuthCode, {});
  return (
    <form action={action} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <input type="hidden" name="domain" value={domain} />
      {state.authCode ? (
        <>
          <span className={s.code}>{state.authCode}</span>
          <span className={s.fine}>Give this code to the new registrar. Turn off the transfer lock first, and keep the code private.</span>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, color: 'var(--muted)' }}>Moving this domain to another registrar? You’ll need its transfer code.</span>
          <Submit block={false} variant="light" pendingLabel="Getting code…">{disabled ? 'Owners only' : 'Show transfer code'}</Submit>
        </div>
      )}
      {state.error && <span className={s.inlineErr} role="alert" style={{ fontSize: 13 }}>{state.error}</span>}
    </form>
  );
}

export function DnsRecords({ domain, records, disabled, cloudflare }: { domain: string; records: (DnsRecord & { proxied?: boolean })[]; disabled?: boolean; cloudflare?: boolean }) {
  const [state, action] = useActionState(changeDnsRecord, {});
  const [type, setType] = useState<DnsRecord['type']>('A');
  const [del, delAction] = useActionState(changeDnsRecord, {});
  const hint: Record<DnsRecord['type'], string> = { A: '192.0.2.10', AAAA: '2001:db8::1', CNAME: 'target.example.com', MX: 'mail.example.com', TXT: 'v=spf1 include:… ~all' };
  return (
    <>
      {records.length === 0 ? (
        <div style={{ padding: 20, fontSize: 14, color: 'var(--muted)' }}>No records yet. Add one below — for example an A record pointing @ to your website’s server.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className={s.dnsTable}>
            <thead><tr><th>Type</th><th>Name</th><th>Value</th><th>{cloudflare ? 'Proxy' : 'TTL'}</th><th /></tr></thead>
            <tbody>
              {records.map((r) => (
                <tr key={`${r.type}-${r.host}-${r.value}`}>
                  <td><span className={s.dnsType}>{r.type}</span></td>
                  <td>{r.host === '@' ? <>@ <span style={{ color: 'var(--faint)', fontSize: 12 }}>({domain})</span></> : r.host}</td>
                  <td>{r.type === 'MX' && r.priority != null ? `${r.priority} ` : ''}{r.value}</td>
                  <td>{cloudflare ? (r.proxied ? <span className={s.proxied}>Proxied</span> : <span className={s.dnsOnly}>DNS only</span>) : r.ttl}</td>
                  <td style={{ textAlign: 'right' }}>
                    {!disabled && (
                      <form action={delAction}>
                        <input type="hidden" name="domain" value={domain} /><input type="hidden" name="op" value="delete" />
                        <input type="hidden" name="type" value={r.type} /><input type="hidden" name="host" value={r.host} /><input type="hidden" name="value" value={r.value} />
                        <button type="submit" className={s.remove} aria-label={`Delete ${r.type} record ${r.host}`}><Icon name="close" size={15} strokeWidth={2} /></button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Msg state={del} />
      {!disabled && (
        <form action={action} className={s.dnsForm}>
          <input type="hidden" name="domain" value={domain} /><input type="hidden" name="op" value="add" />
          <label className={s.small}>Type
            <select name="type" value={type} onChange={(e) => setType(e.target.value as DnsRecord['type'])}>
              {(['A', 'AAAA', 'CNAME', 'MX', 'TXT'] as const).map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className={s.small}>Name<input name="host" placeholder="@ or www" autoComplete="off" /></label>
          <label className={s.small}>{type === 'MX' ? 'Mail server' : 'Value'}<input name="value" placeholder={hint[type]} autoComplete="off" required /></label>
          {type === 'MX' ? <label className={s.small}>Priority<input name="priority" type="number" defaultValue={10} min={0} /></label>
            : cloudflare && (type === 'A' || type === 'AAAA' || type === 'CNAME') ? <label className={s.small} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 38 }}><input name="proxied" type="checkbox" style={{ width: 16, height: 16 }} />Proxy</label>
            : <label className={s.small}>TTL<input name="ttl" type="number" defaultValue={3600} min={300} /></label>}
          <Submit block={false} pendingLabel="Adding…">Add</Submit>
        </form>
      )}
      <Msg state={state} />
    </>
  );
}
