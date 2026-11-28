'use client';

import { useActionState } from 'react';
import { Icon } from '@/components/Icon';
import { addCloudflareToken, checkCloudflareNow, connectDomainToCloudflare, removeCloudflareConnection, type CfState } from '@/lib/cloudflare/actions';
import s from './domains.module.css';
import p from '@/components/panel/panel.module.css';

const Spin = () => <span className={p.spinner} aria-hidden="true" />;
function Msg({ state }: { state: CfState }) {
  if (state.error) return <div className={`fade-in ${s.inlineMsg} ${s.inlineErr}`} role="alert">{state.error}</div>;
  if (state.ok) return <div className={`fade-in ${s.inlineMsg} ${s.inlineOk}`} role="status">{state.ok}</div>;
  return null;
}

/** Paste a Cloudflare API token (with the exact steps to create one). */
export function CloudflareTokenForm({ returnTo }: { returnTo: string }) {
  const [state, action, pending] = useActionState(addCloudflareToken, {});
  return (
    <form action={action} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <ol className={s.cfSteps}>
        <li>In Cloudflare, open <a href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noopener noreferrer" className="link-inline">My Profile → API Tokens</a> and choose <strong>Create Token</strong>.</li>
        <li>Use <strong>Create Custom Token</strong> with two permissions: <code>Zone · Zone · Edit</code> and <code>Zone · DNS · Edit</code>, for <strong>All zones</strong> in your account.</li>
        <li>Create it, copy the token and paste it below. We store it encrypted and only use it for your domains.</li>
      </ol>
      <div className={s.grid2}>
        <label className={s.small}>API token<input name="token" type="password" autoComplete="off" placeholder="Paste your Cloudflare API token" required /></label>
        <label className={s.small}>Account ID (only if asked)<input name="accountId" autoComplete="off" placeholder="Optional" /></label>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn--dark btn--sm" disabled={pending}>{pending ? <><Spin />Checking token…</> : 'Connect Cloudflare'}</button>
      </div>
      <Msg state={state} />
    </form>
  );
}

/** Domain page: connect this domain to Cloudflare, or show its status once connected. */
export function CloudflarePanel({ domain, dnsMode, status, nameservers, connections, canManage }: {
  domain: string; dnsMode: string; status?: string | null; nameservers: string[]; connections: { id: number; name: string }[]; canManage: boolean;
}) {
  const [cs, connect, connecting] = useActionState(connectDomainToCloudflare, {});
  const [ks, check, checking] = useActionState(checkCloudflareNow, {});

  if (dnsMode === 'cloudflare') {
    const active = status === 'active';
    return (
      <>
        <div className={s.cfStatus}>
          <span className={`${s.cfDot} ${active ? s.cfActive : s.cfPending}`} />
          <div>
            <strong>{active ? 'Connected to Cloudflare' : 'Waiting for Cloudflare'}</strong>
            <span>{active ? 'Cloudflare serves DNS for this domain. Manage records below or in Cloudflare.' : 'We’ve switched the nameservers. Cloudflare usually picks this up within minutes, sometimes a few hours — we’ll email you.'}</span>
          </div>
          {!active && (
            <form action={check}><input type="hidden" name="domain" value={domain} /><button type="submit" className="btn btn--light btn--sm" disabled={checking}>{checking ? <><Spin />Checking…</> : 'Check now'}</button></form>
          )}
        </div>
        <div className={s.cfNs}>
          {nameservers.map((n) => <code key={n}>{n}</code>)}
        </div>
        <Msg state={ks} />
      </>
    );
  }

  if (!canManage) return <div style={{ padding: 20, fontSize: 14, color: 'var(--muted)' }}>Owners and developers can connect this domain to Cloudflare.</div>;
  if (!connections.length) {
    return (
      <>
        <div style={{ padding: '18px 20px 0', fontSize: 14, color: 'var(--muted)' }}>Use Cloudflare for DNS, caching and protection. Connect your Cloudflare account once, then add domains with one click.</div>
        <CloudflareTokenForm returnTo={`/panel/domains/${domain}`} />
      </>
    );
  }
  return (
    <form action={connect} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <input type="hidden" name="domain" value={domain} />
      <p style={{ fontSize: 14, color: 'var(--muted)', lineHeight: 1.55 }}>
        We’ll add <strong style={{ color: 'var(--ink)' }}>{domain}</strong> to your Cloudflare account, copy its current DNS records so your website and email keep working, and switch its nameservers to Cloudflare. No copying and pasting.
      </p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <label className={s.small} style={{ minWidth: 240 }}>Cloudflare account
          <select name="connection" defaultValue={connections[0].id}>{connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
        <button type="submit" className="btn btn--dark btn--sm" disabled={connecting}>{connecting ? <><Spin />Connecting…</> : <>Add to Cloudflare <Icon name="arrow" size={14} className="arrow" /></>}</button>
      </div>
      <Msg state={cs} />
    </form>
  );
}

/** Account settings: connected Cloudflare accounts. */
export function CloudflareConnections({ connections, isOwner }: { connections: { id: number; name: string; last4: string | null; usedBy: number }[]; isOwner: boolean }) {
  const [state, remove, removing] = useActionState(removeCloudflareConnection, {});
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {connections.map((c) => (
        <div key={c.id} className={s.setting}>
          <div><strong>{c.name}</strong><span>Token ending {c.last4 ?? '••••'} · {c.usedBy ? `${c.usedBy} domain${c.usedBy > 1 ? 's' : ''}` : 'no domains yet'}</span></div>
          {isOwner && (
            <form action={remove}><input type="hidden" name="connection" value={c.id} /><button type="submit" className="btn btn--light btn--sm" disabled={removing}>Remove</button></form>
          )}
        </div>
      ))}
      <Msg state={state} />
    </div>
  );
}
