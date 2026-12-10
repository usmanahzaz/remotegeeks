'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { DomainSearch } from '@/components/domains/DomainSearch';
import { CheckoutForm } from '@/components/domains/CheckoutForm';
import { lineTotal, useCart } from '@/components/domains/cart';
import { EmailCheckout } from '@/components/email/EmailCheckout';
import { formatUsd } from '@/lib/pricing/rules';
import { ADDONS } from '@/lib/build/addons';
import { checkSiteDomain, connectSiteDomain, fixSiteDomainDns, launchData, noteAddonInterest, removeSiteDomain, type LaunchData, type SiteDomain } from '@/lib/build/launch-actions';
import { BuildIcon, type BuildIconName } from './BuildIcon';
import l from './launch.module.css';

/**
 * The builder's Launchpad and Add-ons tabs. Domains, Premium Email and Google Workspace are the portal's own products:
 * the popups show the portal's own search and checkout, so prices, the cart, orders and invoices are the same.
 */

type Modal = null | 'domain' | 'checkout' | 'email' | 'workspace' | 'connect';

/** Domains bought from the builder that should be connected to the site once they're registered (this browser only). */
const PENDING = 'rg-build-connect';
type Pending = Record<string, string[]>;
const readPending = (): Pending => { try { return JSON.parse(localStorage.getItem(PENDING) ?? '{}') as Pending; } catch { return {}; } };
const writePending = (p: Pending) => { try { localStorage.setItem(PENDING, JSON.stringify(p)); } catch { /* private mode */ } };

function useLaunchData(projectId: number) {
  const [data, setData] = useState<LaunchData | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await launchData(projectId).catch(() => null);
    if (!r?.ok) { setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    setError('');
    setData(r.data);
  }, [projectId]);
  useEffect(() => { void load(); }, [load]);
  return { data, setData, error, reload: load };
}

export function LaunchPanel({ projectId, live, onGoLive }: { projectId: number; live: boolean; onGoLive: () => void }) {
  const { data, setData, error, reload } = useLaunchData(projectId);
  const [modal, setModal] = useState<Modal>(null);
  const [connectTo, setConnectTo] = useState('');
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState<string[]>([]);
  const cart = useCart();

  // Reload when the site goes live (connecting needs a live site)
  const wasLive = useRef(live);
  useEffect(() => { if (live && !wasLive.current) void reload(); wasLive.current = live; }, [live, reload]);
  useEffect(() => { setPending(readPending()[projectId] ?? []); }, [projectId, modal]);

  if (error && !data) return <div className={l.panel}><p className={l.error} role="alert">{error} <button type="button" className={l.textBtn} onClick={() => void reload()}>Try again</button></p></div>;
  if (!data) return <div className={l.panel} aria-busy="true"><p className={l.muted}><span className={l.spinner} aria-hidden="true" />Loading your products…</p></div>;

  const setDomains = (domains: SiteDomain[]) => setData({ ...data, siteDomains: domains });
  const run = async (key: string, fn: () => Promise<{ ok: true; domains: SiteDomain[] } | { ok: false; error: string } | null>) => {
    setBusy(key);
    setActionError('');
    const r = await fn().catch(() => null);
    setBusy('');
    if (!r?.ok) { setActionError(r?.error ?? 'We couldn’t reach the server. Try again.'); return false; }
    setDomains(r.domains);
    return true;
  };
  const connect = async (host: string) => {
    const ok = await run(`connect:${host}`, () => connectSiteDomain(projectId, host));
    if (ok) {
      const p = readPending();
      p[projectId] = (p[projectId] ?? []).filter((d) => d !== host);
      writePending(p);
      setPending(p[projectId]);
      setModal(null);
    }
  };
  const forget = (host: string) => {
    const p = readPending();
    p[projectId] = (p[projectId] ?? []).filter((d) => d !== host);
    writePending(p);
    setPending(p[projectId]);
  };

  const onSite = new Set(data.siteDomains.map((d) => d.hostname));
  const owned = new Set(data.domains.map((d) => d.name));
  const ready = pending.filter((d) => owned.has(d) && !onSite.has(d));
  // Paid for and being registered; names still only in the cart aren't mentioned
  const registering = pending.filter((d) => !owned.has(d) && data.registering.includes(d));
  const cheapestEmail = data.emailPlans.length ? Math.min(...data.emailPlans.map((p) => p.monthly)) : null;
  const cheapestWorkspace = data.workspacePlans.length ? Math.min(...data.workspacePlans.map((p) => p.monthly)) : null;
  const cartTotal = cart.lines.reduce((sum, x) => sum + lineTotal(x), 0);
  const canConnectNow = data.canConnect && data.canManage && live;

  return (
    <div className={l.panel}>
      <p className={l.lead}>Your RemoteGeeks products, right here. Same prices and checkout as your portal, and everything you buy shows there too.</p>
      {actionError && <p className={l.error} role="alert">{actionError}</p>}

      {ready.map((d) => (
        <div key={d} className={l.ready} role="status">
          <Icon name="check" size={16} strokeWidth={2.2} />
          <span><strong>{d}</strong> is registered. Connect it to this site?</span>
          {canConnectNow
            ? <button type="button" className="btn btn--dark btn--sm" disabled={!!busy} onClick={() => void connect(d)}>{busy === `connect:${d}` ? 'Connecting…' : 'Connect'}</button>
            : <span className={l.muted}>{!live ? 'Put the site live first.' : 'Needs the Starter plan.'}</span>}
          <button type="button" className={l.textBtn} onClick={() => forget(d)}>Not now</button>
        </div>
      ))}
      {registering.length > 0 && (
        <p className={l.muted} role="status"><span className={l.spinner} aria-hidden="true" />Registering {registering.join(', ')}. We’ll offer to connect it here when it’s ready. <button type="button" className={l.textBtn} onClick={() => void reload()}>Check now</button></p>
      )}

      {/* ---------- This site ---------- */}
      <section className={l.section}>
        <h3 className={l.label}>This site’s address</h3>
        <div className={l.card}>
          <div className={l.row}>
            <span className={l.icon}><Icon name="globe" size={18} /></span>
            <div className={l.grow}>
              {data.site.url && live
                ? <a href={data.site.url} target="_blank" rel="noopener noreferrer" className={l.strong}>{data.site.url.replace(/^https:\/\//, '')}</a>
                : <span className={l.strong}>Not live yet</span>}
              <span className={l.sub}>{live ? 'Free RemoteGeeks address' : 'Put the site live to get its address'}</span>
            </div>
            {!live && data.canManage && <button type="button" className="btn btn--dark btn--sm" onClick={onGoLive}>Go live</button>}
          </div>
          {data.siteDomains.map((d) => (
            <div key={d.id} className={l.domain}>
              <div className={l.row}>
                <span className={`${l.dot} ${d.state === 'connected' ? l.dotOk : d.state === 'paused' || d.state === 'wrong' ? l.dotWarn : l.dotWait}`} aria-hidden="true" />
                <div className={l.grow}>
                  <span className={l.strong}>{d.state === 'connected' ? <a href={`https://${d.hostname}`} target="_blank" rel="noopener noreferrer">{d.hostname}</a> : d.hostname}</span>
                  <span className={l.sub}>{d.note}</span>
                </div>
              </div>
              {d.records.length > 0 && (
                <table className={l.records}>
                  <thead><tr><th>Type</th><th>Name</th><th>Value</th></tr></thead>
                  <tbody>{d.records.map((r, i) => <tr key={i}><td>{r.type}</td><td><code>{r.host || '@'}</code></td><td><code>{r.value}</code></td></tr>)}</tbody>
                </table>
              )}
              <div className={l.actions}>
                {d.state !== 'connected' && d.state !== 'paused' && <button type="button" className={l.textBtn} disabled={!!busy} onClick={() => void run(`check:${d.id}`, () => checkSiteDomain(projectId, d.id))}>{busy === `check:${d.id}` ? 'Checking…' : 'Check now'}</button>}
                {d.auto && (d.state === 'waiting' || d.state === 'wrong') && data.canManage && <button type="button" className={l.textBtn} disabled={!!busy} onClick={() => void run(`fix:${d.id}`, () => fixSiteDomainDns(projectId, d.id))}>{busy === `fix:${d.id}` ? 'Setting up…' : 'Set up DNS for me'}</button>}
                {data.canManage && <button type="button" className={l.textBtn} disabled={!!busy} onClick={() => { if (window.confirm(`Remove ${d.hostname} from this site? The domain stays in your account.`)) void run(`rm:${d.id}`, () => removeSiteDomain(projectId, d.id)); }}>Remove</button>}
              </div>
            </div>
          ))}
          <div className={l.cardFoot}>
            {!data.canConnect ? (
              <span className={l.sub}>Your own domain on this site comes with Starter and up. <Link href={`/panel/build/plans?project=${projectId}`} className="link-inline">See plans</Link></span>
            ) : !data.canManage ? (
              <span className={l.sub}>Owners and developers can connect domains.</span>
            ) : (
              <button type="button" className="btn btn--light btn--sm" disabled={!live} title={live ? undefined : 'Put the site live first'} onClick={() => { setConnectTo(data.domains.find((d) => !onSite.has(d.name))?.name ?? ''); setActionError(''); setModal('connect'); }}>
                <BuildIcon name="link" size={15} />Connect a domain
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ---------- Domains ---------- */}
      <section className={l.section}>
        <h3 className={l.label}>Domains</h3>
        <div className={l.card}>
          <div className={l.row}>
            <span className={l.icon}><Icon name="search" size={18} /></span>
            <div className={l.grow}>
              <span className={l.strong}>Find a domain</span>
              <span className={l.sub}>{data.domainSuggestions.length ? `${data.domainSuggestions.slice(0, 3).map((x) => `${x.extension} ${formatUsd(x.price)}`).join(' · ')}` : 'Register a new address'}</span>
            </div>
            <button type="button" className="btn btn--dark btn--sm" onClick={() => setModal('domain')}>Search</button>
          </div>
          {data.domains.map((d) => (
            <div key={d.name} className={l.row}>
              <span className={l.icon}><Icon name="globe" size={16} /></span>
              <div className={l.grow}><span className={l.strong}>{d.name}</span><span className={l.sub}>{onSite.has(d.name) ? 'On this site' : 'In your account'}</span></div>
              <Link href={`/panel/domains/${d.name}`} className={l.chip}>DNS</Link>
              {canConnectNow && !onSite.has(d.name) && <button type="button" className={l.chip} disabled={!!busy} onClick={() => void connect(d.name)}>{busy === `connect:${d.name}` ? 'Connecting…' : 'Use here'}</button>}
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Email ---------- */}
      <section className={l.section}>
        <h3 className={l.label}>Email</h3>
        <div className={l.card}>
          <div className={l.row}>
            <span className={l.icon}><Icon name="mail" size={18} /></span>
            <div className={l.grow}><span className={l.strong}>Premium Email</span><span className={l.sub}>{cheapestEmail != null ? `From ${formatUsd(cheapestEmail)} per mailbox a month` : 'Opening shortly'}</span></div>
            <button type="button" className="btn btn--light btn--sm" disabled={!data.emailPlans.length || !data.canBuy} title={data.canBuy ? undefined : 'Owners and billing members can buy'} onClick={() => setModal('email')}>Set up</button>
          </div>
          <div className={l.row}>
            <span className={l.icon}><Icon name="layout" size={18} /></span>
            <div className={l.grow}><span className={l.strong}>Google Workspace</span><span className={l.sub}>{cheapestWorkspace != null ? `Gmail, Drive and Meet · from ${formatUsd(cheapestWorkspace)} per user a month` : 'Opening shortly'}</span></div>
            <button type="button" className="btn btn--light btn--sm" disabled={!data.workspacePlans.length || !data.canBuy} title={data.canBuy ? undefined : 'Owners and billing members can buy'} onClick={() => setModal('workspace')}>Set up</button>
          </div>
        </div>
      </section>

      {/* ---------- Account ---------- */}
      <section className={l.section}>
        <h3 className={l.label}>From your account</h3>
        <div className={l.tiles}>
          <Link href="/panel/support" className={l.tile}><Icon name="headset" size={18} /><strong>Get help</strong><span>Open a ticket</span></Link>
          <Link href="/panel/orders" className={l.tile}><BuildIcon name="cart" size={18} /><strong>Orders</strong><span>What you’ve bought</span></Link>
          <Link href="/panel/billing" className={l.tile}><Icon name="file" size={18} /><strong>Billing</strong><span>Invoices, card</span></Link>
        </div>
      </section>

      {cart.ready && cart.lines.length > 0 && modal === null && (
        <div className={l.cartBar} role="region" aria-label="Cart">
          <BuildIcon name="cart" size={18} />
          <span className={l.grow}><strong>Cart</strong> · {cart.lines.length} domain{cart.lines.length > 1 ? 's' : ''} · {formatUsd(cartTotal)}</span>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setModal('checkout')}>Checkout</button>
        </div>
      )}

      {modal === 'domain' && (
        <Popup title="Find a domain" sub="Same prices as Portal › Domains" icon="search" onClose={() => setModal(null)} wide>
          <DomainSearch initialMode="register" suggestions={data.domainSuggestions} canBuy={data.canBuy} onCheckout={() => setModal('checkout')} />
        </Popup>
      )}
      {modal === 'checkout' && (
        <Popup title="Checkout" sub="Your RemoteGeeks cart, the same as in the portal" icon="cart" onClose={() => setModal(null)} wide>
          {data.canConnect && cart.lines.some((x) => x.kind === 'register') && <ConnectAfter projectId={projectId} domains={cart.lines.map((x) => x.domain)} />}
          {data.canBuy
            ? <CheckoutForm contact={data.prefill.contact} countries={data.countries} hasDefaultDns={data.hasDefaultDns} />
            : <p className={l.muted}>Only owners and billing members can place orders.</p>}
        </Popup>
      )}
      {modal === 'email' && (
        <Popup title="Premium Email" sub="Same plans and prices as Portal › Email" icon="mail" onClose={() => setModal(null)} wide>
          <EmailCheckout embedded plans={data.emailPlans} domains={data.emailDomains} initialDomain={data.siteDomains[0]?.hostname.replace(/^www\./, '')} needsContact={data.prefill.needsContact} contact={data.prefill.contact} countries={data.countries} />
        </Popup>
      )}
      {modal === 'workspace' && (
        <Popup title="Google Workspace" sub="Same plans and prices as Portal › Google Workspace" icon="layout" onClose={() => setModal(null)} wide>
          <EmailCheckout embedded product="workspace" plans={data.workspacePlans} domains={data.workspaceDomains} initialDomain={data.siteDomains[0]?.hostname.replace(/^www\./, '')} needsContact={data.prefill.needsContact} contact={data.prefill.contact} countries={data.countries} adminName={data.prefill.adminName} />
        </Popup>
      )}
      {modal === 'connect' && (
        <Popup title="Connect a domain" sub="Uses the same domain setup as Launchpad" icon="link" onClose={() => setModal(null)}>
          <form className={l.form} onSubmit={(e) => { e.preventDefault(); if (connectTo.trim()) void connect(connectTo.trim()); }}>
            {data.domains.filter((d) => !onSite.has(d.name)).map((d) => (
              <label key={d.name} className={`${l.option} ${connectTo === d.name ? l.optionOn : ''}`}>
                <input type="radio" name="host" checked={connectTo === d.name} onChange={() => setConnectTo(d.name)} />
                <span className={l.grow}><strong>{d.name}</strong><span className={l.sub}>{d.onRemoteGeeksDns ? 'Yours, on RemoteGeeks DNS: we add the records for you' : 'Yours: we show the records to add'}</span></span>
              </label>
            ))}
            <label className={l.field}>
              <span>{data.domains.length ? 'Or type another domain' : 'Your domain'}</span>
              <input value={data.domains.some((d) => d.name === connectTo) ? '' : connectTo} onChange={(e) => setConnectTo(e.target.value)} placeholder="www.example.com" autoCapitalize="none" spellCheck={false} />
              <small>From another company? We show the two records to add there.</small>
            </label>
            {actionError && <p className={l.error} role="alert">{actionError}</p>}
            <div className={l.popupFoot}>
              <button type="button" className="btn btn--light btn--sm" onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className="btn btn--dark btn--sm" disabled={!connectTo.trim() || !!busy}>{busy.startsWith('connect:') ? 'Connecting…' : 'Connect'}</button>
            </div>
          </form>
        </Popup>
      )}
    </div>
  );
}

/** "Connect to this site when it's registered": remembered in this browser, offered on the Launchpad tab later. */
function ConnectAfter({ projectId, domains }: { projectId: number; domains: string[] }) {
  const [on, setOn] = useState(true);
  const key = domains.join(',');
  useEffect(() => {
    const list = key.split(',');
    const p = readPending();
    const rest = (p[projectId] ?? []).filter((d) => !list.includes(d));
    p[projectId] = on ? [...rest, ...list] : rest;
    writePending(p);
  }, [on, projectId, key]);
  return (
    <label className={l.connectAfter}>
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
      <span><strong>Connect {domains.length === 1 ? domains[0] : 'these domains'} to this site</strong> when {domains.length === 1 ? 'it’s' : 'they’re'} registered. We’ll offer it on this tab; on RemoteGeeks DNS the records are added for you.</span>
    </label>
  );
}

function Popup({ title, sub, icon, onClose, wide, children }: { title: string; sub: string; icon: BuildIconName; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className={l.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`${l.popup} ${wide ? l.popupWide : ''}`}>
        <header className={l.popupHead}>
          <span className={l.popupIcon}><BuildIcon name={icon} size={20} /></span>
          <div className={l.grow}><strong>{title}</strong><span className={l.sub}>{sub}</span></div>
          <button type="button" className={l.close} aria-label="Close" onClick={onClose}><Icon name="close" size={16} strokeWidth={2} /></button>
        </header>
        <div className={l.popupBody}>{children}</div>
      </div>
    </div>
  );
}

const ADDON_ICONS: Record<string, BuildIconName> = { shield: 'shield', calendar: 'calendar', search: 'search', chart: 'trend', backup: 'backup', cart: 'cart' };

export function AddonsPanel({ projectId }: { projectId: number }) {
  const { data } = useLaunchData(projectId);
  const [asked, setAsked] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  useEffect(() => { if (data) setAsked(new Set(data.addonInterest)); }, [data]);
  const notify = async (key: string) => {
    setError('');
    const r = await noteAddonInterest(key).catch(() => null);
    if (!r?.ok) { setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    setAsked((s) => new Set(s).add(key));
  };
  return (
    <div className={l.panel}>
      <div className={l.beta}>
        <span className={l.betaTag}>BETA</span>
        <p>We’re building these add-ons now. Tap <strong>Notify me</strong> and we’ll let you know when one is ready for your site.</p>
      </div>
      {error && <p className={l.error} role="alert">{error}</p>}
      {ADDONS.map((a) => (
        <div key={a.key} className={l.addon}>
          <span className={l.addonIcon}><BuildIcon name={ADDON_ICONS[a.icon]} size={20} /></span>
          <div className={l.grow}>
            <span className={l.addonTitle}><strong>{a.title}</strong><span className={l.soon}>Coming soon · Beta</span></span>
            <span className={l.sub}>{a.text}</span>
          </div>
          {asked.has(a.key)
            ? <span className={l.noted}><Icon name="check" size={14} strokeWidth={2.4} />We’ll let you know</span>
            : <button type="button" className={l.chip} onClick={() => void notify(a.key)}>Notify me</button>}
        </div>
      ))}
    </div>
  );
}
