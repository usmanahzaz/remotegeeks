'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { DomainSearch } from '@/components/domains/DomainSearch';
import { CheckoutForm } from '@/components/domains/CheckoutForm';
import { lineTotal, useCart } from '@/components/domains/cart';
import { EmailCheckout } from '@/components/email/EmailCheckout';
import { formatUsd } from '@/lib/pricing/rules';
import { ADDONS, INCLUDED } from '@/lib/build/addons';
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
  const [query, setQuery] = useState('');
  const [searchFor, setSearchFor] = useState('');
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

  const siteHost = data.site.url?.replace(/^https:\/\//, '') ?? '';
  const openConnect = () => { setConnectTo(data.domains.find((d) => !onSite.has(d.name))?.name ?? ''); setActionError(''); setModal('connect'); };
  const search = () => { setSearchFor(query.trim()); setModal('domain'); };

  return (
    <div className={l.panel}>
      {actionError && <p className={l.error} role="alert">{actionError}</p>}

      {ready.map((d) => (
        <div key={d} className={l.banner} role="status">
          <span className={`${l.tint} ${l.tintGreen}`}><Icon name="check" size={16} strokeWidth={2.2} /></span>
          <div className={l.grow}><strong className={l.title}>{d} is ready</strong><span className={l.sub}>{canConnectNow ? 'Connect it to this site?' : !live ? 'Put the site live, then connect it.' : 'Connecting needs the Starter plan.'}</span></div>
          {canConnectNow && <button type="button" className={l.primarySm} disabled={!!busy} onClick={() => void connect(d)}>{busy === `connect:${d}` ? 'Connecting…' : 'Connect'}</button>}
          <button type="button" className={l.iconBtn} aria-label={`Dismiss ${d}`} onClick={() => forget(d)}><Icon name="close" size={14} strokeWidth={2} /></button>
        </div>
      ))}
      {registering.length > 0 && (
        <div className={l.banner} role="status">
          <span className={`${l.tint} ${l.tintAccent}`}><span className={l.spinner} aria-hidden="true" /></span>
          <div className={l.grow}><strong className={l.title}>Registering {registering.join(', ')}</strong><span className={l.sub}>We’ll offer to connect it here when it’s ready.</span></div>
          <button type="button" className={l.textBtn} onClick={() => void reload()}>Refresh</button>
        </div>
      )}

      {/* ---------- Your site ---------- */}
      <section className={l.hero}>
        <div className={l.heroTop}>
          <span className={`${l.tint} ${live ? l.tintGreen : l.tintGrey}`}><Icon name="globe" size={18} /></span>
          <div className={l.grow}>
            <span className={l.eyebrow}>{live ? 'Your site is live' : 'Not live yet'}</span>
            {live && siteHost
              ? <a href={data.site.url!} target="_blank" rel="noopener noreferrer" className={l.heroUrl} title={siteHost}>{siteHost}</a>
              : <span className={l.heroUrl}>Put the site live to get its address</span>}
          </div>
          {live && data.site.url && <a href={data.site.url} target="_blank" rel="noopener noreferrer" className={l.iconBtn} aria-label="Open the live site"><Icon name="arrow" size={15} style={{ transform: 'rotate(-45deg)' }} /></a>}
        </div>

        {data.siteDomains.length > 0 && (
          <ul className={l.domainList}>
            {data.siteDomains.map((d) => (
              <li key={d.id} className={l.domainItem}>
                <div className={l.domainHead}>
                  <span className={`${l.status} ${d.state === 'connected' ? l.statusOk : d.state === 'paused' || d.state === 'wrong' ? l.statusWarn : l.statusWait}`}>{d.state === 'connected' ? 'Connected' : d.state === 'securing' ? 'Securing' : d.state === 'paused' ? 'Paused' : d.state === 'wrong' ? 'Check DNS' : 'Waiting'}</span>
                  {d.state === 'connected' ? <a href={`https://${d.hostname}`} target="_blank" rel="noopener noreferrer" className={l.domainName}>{d.hostname}</a> : <span className={l.domainName}>{d.hostname}</span>}
                </div>
                <p className={l.sub}>{d.note}</p>
                {d.records.length > 0 && (
                  <div className={l.records}>
                    {d.records.map((r, i) => (
                      <div key={i} className={l.record}>
                        <span className={l.recordType}>{r.type}</span>
                        <div className={l.grow}><span className={l.recordLabel}>Name</span><code>{r.host || '@'}</code><span className={l.recordLabel}>Value</span><code>{r.value}</code></div>
                      </div>
                    ))}
                  </div>
                )}
                <div className={l.domainActions}>
                  {d.state !== 'connected' && d.state !== 'paused' && <button type="button" className={l.tonalSm} disabled={!!busy} onClick={() => void run(`check:${d.id}`, () => checkSiteDomain(projectId, d.id))}>{busy === `check:${d.id}` ? 'Checking…' : 'Check now'}</button>}
                  {d.auto && (d.state === 'waiting' || d.state === 'wrong') && data.canManage && <button type="button" className={l.tonalSm} disabled={!!busy} onClick={() => void run(`fix:${d.id}`, () => fixSiteDomainDns(projectId, d.id))}>{busy === `fix:${d.id}` ? 'Setting up…' : 'Set up DNS for me'}</button>}
                  {data.canManage && <button type="button" className={l.textBtn} disabled={!!busy} onClick={() => { if (window.confirm(`Remove ${d.hostname} from this site? The domain stays in your account.`)) void run(`rm:${d.id}`, () => removeSiteDomain(projectId, d.id)); }}>Remove</button>}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className={l.heroFoot}>
          {!data.canConnect ? (
            <>
              <span className={l.sub}>Use your own domain, like <strong>yourname.com</strong>, on Starter and up.</span>
              <Link href={`/panel/build/plans?project=${projectId}`} className={l.tonalSm}>See plans</Link>
            </>
          ) : !data.canManage ? (
            <span className={l.sub}>Owners and developers can connect domains.</span>
          ) : (
            <button type="button" className={l.connectBtn} disabled={!live} onClick={openConnect}>
              <BuildIcon name="link" size={16} />{data.siteDomains.length ? 'Connect another domain' : 'Connect your own domain'}
            </button>
          )}
          {data.canConnect && data.canManage && !live && <span className={l.sub}>Put the site live first.</span>}
        </div>
      </section>

      {/* ---------- Domains ---------- */}
      <section className={l.section}>
        <div className={l.sectionHead}><h3>Domains</h3><span>Same prices as your portal</span></div>
        <form className={l.searchBox} role="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <Icon name="search" size={18} />
          <label htmlFor="lp-domain" className="sr-only">Find a domain</label>
          <input id="lp-domain" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find your perfect domain" autoCapitalize="none" spellCheck={false} />
          <button type="submit" className={l.primarySm}>Search</button>
        </form>
        {data.domainSuggestions.length > 0 && (
          <div className={l.tlds}>
            {data.domainSuggestions.slice(0, 4).map((x) => <span key={x.extension} className={l.tld}><strong>{x.extension}</strong>{formatUsd(x.price)}</span>)}
          </div>
        )}
        {data.domains.length > 0 && (
          <div className={l.list}>
            {data.domains.map((d) => (
              <div key={d.name} className={l.row}>
                <span className={`${l.tint} ${l.tintAccent}`}><Icon name="globe" size={16} /></span>
                <div className={l.grow}><span className={l.title}>{d.name}</span><span className={l.sub}>{onSite.has(d.name) ? 'On this site' : 'In your account'}</span></div>
                {canConnectNow && !onSite.has(d.name) && <button type="button" className={l.tonalSm} disabled={!!busy} onClick={() => void connect(d.name)}>{busy === `connect:${d.name}` ? 'Connecting…' : 'Use here'}</button>}
                <Link href={`/panel/domains/${d.name}`} className={l.iconBtn} aria-label={`Manage ${d.name}`} title="DNS and settings"><Icon name="chevron" size={15} style={{ transform: 'rotate(-90deg)' }} /></Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ---------- Email ---------- */}
      <section className={l.section}>
        <div className={l.sectionHead}><h3>Email for your domain</h3></div>
        <div className={l.list}>
          <Row icon={<Icon name="mail" size={17} />} tint={l.tintBlue} title="Premium Email" sub={cheapestEmail != null ? `From ${formatUsd(cheapestEmail)} per mailbox / month` : 'Coming soon'} disabled={!data.emailPlans.length || !data.canBuy} onClick={() => setModal('email')} />
          <Row icon={<Icon name="layout" size={17} />} tint={l.tintGreen} title="Google Workspace" sub={cheapestWorkspace != null ? `Gmail, Drive, Meet · from ${formatUsd(cheapestWorkspace)} per user / month` : 'Coming soon'} disabled={!data.workspacePlans.length || !data.canBuy} onClick={() => setModal('workspace')} />
        </div>
        {!data.canBuy && <p className={l.note}>Owners and billing members can buy.</p>}
      </section>

      {/* ---------- Account ---------- */}
      <section className={l.section}>
        <div className={l.sectionHead}><h3>Your account</h3></div>
        <div className={l.list}>
          <Row icon={<Icon name="headset" size={17} />} tint={l.tintGrey} title="Get help" sub="Talk to a RemoteGeeks engineer" href="/panel/support" />
          <Row icon={<BuildIcon name="cart" size={17} />} tint={l.tintGrey} title="Orders" sub="Everything you’ve bought" href="/panel/orders" />
          <Row icon={<Icon name="file" size={17} />} tint={l.tintGrey} title="Billing" sub="Invoices and payment card" href="/panel/billing" />
        </div>
      </section>

      <p className={l.footnote}><Icon name="lock" size={13} />Same cart, prices and secure checkout as your RemoteGeeks portal.</p>

      {cart.ready && cart.lines.length > 0 && modal === null && (
        <div className={l.cartBar} role="region" aria-label="Cart">
          <span className={l.cartIcon}><BuildIcon name="cart" size={17} /><span>{cart.lines.length}</span></span>
          <span className={l.cartText}><strong>{formatUsd(cartTotal)}</strong><span>{cart.lines.map((x) => x.domain).join(', ')}</span></span>
          <button type="button" className={l.cartBtn} onClick={() => setModal('checkout')}>Checkout</button>
        </div>
      )}

      {modal === 'domain' && (
        <Popup title="Find a domain" sub="Same prices as Portal › Domains" icon="search" onClose={() => setModal(null)} wide>
          <DomainSearch initialMode="register" initialQuery={searchFor || undefined} suggestions={data.domainSuggestions} canBuy={data.canBuy} onCheckout={() => setModal('checkout')} />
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

function Row({ icon, tint, title, sub, onClick, href, disabled }: { icon: ReactNode; tint: string; title: string; sub: string; onClick?: () => void; href?: string; disabled?: boolean }) {
  const inner = (
    <>
      <span className={`${l.tint} ${tint}`}>{icon}</span>
      <span className={l.grow}><span className={l.title}>{title}</span><span className={l.sub}>{sub}</span></span>
      {!disabled && <Icon name="chevron" size={15} className={l.chev} style={{ transform: 'rotate(-90deg)' }} />}
    </>
  );
  if (href) return <Link href={href} className={`${l.row} ${l.rowLink}`}>{inner}</Link>;
  return <button type="button" className={`${l.row} ${l.rowLink}`} disabled={disabled} onClick={onClick}>{inner}</button>;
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
  // The latest onClose, without re-running the effect below: it runs once, when the popup opens, so typing in a
  // field inside (which re-renders the panel) never moves focus back to the dialog
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea, select');
    (first ?? box.current)?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []);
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

const ADDON_ICONS: Record<string, BuildIconName> = { shield: 'shield', calendar: 'calendar', search: 'search', chart: 'trend', backup: 'backup', cart: 'cart', mail: 'mail' };

export function AddonsPanel({ projectId, onUse, canEdit }: { projectId: number; onUse: (prompt: string) => void; canEdit: boolean }) {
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
  const hasDatabase = data?.hasDatabase ?? true;
  return (
    <div className={l.panel}>
      {error && <p className={l.error} role="alert">{error}</p>}

      <section className={l.section}>
        <div className={l.sectionHead}><h3>Included with Geekie</h3><span>Ask and it’s added</span></div>
        <div className={l.list}>
          {INCLUDED.map((a) => {
            const locked = a.needsDatabase && !hasDatabase;
            return (
              <div key={a.key} className={`${l.row} ${l.rowTall}`}>
                <span className={`${l.tint} ${l.tintAccent}`}><BuildIcon name={ADDON_ICONS[a.icon]} size={18} /></span>
                <div className={l.grow}>
                  <span className={l.titleLine}><span className={l.title}>{a.title}</span><span className={l.included}><Icon name="check" size={11} strokeWidth={2.6} />Included</span></span>
                  <span className={l.sub}>{a.text}</span>
                  {a.versions ? null : locked
                    ? <Link href={`/panel/build/plans?project=${projectId}`} className={`${l.tonalSm} ${l.rowAction}`}>Needs Starter</Link>
                    : canEdit && <button type="button" className={`${l.tonalSm} ${l.rowAction}`} onClick={() => onUse(a.prompt)}><Icon name="sparkle" size={14} />Add with Geekie</button>}
                </div>
              </div>
            );
          })}
        </div>
        <p className={l.note}>“Add with Geekie” writes the request in the chat for you to check and send. It uses one message, like any change.</p>
      </section>

      <section className={l.section}>
        <div className={l.sectionHead}><h3>Coming soon</h3><span className={l.betaTag}>Beta</span></div>
        {ADDONS.map((a) => (
          <article key={a.key} className={`${l.addon} ${l.addonFeatured}`}>
            <div className={l.addonTop}>
              <span className={l.addonIcon}><BuildIcon name={ADDON_ICONS[a.icon]} size={20} /></span>
              <span className={l.soon}>Coming soon · Beta</span>
            </div>
            <strong className={l.addonTitle}>{a.title}</strong>
            <p className={l.sub}>{a.text}</p>
            {asked.has(a.key)
              ? <span className={l.noted}><Icon name="check" size={14} strokeWidth={2.4} />We’ll let you know</span>
              : <button type="button" className={l.tonalSm} onClick={() => void notify(a.key)}>Notify me</button>}
          </article>
        ))}
      </section>
    </div>
  );
}
