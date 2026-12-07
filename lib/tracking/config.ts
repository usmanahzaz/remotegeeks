import 'server-only';
import { headers } from 'next/headers';

/**
 * Ad and analytics tags (Google Ads / Analytics, Meta, LinkedIn, X). Each one is off until its ID is set in the
 * server's environment, so nothing loads before the IDs exist. IDs are public (they appear in the page anyway), but
 * each is checked against its expected format before it is put into the page.
 *
 *   TRACKING_GOOGLE_ADS_ID            AW-123456789
 *   TRACKING_GOOGLE_ADS_SIGNUP_LABEL  conversion label for "sign-up" (the part after the slash in AW-…/label)
 *   TRACKING_GOOGLE_ADS_PURCHASE_LABEL conversion label for "purchase"
 *   TRACKING_GA4_ID                   G-XXXXXXXXXX (Google Analytics 4, optional)
 *   TRACKING_META_PIXEL_ID            digits
 *   TRACKING_LINKEDIN_PARTNER_ID      digits
 *   TRACKING_LINKEDIN_SIGNUP_ID       conversion ID (digits)
 *   TRACKING_LINKEDIN_PURCHASE_ID     conversion ID (digits)
 *   TRACKING_X_PIXEL_ID               e.g. o1abc
 *   TRACKING_X_SIGNUP_EVENT_ID        e.g. tw-o1abc-o1def
 *   TRACKING_X_PURCHASE_EVENT_ID      e.g. tw-o1abc-o1ghi
 */
export type TrackingConfig = {
  googleAds?: string;
  googleSignupLabel?: string;
  googlePurchaseLabel?: string;
  ga4?: string;
  meta?: string;
  linkedin?: string;
  linkedinSignup?: string;
  linkedinPurchase?: string;
  x?: string;
  xSignup?: string;
  xPurchase?: string;
};

const pick = (name: string, re: RegExp) => {
  const v = (process.env[name] ?? '').trim();
  return v && re.test(v) ? v : undefined;
};

export function trackingConfig(): TrackingConfig | null {
  const label = /^[A-Za-z0-9_-]{4,64}$/;
  const digits = /^\d{3,20}$/;
  const cfg: TrackingConfig = {
    googleAds: pick('TRACKING_GOOGLE_ADS_ID', /^AW-\d{6,15}$/),
    googleSignupLabel: pick('TRACKING_GOOGLE_ADS_SIGNUP_LABEL', label),
    googlePurchaseLabel: pick('TRACKING_GOOGLE_ADS_PURCHASE_LABEL', label),
    ga4: pick('TRACKING_GA4_ID', /^G-[A-Z0-9]{4,20}$/),
    meta: pick('TRACKING_META_PIXEL_ID', digits),
    linkedin: pick('TRACKING_LINKEDIN_PARTNER_ID', digits),
    linkedinSignup: pick('TRACKING_LINKEDIN_SIGNUP_ID', digits),
    linkedinPurchase: pick('TRACKING_LINKEDIN_PURCHASE_ID', digits),
    x: pick('TRACKING_X_PIXEL_ID', /^[a-z0-9]{3,16}$/i),
    xSignup: pick('TRACKING_X_SIGNUP_EVENT_ID', /^tw-[a-z0-9]+-[a-z0-9]+$/i),
    xPurchase: pick('TRACKING_X_PURCHASE_EVENT_ID', /^tw-[a-z0-9]+-[a-z0-9]+$/i),
  };
  return cfg.googleAds || cfg.ga4 || cfg.meta || cfg.linkedin || cfg.x ? cfg : null;
}

/** Countries where tags may only load after the visitor says yes (EU/EEA, UK, Switzerland). */
const OPT_IN = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' '));

/**
 * "opt-in": ask first (banner, nothing loads until Accept). "opt-out": load unless the visitor said no or their
 * browser sends Global Privacy Control; a "Cookie settings" link in the footer lets them say no.
 * The country comes from Cloudflare; when it's unknown we ask first.
 */
export async function consentRegion(): Promise<'opt-in' | 'opt-out'> {
  const c = (await headers()).get('cf-ipcountry')?.toUpperCase();
  if (!c || c === 'XX' || c === 'T1') return 'opt-in';
  return OPT_IN.has(c) ? 'opt-in' : 'opt-out';
}
