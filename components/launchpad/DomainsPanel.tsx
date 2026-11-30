'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { addDomain, checkDomainNow, configureDomainDns, deleteDomain, redeployApp } from '@/lib/launchpad/actions';
import type { DnsInstruction } from '@/lib/launchpad/domains';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

export type DomainView = {
  id: number;
  hostname: string;
  dnsStatus: string;
  sslStatus: string;
  verified: boolean;
  checkedAgo: string;
  instructions: DnsInstruction[];
  canAuto: boolean;
  disabledReason?: string | null;
  lastCheck?: { txtOk?: boolean; routeOk?: boolean; seen?: string[]; problems?: { code: string; text: string }[] } | null;
  /** Where the domain's DNS is hosted, with that provider's steps (null = unknown). */
  guide?: { name: string; login: string; dnsSection: string; notes: string[] } | null;
  /** For root domains: offer to add www too. */
  suggestWww?: string | null;
};

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={s.textBtn} aria-label={`Copy ${label}`} onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

const STATE: Record<string, { label: string; cls: string }> = {
  live: { label: 'Live · HTTPS active', cls: 's_live' },
  ssl: { label: 'Issuing HTTPS certificate', cls: 's_building' },
  sslError: { label: 'HTTPS problem', cls: 's_failed' },
  wrong: { label: 'DNS points elsewhere', cls: 's_failed' },
  pending: { label: 'Waiting for DNS', cls: 's_building' },
  disabled: { label: 'Disabled', cls: 's_suspended' },
};

function stateOf(d: DomainView) {
  if (d.disabledReason) return STATE.disabled;
  if (d.verified) return d.sslStatus === 'active' ? STATE.live : d.sslStatus === 'error' ? STATE.sslError : STATE.ssl;
  return d.dnsStatus === 'wrong' ? STATE.wrong : STATE.pending;
}

/** Default address + custom domains with DNS instructions, checks and one-click setup for RemoteGeeks domains. */
export function DomainsPanel({ appRef, defaultHost, domains, canManage, providerNote, allowed }: { appRef: string; defaultHost: string; domains: DomainView[]; canManage: boolean; providerNote?: string; allowed: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [host, setHost] = useState('');
  const [open, setOpen] = useState<number | null>(domains.find((d) => !d.verified)?.id ?? null);

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) return setError(r.error);
    after?.();
    router.refresh();
  });

  return (
    <div className={s.panelBody}>
      <div className={s.domainRow}>
        <span className={s.domainMain}><strong className={s.host}>{defaultHost}</strong><small>Default address · always on</small></span>
        <span className={`${s.status} ${s.s_live}`}><span className={s.statusDot} />HTTPS</span>
      </div>

      {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
      {providerNote && <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="sparkle" size={16} />{providerNote}</div>}

      {domains.map((d) => {
        const st = stateOf(d);
        const expanded = open === d.id;
        return (
          <div key={d.id} className={s.domainBox}>
            <div className={s.domainRow}>
              <span className={s.domainMain}>
                <strong className={s.host}>{d.hostname}</strong>
                <small>{d.verified ? 'Connected' : `Last checked ${d.checkedAgo}`}{d.disabledReason ? ` · ${d.disabledReason}` : ''}</small>
              </span>
              <span className={`${s.status} ${s[st.cls]}`}><span className={s.statusDot} />{st.label}</span>
              <span style={{ display: 'flex', gap: 6 }}>
                {!d.verified && <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => run(() => checkDomainNow(appRef, d.id))}>Check now</button>}
                <button type="button" className="btn btn--light btn--sm" onClick={() => setOpen(expanded ? null : d.id)} aria-expanded={expanded}>{expanded ? 'Hide DNS' : 'DNS records'}</button>
              </span>
            </div>
            {expanded && (
              <div className={s.dnsSteps}>
                {d.canAuto && !d.verified && canManage && (
                  <div className={`${p.notice} ${p.noticeInfo}`} style={{ alignItems: 'center' }}>
                    <Icon name="bolt" size={16} />
                    <span style={{ flex: 1 }}>This domain is with RemoteGeeks, so we can add these records for you.</span>
                    <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => run(() => configureDomainDns(appRef, d.id))}>Set up DNS for me</button>
                  </div>
                )}
                <p style={{ fontSize: 14 }}>{d.verified ? 'These records connect the domain. Keep them in place.' : 'Add these records where your domain’s DNS is managed (for example Cloudflare, GoDaddy or Namecheap). Changes usually show up within minutes, sometimes up to a few hours.'}</p>
                <div className={s.dnsTable} role="table" aria-label={`DNS records for ${d.hostname}`}>
                  <div className={s.dnsHead} role="row"><span role="columnheader">Type</span><span role="columnheader">Name / host</span><span role="columnheader">Value</span><span role="columnheader">Status</span></div>
                  {d.instructions.map((i) => {
                    const ok = i.type === 'TXT' ? d.lastCheck?.txtOk : d.lastCheck?.routeOk;
                    return (
                      <div key={i.type + i.name} className={s.dnsLine} role="row">
                        <span role="cell"><code>{i.type}</code></span>
                        <span role="cell"><code>{i.host}</code> <Copy text={i.host} label={`${i.type} name`} /><small>{i.why}</small></span>
                        <span role="cell"><code className={s.breakAll}>{i.value}</code> <Copy text={i.value} label={`${i.type} value`} /></span>
                        <span role="cell">{ok ? <span className={s.okText}>✓ Found</span> : <span className="muted">Not yet</span>}</span>
                      </div>
                    );
                  })}
                </div>
                {(d.lastCheck?.problems ?? []).filter((pr) => !(pr.code === 'txt_missing' && d.verified)).length > 0 && (
                  <ul className={s.problems} role="status">
                    {(d.lastCheck?.problems ?? []).filter((pr) => !(pr.code === 'txt_missing' && d.verified)).map((pr) => <li key={pr.code}>{pr.text}</li>)}
                  </ul>
                )}
                {d.guide ? (
                  <div className={s.guide}>
                    <strong>Your DNS is managed at {d.guide.name}</strong>
                    <span>{d.guide.dnsSection}{d.guide.login && <> · <a href={d.guide.login} target="_blank" rel="noreferrer noopener" className="link-inline">Open {d.guide.name}</a></>}</span>
                    {d.guide.notes.map((n) => <span key={n} className="muted">{n}</span>)}
                  </div>
                ) : (
                  <details className={s.help}>
                    <summary>Where do I add these?</summary>
                    <ul>
                      <li><strong>Cloudflare:</strong> DNS → Records → Add record. Set the proxy to <em>DNS only</em> (grey cloud) until HTTPS is active.</li>
                      <li><strong>GoDaddy:</strong> My Products → your domain → DNS → Add New Record.</li>
                      <li><strong>Namecheap:</strong> Domain List → Manage → Advanced DNS → Add New Record.</li>
                      <li>Use the “Name / host” exactly as shown. Most providers add your domain to the end automatically.</li>
                    </ul>
                  </details>
                )}
                {d.suggestWww && canManage && (
                  <div className={`${p.notice} ${p.noticeInfo}`} style={{ alignItems: 'center' }}>
                    <span style={{ flex: 1 }}>Visitors often type <strong>{d.suggestWww}</strong>. Add it too, so both work.</span>
                    <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => run(() => addDomain(appRef, d.suggestWww!))}>Add {d.suggestWww}</button>
                  </div>
                )}
                {canManage && (
                  <div className={s.actionsRow}>
                    <button type="button" className="btn btn--light btn--sm" style={{ color: '#a1281f' }} disabled={pending} onClick={() => confirm(`Remove ${d.hostname} from this app?`) && run(() => deleteDomain(appRef, d.id))}>Remove domain</button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {canManage && (allowed ? (
        <form className={s.addDomain} onSubmit={(e) => { e.preventDefault(); if (host.trim()) run(() => addDomain(appRef, host), () => setHost('')); }}>
          <input className="input" value={host} onChange={(e) => setHost(e.target.value)} placeholder="shop.example.com" aria-label="Domain to add" autoCapitalize="off" spellCheck={false} />
          <button type="submit" className="btn btn--dark btn--sm" disabled={pending || !host.trim()}><Icon name="plus" size={14} /> Add domain</button>
        </form>
      ) : <p className="muted" style={{ fontSize: 14 }}>Custom domains are included on paid plans.</p>)}
    </div>
  );
}

/** "Redeploy to apply" banner shown after variables or settings change. */
export function RedeployBanner({ appRef }: { appRef: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={`${p.notice} ${p.noticeInfo}`} style={{ alignItems: 'center' }} role="status">
      <Icon name="rocket" size={16} />
      <span style={{ flex: 1 }}>You’ve changed variables or settings since the last deploy. Redeploy to apply them.{error && <span className={p.fieldError}> {error}</span>}</span>
      <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => start(async () => { const r = await redeployApp(appRef); if (!r.ok) setError(r.error); else router.push(`/panel/launchpad/apps/${appRef}`); })}>Redeploy now</button>
    </div>
  );
}
