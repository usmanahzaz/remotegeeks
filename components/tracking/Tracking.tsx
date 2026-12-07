'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { TrackingConfig } from '@/lib/tracking/config';
import s from './tracking.module.css';

/**
 * Loads the ad and analytics tags only with the visitor's consent, and reports two conversions: "sign_up" (email
 * confirmed) and "purchase" (payment done). Pages ask for a conversion with <Conversion>, or the server leaves a
 * one-time `rg-conv` cookie (email confirmation). Without consent nothing is loaded and conversions are dropped.
 */
type Decision = 'granted' | 'denied';
type Conv = { kind: 'sign_up' | 'purchase'; id: string; value?: number; currency?: string };
type W = Window & {
  dataLayer?: unknown[];
  gtag?: (...a: unknown[]) => void;
  fbq?: ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; push?: unknown; loaded?: boolean; version?: string };
  _fbq?: unknown;
  lintrk?: ((a: string, b?: unknown) => void) & { q?: unknown[] };
  _linkedin_partner_id?: string;
  _linkedin_data_partner_ids?: string[];
  twq?: ((...a: unknown[]) => void) & { exe?: (...a: unknown[]) => void; queue?: unknown[]; version?: string };
  rgConvert?: (c: Conv) => void;
  __rgConvQueue?: Conv[];
  rgTrackingOn?: boolean;
  navigator: Navigator & { globalPrivacyControl?: boolean };
};

const COOKIE = 'rg-consent';
const HALF_YEAR = 60 * 60 * 24 * 182;

function readCookie(name: string) {
  return document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1];
}
function writeCookie(name: string, value: string, maxAge: number) {
  const shared = /(^|\.)remotegeeks\.com$/.test(location.hostname) ? '; Domain=.remotegeeks.com' : ''; // site and portal share the choice
  document.cookie = `${name}=${value}; Max-Age=${maxAge}; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}${shared}`;
}
function addScript(src: string) {
  const el = document.createElement('script');
  el.async = true;
  el.src = src;
  document.head.appendChild(el);
}

function loadTags(cfg: TrackingConfig) {
  const w = window as W;
  if (w.rgTrackingOn) return;
  w.rgTrackingOn = true;
  const google = [cfg.googleAds, cfg.ga4].filter(Boolean) as string[];
  if (google.length) {
    w.dataLayer = w.dataLayer || [];
    // eslint-disable-next-line prefer-rest-params
    w.gtag = function gtag() { w.dataLayer!.push(arguments); };
    w.gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
    w.gtag('js', new Date());
    for (const id of google) w.gtag('config', id);
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(google[0])}`);
  }
  if (cfg.meta && !w.fbq) {
    const n = function fbq(...a: unknown[]) { if (n.callMethod) n.callMethod(...a); else n.queue!.push(a); } as NonNullable<W['fbq']>;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    w.fbq = n; if (!w._fbq) w._fbq = n;
    addScript('https://connect.facebook.net/en_US/fbevents.js');
    w.fbq('init', cfg.meta);
    w.fbq('track', 'PageView');
  }
  if (cfg.linkedin && !w.lintrk) {
    w._linkedin_partner_id = cfg.linkedin;
    w._linkedin_data_partner_ids = [cfg.linkedin];
    const l = function lintrk(a: string, b?: unknown) { l.q!.push([a, b]); } as NonNullable<W['lintrk']>;
    l.q = [];
    w.lintrk = l;
    addScript('https://snap.licdn.com/li.lms-analytics/insight.min.js');
  }
  if (cfg.x && !w.twq) {
    const t = function twq(...a: unknown[]) { if (t.exe) t.exe(...a); else t.queue!.push(a); } as NonNullable<W['twq']>;
    t.version = '1.1'; t.queue = [];
    w.twq = t;
    addScript('https://static.ads-twitter.com/uwt.js');
    w.twq('config', cfg.x);
  }
}

function fire(cfg: TrackingConfig, c: Conv) {
  const w = window as W;
  const currency = c.currency ?? 'USD';
  const money = c.value !== undefined ? { value: c.value, currency } : {};
  if (c.kind === 'sign_up') {
    if (w.gtag && cfg.googleAds && cfg.googleSignupLabel) w.gtag('event', 'conversion', { send_to: `${cfg.googleAds}/${cfg.googleSignupLabel}` });
    if (w.gtag && cfg.ga4) w.gtag('event', 'sign_up');
    w.fbq?.('track', 'CompleteRegistration', {}, { eventID: c.id });
    if (cfg.linkedinSignup) w.lintrk?.('track', { conversion_id: Number(cfg.linkedinSignup) });
    if (cfg.xSignup) w.twq?.('event', cfg.xSignup, { conversion_id: c.id });
  } else {
    if (w.gtag && cfg.googleAds && cfg.googlePurchaseLabel) w.gtag('event', 'conversion', { send_to: `${cfg.googleAds}/${cfg.googlePurchaseLabel}`, ...money, transaction_id: c.id });
    if (w.gtag && cfg.ga4) w.gtag('event', 'purchase', { ...money, transaction_id: c.id });
    w.fbq?.('track', 'Purchase', { value: c.value ?? 0, currency }, { eventID: c.id });
    if (cfg.linkedinPurchase) w.lintrk?.('track', { conversion_id: Number(cfg.linkedinPurchase) });
    if (cfg.xPurchase) w.twq?.('event', cfg.xPurchase, { ...money, conversion_id: c.id });
  }
}

export function Tracking({ cfg, region, privacyUrl }: { cfg: TrackingConfig; region: 'opt-in' | 'opt-out'; privacyUrl: string }) {
  const [decision, setDecision] = useState<Decision | null>(null);
  const [banner, setBanner] = useState(false);
  const pathname = usePathname();
  const firstPath = useRef(true);

  // The visitor's earlier choice, or the default for their region
  useEffect(() => {
    const saved = readCookie(COOKIE);
    const gpc = !!(window as W).navigator.globalPrivacyControl;
    if (saved === 'granted' || saved === 'denied') setDecision(saved);
    else if (region === 'opt-out') setDecision(gpc ? 'denied' : 'granted');
    else setBanner(true);
    const open = () => setBanner(true);
    window.addEventListener('rg-cookie-settings', open);
    return () => window.removeEventListener('rg-cookie-settings', open);
  }, [region]);

  // Consent given: load the tags, then send conversions waiting from this page or from the server
  useEffect(() => {
    const w = window as W;
    if (decision !== 'granted') {
      w.rgConvert = undefined;
      return;
    }
    loadTags(cfg);
    w.rgConvert = (c) => fire(cfg, c);
    for (const c of w.__rgConvQueue?.splice(0) ?? []) fire(cfg, c);
    const pending = readCookie('rg-conv');
    if (pending) {
      writeCookie('rg-conv', '', 0);
      const [kind, id] = decodeURIComponent(pending).split(':');
      if (kind === 'sign_up' && id && !localStorage.getItem(`rg-conv:${id}`)) {
        localStorage.setItem(`rg-conv:${id}`, '1');
        fire(cfg, { kind, id });
      }
    }
  }, [decision, cfg]);

  // Page views as the visitor moves around (the first one is sent when the tags load)
  useEffect(() => {
    if (firstPath.current) { firstPath.current = false; return; }
    const w = window as W;
    if (decision !== 'granted' || !w.rgTrackingOn) return;
    if (w.gtag && cfg.googleAds) w.gtag('event', 'page_view', { send_to: cfg.googleAds });
    w.fbq?.('track', 'PageView');
    w.lintrk?.('track');
    w.twq?.('event', 'PageView');
  }, [pathname, decision, cfg]);

  const choose = (d: Decision) => {
    writeCookie(COOKIE, d, HALF_YEAR);
    setBanner(false);
    // Tags already running can't be unloaded: a fresh page load stops them
    if (d === 'denied' && (window as W).rgTrackingOn) { location.reload(); return; }
    setDecision(d);
  };

  if (!banner) return null;
  return (
    <div className={s.banner} role="dialog" aria-live="polite" aria-label="Cookie choices">
      <p className={s.text}>
        We use cookies to measure our ads and improve this site. Cookies that keep you signed in and secure are always on.{' '}
        <a href={privacyUrl} className="link-inline">Privacy policy</a>
      </p>
      <div className={s.actions}>
        <button type="button" className="btn btn--light btn--sm" onClick={() => choose('denied')}>Reject</button>
        <button type="button" className="btn btn--dark btn--sm" onClick={() => choose('granted')}>Accept</button>
      </div>
    </div>
  );
}

/** Asks for a conversion from a page (sent once per id, and only with consent). */
export function Conversion(c: Conv) {
  useEffect(() => {
    const key = `rg-conv:${c.id}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* private mode: still send */ }
    const w = window as W;
    if (w.rgConvert) w.rgConvert(c);
    else (w.__rgConvQueue ??= []).push(c);
  }, [c]);
  return null;
}

/** "Cookie settings" link for the footer: shown only when tags are set up. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" className={className ?? s.footerLink} onClick={() => window.dispatchEvent(new Event('rg-cookie-settings'))}>
      Cookie settings
    </button>
  );
}
