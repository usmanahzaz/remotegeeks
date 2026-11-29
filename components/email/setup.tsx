'use client';

import { useActionState, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { CloudflareTokenForm } from '@/components/domains/cloudflare';
import { configureDns, scanDnsNow, type DnsActionState } from '@/lib/email/actions';
import type { RecordCheck } from '@/lib/email/dns';
import type { Detection, Stage } from '@/lib/email/setup';
import x from './setup.module.css';
import p from '@/components/panel/panel.module.css';

const Spin = () => <span className={p.spinner} aria-hidden="true" />;

function Msg({ state }: { state: DnsActionState }) {
  if (state.error) return <div className={`fade-in ${x.msg} ${x.msgErr}`} role="alert">{state.error}</div>;
  if (state.ok) return <div className={`fade-in ${x.msg} ${x.msgOk}`} role="status">{state.ok}</div>;
  return null;
}

/** Small copy-to-clipboard button for DNS values. */
export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={x.copy} aria-label={`${label}: ${value}`} onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ } }}>
      {done ? <><Icon name="check" size={12} strokeWidth={2.6} />Copied</> : 'Copy'}
    </button>
  );
}

/** Formats in the visitor's own locale and time zone (after load, so server and browser HTML match). */
function LocalTime({ iso }: { iso?: string | null }) {
  const [text, setText] = useState('');
  useEffect(() => { setText(iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'just now'); }, [iso]);
  return <span suppressHydrationWarning>{text || '…'}</span>;
}

const STEPS: { key: string; label: string }[] = [
  { key: 'provisioned', label: 'Email provisioned' },
  { key: 'detected', label: 'DNS provider detected' },
  { key: 'configured', label: 'DNS records added' },
  { key: 'verified', label: 'DNS verified' },
  { key: 'ready', label: 'Ready to use' },
];

/** Setup progress: each step only ticks once it's actually true. */
export function SetupTracker({ provisioned, detected, stage }: { provisioned: boolean; detected: boolean; stage: Stage }) {
  const done = {
    provisioned,
    detected: provisioned && detected,
    configured: stage === 'dns_saved' || stage === 'ready',
    verified: stage === 'ready',
    ready: stage === 'ready',
  } as Record<string, boolean>;
  const current = STEPS.findIndex((s) => !done[s.key]);
  return (
    <ol className={x.tracker} aria-label="Email setup progress">
      {STEPS.map((s, i) => (
        <li key={s.key} className={`${x.step} ${done[s.key] ? x.stepDone : i === current ? x.stepNow : ''}`}>
          <span className={x.stepDot}>{done[s.key] ? <Icon name="check" size={13} strokeWidth={2.8} /> : i + 1}</span>
          <span className={x.stepLabel}>{s.label}{i === current && s.key === 'configured' && stage === 'dns_needed' ? <small>Waiting for DNS records</small> : null}{i === current && s.key === 'verified' ? <small>Waiting for DNS to update</small> : null}</span>
        </li>
      ))}
    </ol>
  );
}

const STATE_LABEL: Record<RecordCheck['state'], string> = { ok: 'Verified', pending: 'Saved — updating', missing: 'Missing', conflict: 'Needs attention' };

function StatusChip({ c }: { c: RecordCheck }) {
  const cls = c.state === 'ok' ? x.chipOk : c.state === 'pending' ? x.chipWait : c.state === 'missing' ? (c.required ? x.chipBad : x.chipWait) : x.chipWait;
  return <span className={`${x.chip} ${cls}`}>{!c.required && c.state === 'missing' ? 'Optional' : STATE_LABEL[c.state]}</span>;
}

/** Records table: every value copyable, purpose explained, required vs optional. */
export function RecordsTable({ domain, checks }: { domain: string; checks: RecordCheck[] }) {
  return (
    <div className={x.records} role="table" aria-label="DNS records for email">
      <div className={`${x.recRow} ${x.recHead}`} role="row">
        <span role="columnheader">Type</span><span role="columnheader">Host / Name</span><span role="columnheader">Value</span><span role="columnheader">Priority</span><span role="columnheader">TTL</span><span role="columnheader">Status</span>
      </div>
      {checks.map((c, i) => (
        <div key={i} className={x.recRow} role="row">
          <span role="cell"><span className={x.type}>{c.type}</span></span>
          <span role="cell" className={x.cellCopy}><code>{c.host}</code><CopyButton value={c.host} label="Copy host" /></span>
          <span role="cell" className={x.cellValue}>
            <span className={x.cellCopy}><code className={x.value}>{c.value}</code><CopyButton value={c.value} label="Copy value" /></span>
            <small>{c.why}{c.required ? '' : ' Optional, but recommended.'}</small>
            {c.note && <small className={x.note}>{c.note}</small>}
          </span>
          <span role="cell">{c.priority ?? '—'}</span>
          <span role="cell">Auto / 1 hour</span>
          <span role="cell"><StatusChip c={c} /></span>
        </div>
      ))}
      <p className={x.hostHint}>“@” means the domain itself ({domain}). Some providers want the host left blank instead, or the full name (e.g. <code>_dmarc.{domain}</code>).</p>
    </div>
  );
}

type Guide = { login: string; dnsSection: string; notes?: string[] };

/** Step-by-step instructions for adding the records at the customer's DNS provider. */
export function ProviderGuide({ providerName, guide, domain, spfInclude = 'include:spf.titan.email' }: { providerName: string | null; guide: Guide; domain: string; spfInclude?: string }) {
  const where = providerName ?? 'your DNS provider';
  return (
    <ol className={x.guide}>
      <li><b>Sign in to {where}.</b>{guide.login ? <> Go to <a href={guide.login} target="_blank" rel="noopener noreferrer" className="link-inline">{guide.login.replace(/^https?:\/\//, '')}</a>.</> : ' This is usually where you bought the domain or host your website.'}</li>
      <li><b>Open the DNS settings for {domain}.</b> {guide.dnsSection}.</li>
      <li><b>Add each record in the table above.</b> Choose the type, then copy the host and value exactly. Use the priority shown for MX records and leave TTL on Auto (or 1 hour).</li>
      <li><b>Keep only one SPF record.</b> If an SPF record (starting <code>v=spf1</code>) already exists, edit it to add <code>{spfInclude}</code> instead of creating a second one.</li>
      <li><b>Save your changes</b>, then come back here and press <b>Scan DNS again</b>. Most providers update within minutes; some take a few hours.</li>
      {guide.notes?.map((n) => <li key={n}><b>Tip:</b> {n}</li>)}
    </ol>
  );
}

/** Provider card + the right action for where the domain's DNS lives. */
export function DnsSetupPanel({ domain, detection, checks, otherMx, checkedAt, canManage, guide, error, product = 'email' }: {
  domain: string; detection: Detection; checks: RecordCheck[]; otherMx: string[]; checkedAt?: string | null; canManage: boolean; guide: Guide; error?: string; product?: 'email' | 'workspace';
}) {
  const basePath = product === 'workspace' ? `/panel/workspace/${domain}` : `/panel/email/${domain}`;
  const [scan, scanAction, scanning] = useActionState(scanDnsNow, {});
  const [fix, fixAction, fixing] = useActionState(configureDns, {});
  const [showGuide, setShowGuide] = useState(!detection.canConfigure);
  const [showCf, setShowCf] = useState(false);
  const todo = checks.filter((c) => c.state === 'missing' || c.state === 'conflict');
  const verified = checks.filter((c) => c.required && (c.state === 'ok' || (c.purpose === 'MX' && c.state === 'conflict'))).length;
  const requiredCount = checks.filter((c) => c.required).length;
  const pending = checks.some((c) => c.state === 'pending');
  const name = detection.provider?.name ?? null;
  const needMx = fix.needsMxConfirm ?? (otherMx.length ? otherMx : null);

  const status =
    detection.hosting === 'remotegeeks' ? 'Managed by RemoteGeeks'
    : detection.hosting === 'cloudflare' ? (detection.cloudflare?.connected ? `Connected${detection.cloudflare.accountName ? ` · ${detection.cloudflare.accountName}` : ''}` : 'Cloudflare detected — not connected')
    : detection.hosting === 'external' ? 'External DNS hosting'
    : 'Not detected';

  return (
    <div className={x.panel}>
      <div className={x.providerCard}>
        <div className={x.providerInfo}>
          <span className={x.kicker}>DNS provider</span>
          <strong className={x.providerName}>{name ?? (detection.hosting === 'unknown' ? 'Not found' : 'Unrecognised provider')}</strong>
          <span className={x.providerSub}>
            {detection.nameservers.length ? <>Detected automatically from your domain’s nameservers: <code>{detection.nameservers.slice(0, 2).join(', ')}</code></> : 'We couldn’t find nameservers for this domain. Check it’s registered and spelled correctly.'}
          </span>
          <span className={x.metaRow}>
            <span><i className={`${x.dot} ${detection.canConfigure ? x.dotOk : x.dotWait}`} />{status}</span>
            {requiredCount > 0 && <span>{verified}/{requiredCount} required records verified</span>}
            {detection.registeredHere && detection.hosting !== 'remotegeeks' && <span>Registered with RemoteGeeks, DNS hosted elsewhere</span>}
          </span>
        </div>
        <div className={x.providerActions}>
          {detection.canConfigure && canManage && todo.length > 0 && (
            <form action={fixAction}>
              <input type="hidden" name="domain" value={domain} /><input type="hidden" name="product" value={product} />
              {needMx && needMx.length > 0 && (
                <label className={x.mxConfirm}>
                  <input type="checkbox" name="replaceMx" />
                  <span>Replace my current mail servers (<code>{needMx.join(', ')}</code>). Email stops going to the old provider.</span>
                </label>
              )}
              <button type="submit" className="btn btn--accent btn--sm" disabled={fixing}>{fixing ? <><Spin />Adding records…</> : 'Add DNS records'}</button>
            </form>
          )}
          <button type="button" className="btn btn--light btn--sm" onClick={() => setShowGuide((v) => !v)}>{showGuide ? 'Hide instructions' : detection.canConfigure ? 'Set up manually instead' : 'View DNS instructions'}</button>
        </div>
      </div>

      {detection.hosting === 'remotegeeks' && (
        <div className={x.callout}>
          <Icon name="check" size={18} />
          <span>{todo.length ? <>Your domain uses <b>RemoteGeeks DNS</b>, so we can add these records for you{canManage ? ' — press “Add DNS records”' : ''}. New email plans are set up automatically.</> : <>Your domain uses <b>RemoteGeeks DNS</b> — we’ve added your email records for you.</>}</span>
        </div>
      )}
      {detection.hosting === 'cloudflare' && !detection.cloudflare?.connected && (
        <div className={x.callout}>
          <Icon name="cloud" size={18} />
          <span>Your domain’s DNS is managed in <b>Cloudflare</b>. Add the records below in your Cloudflare dashboard and set each one to <b>DNS only</b> (grey cloud). Then press “Scan DNS again”.
            {canManage && <> <button type="button" className={x.linkBtn} onClick={() => setShowCf((v) => !v)}>{showCf ? 'Hide advanced option' : 'Advanced: let us add them with a Cloudflare API token'}</button></>}
          </span>
        </div>
      )}
      {showCf && <div className={`fade-in ${x.cfBox}`}><CloudflareTokenForm returnTo={basePath} /></div>}
      {detection.hosting === 'unknown' || (detection.hosting === 'external' && !name) ? (
        <div className={x.callout}><Icon name="search" size={18} /><span>We couldn’t identify your DNS provider. It’s usually where you bought the domain. Follow the steps below at that provider, or contact support and we’ll help.</span></div>
      ) : null}
      {otherMx.length > 0 && !detection.canConfigure && (
        <div className={`${x.callout} ${x.warn}`}><Icon name="shield" size={18} /><span>Your domain currently delivers email to <code>{otherMx.join(', ')}</code>. When you add our MX records, remove those old ones — but only once you’re ready to switch, as changing MX records moves where new email arrives.</span></div>
      )}

      <Msg state={fix} />
      {error && <div className={`${x.msg} ${x.msgErr}`}>{error}</div>}

      {checks.length > 0 && <RecordsTable domain={domain} checks={checks} />}
      {showGuide && <div className="fade-in"><ProviderGuide providerName={name} guide={guide} domain={domain} spfInclude={checks.find((c) => c.purpose === 'SPF')?.value.match(/include:\S+/)?.[0]} /></div>}

      <form action={scanAction} className={x.scanRow}>
        <input type="hidden" name="domain" value={domain} /><input type="hidden" name="product" value={product} />
        <span className={x.checked}>
          {pending ? 'Your DNS changes haven’t reached every DNS server yet. We’ll check again shortly. · ' : ''}
          Last checked: <LocalTime iso={checkedAt} />
        </span>
        <button type="submit" className="btn btn--light btn--sm" disabled={scanning}>{scanning ? <><Spin />Scanning…</> : 'Scan DNS again'}</button>
      </form>
      <Msg state={scan} />
    </div>
  );
}
