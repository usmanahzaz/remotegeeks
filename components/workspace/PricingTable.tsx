'use client';

import { useState } from 'react';
import { GW_PLAN_FEATURES, type GwIcon, type GwTier } from '@/lib/workspace/plans';
import x from './pricing.module.css';

/**
 * Google-style pricing table: users box, Google app icons, annual switch, plan columns with feature lists.
 * Prices come from the database (Pricing → Google Workspace plans); icons are Google's official ones.
 */
export type TablePlan = { slug: string; name: string; tier: GwTier | null; monthly: number; yearly: number | null; minUsers: number; featured: boolean; intro: { percent: number; months: number } | null; contactSales: boolean };

const G = 'https://www.gstatic.com/images/branding/product/2x';
const GEMINI = 'https://www.gstatic.com/lamda/images/gemini_sparkle_v002_d4735304ff6292a690345.svg';
const ICON: Record<Exclude<GwIcon, 'check'>, string> = {
  storage: `${G}/drive_2020q4_48dp.png`,
  gmail: `${G}/gmail_2020q4_48dp.png`,
  gemini: GEMINI,
  meet: `${G}/meet_2020q4_48dp.png`,
  docs: `${G}/docs_2020q4_48dp.png`,
  calendar: `${G}/calendar_2020q4_48dp.png`,
  admin: `${G}/admin_2020q4_48dp.png`,
  chat: `${G}/chat_2020q4_48dp.png`,
};
const TOP = ['gmail_2020q4', 'calendar_2020q4', 'drive_2020q4', 'docs_2020q4', 'meet_2020q4'].map((n) => `${G}/${n}_48dp.png`);
const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const short = (name: string) => name.replace(/^Business\s+/i, '');

export function PricingTable({ plans }: { plans: TablePlan[] }) {
  const buyable = plans.filter((p) => !p.contactSales);
  const minAll = Math.max(1, Math.min(...(buyable.length ? buyable : plans).map((p) => p.minUsers)));
  const [users, setUsers] = useState(minAll);
  const hasYearly = buyable.some((p) => p.yearly != null);
  const [annual, setAnnual] = useState(false);
  const saveUpTo = Math.max(0, ...buyable.filter((p) => p.yearly != null).map((p) => Math.round((1 - p.yearly! / (p.monthly * 12)) * 100)));
  const anyIntro = buyable.some((p) => p.intro);
  const clamp = (n: number) => Math.max(minAll, Math.min(300, Math.round(n) || minAll));

  return (
    <div className={x.wrap}>
      <div className={x.bar}>
        <label className={x.users}>
          <span>Users</span>
          <span className={x.stepper}>
            <input type="number" min={minAll} max={300} value={users} onChange={(e) => setUsers(clamp(Number(e.target.value)))} aria-label="Number of users" />
            <span className={x.arrows}>
              <button type="button" onClick={() => setUsers((u) => clamp(u + 1))} aria-label="One more user">▴</button>
              <button type="button" onClick={() => setUsers((u) => clamp(u - 1))} aria-label="One fewer user" disabled={users <= minAll}>▾</button>
            </span>
          </span>
        </label>
        <span className={x.apps} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {TOP.map((src) => <img key={src} src={src} alt="" width={36} height={36} />)}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GEMINI} alt="" width={34} height={34} />
        </span>
        {hasYearly && (
          <label className={x.annual}>
            <span><b>Annual</b>{saveUpTo > 0 && <> (<em>Save up to {saveUpTo}%</em> with yearly billing)</>}</span>
            <button type="button" role="switch" aria-checked={annual} aria-label="Annual billing" className={`${x.switch} ${annual ? x.switchOn : ''}`} onClick={() => setAnnual((a) => !a)}><i /></button>
          </label>
        )}
      </div>

      <div className={x.cards} style={{ ['--cols' as string]: plans.length }}>
        {plans.map((p) => {
          const features = p.tier ? GW_PLAN_FEATURES[p.tier] : null;
          const featureList = features && (
            <div className={x.features}>
              <b>{features.intro}</b>
              <ul>
                {features.items.map((f) => (
                  <li key={f.title + (f.sub ?? '')}>
                    {f.icon === 'check'
                      ? <span className={x.check} aria-hidden="true">✓</span>
                      // eslint-disable-next-line @next/next/no-img-element
                      : <img src={ICON[f.icon]} alt="" width={24} height={24} />}
                    <span><span className={f.sub && /^\d/.test(f.title) ? x.big : undefined}>{f.title}</span>{f.sub && <small>{f.sub}</small>}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
          if (p.contactSales) {
            return (
              <div key={p.slug} className={`${x.card} ${p.featured ? x.featured : ''}`}>
                <h3>{short(p.name)}</h3>
                <span className={x.badgeRow} />
                <div className={x.price}><strong>Let’s talk</strong></div>
                <span className={x.unit}>&nbsp;</span>
                <a href={`/contact?topic=${encodeURIComponent(`Google Workspace ${p.name}`)}`} className={x.cta}>Contact sales</a>
                <span className={x.total}>&nbsp;</span>
                {featureList}
              </div>
            );
          }
          const yearly = annual && p.yearly != null;
          const intro = !yearly && p.intro ? p.intro : null;
          const perMonth = yearly ? p.yearly! / 12 : intro ? p.monthly * (1 - intro.percent / 100) : p.monthly;
          const save = p.yearly != null ? Math.round((1 - p.yearly / (p.monthly * 12)) * 100) : 0;
          const seats = Math.max(users, p.minUsers);
          const total = yearly ? p.yearly! * seats : Math.round(perMonth * 100) / 100 * seats;
          const href = `/panel/workspace/new?plan=${p.slug}&seats=${seats}${yearly ? '&interval=year' : ''}`;
          return (
            <div key={p.slug} className={`${x.card} ${p.featured ? x.featured : ''}`}>
              <h3>{short(p.name)}</h3>
              <span className={x.badgeRow}>
                {intro ? (
                  <span className={x.badge}>{intro.percent}% off for {intro.months} months
                    <span className={x.tip} tabIndex={0} aria-label={`Introductory price for your first ${intro.months} months, then ${usd(p.monthly)} per user per month`}>?<span role="tooltip">Introductory price for your first {intro.months} months, then {usd(p.monthly)} per user per month.</span></span>
                  </span>
                ) : yearly && save > 0 ? <span className={x.badge}>{save}% off with yearly billing</span> : null}
              </span>
              <div className={x.price}>
                <strong>{usd(Math.round(perMonth * 100) / 100)}</strong>
                {(intro || (yearly && save > 0)) && <s>{usd(p.monthly)}</s>}{(intro || (yearly && save > 0)) && <sup>**</sup>}
              </div>
              <span className={x.unit}>/user/month</span>
              <a href={href} className={`${x.cta} ${p.featured ? x.ctaPrimary : ''}`}>Get started</a>
              <span className={x.total}>{usd(total)} {yearly ? 'per year' : 'per month'} for {seats} user{seats > 1 ? 's' : ''}</span>
              {featureList}
            </div>
          );
        })}
      </div>
      <p className={x.fine}>
        {(anyIntro || hasYearly) && <>** Regular monthly price{anyIntro ? '; introductory prices apply to monthly billing for the period shown, then the regular price applies automatically' : ''}. </>}
        Prices in USD per user, excluding taxes. Monthly plans can add or remove users any time; yearly plans are a one-year commitment.
      </p>
    </div>
  );
}
