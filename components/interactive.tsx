'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

/* ---------- Segmented control with a sliding thumb ---------- */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const btn = ref.current?.querySelector<HTMLButtonElement>('button[aria-selected="true"]');
      if (btn) setThumb({ x: btn.offsetLeft, w: btn.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [value]);

  return (
    <div ref={ref} role="tablist" aria-label={label} className={`segmented ${size === 'sm' ? 'segmented--sm' : ''}`}>
      {thumb && <span className="segmented__thumb" style={{ width: thumb.w, transform: `translateX(${thumb.x}px)` }} />}
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- FAQ accordion with height animation ---------- */
export type FaqItem = { q: string; a: string };

export function Faq({ items, defaultOpen = 0 }: { items: FaqItem[]; defaultOpen?: number }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ borderTop: '1px solid var(--line)' }}>
      {items.map((item, i) => {
        const isOpen = open === i;
        return (
          <div key={item.q} style={{ borderBottom: '1px solid var(--line)' }}>
            <button
              className="faq-q"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? -1 : i)}
            >
              {item.q}
              <span className="faq-icon" style={{ transform: `rotate(${isOpen ? 45 : 0}deg)` }}>
                <Icon name="plus" size={14} strokeWidth={2.2} />
              </span>
            </button>
            <div className={`collapse ${isOpen ? 'is-open' : ''}`}>
              <div>
                <p className="faq-a">{item.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Pricing plans ---------- */
export type Plan = {
  name: string;
  blurb: string;
  price: string;
  unit: string;
  cta: string;
  href?: string;
  featured?: boolean;
  features: string[];
};

/** A feature line ending in a colon ("Everything in Starter, plus:") is a small heading, not a tick. */
export const isFeatureHeading = (f: string) => f.trim().endsWith(':');

export function PlanCard({ plan }: { plan: Plan }) {
  return (
    <div className={`card card--hover plan ${plan.featured ? 'plan--featured' : ''}`}>
      <div className="plan__head">
        <span className="plan__name">{plan.name}</span>
        {plan.featured && <span className="badge">Popular</span>}
      </div>
      <div className="plan__price">
        <span>{plan.price}</span>
        <small>{plan.unit}</small>
      </div>
      <span className="plan__blurb">{plan.blurb}</span>
      <ul className="plan__features">
        {plan.features.map((f) => (isFeatureHeading(f)
          ? <li key={f} className="plan__plus">{f}</li>
          : <li key={f}><Icon name="check" stroke="var(--accent)" strokeWidth={2.2} />{f}</li>
        ))}
      </ul>
      <Link href={plan.href ?? '#'} className={`btn ${plan.featured ? 'btn--accent' : 'btn--light'} plan__cta`}>{plan.cta}</Link>
    </div>
  );
}
export function PlanGrid({ plans, animateKey }: { plans: Plan[]; animateKey?: string }) {
  return (
    <div key={animateKey} className="plan-grid">
      {plans.map((p, i) => (
        <div key={p.name} className="fade-in" style={{ animationDelay: `${i * 60}ms`, display: 'flex' }}>
          <PlanCard plan={p} />
        </div>
      ))}
    </div>
  );
}

export function TabbedPricing({
  tabs,
}: {
  tabs: { value: string; label: string; plans: Plan[]; link: { label: string; href: string } }[];
}) {
  const [tab, setTab] = useState(tabs[0].value);
  const current = tabs.find((t) => t.value === tab) ?? tabs[0];
  return (
    <>
      <Segmented label="Pricing category" options={tabs.map(({ value, label }) => ({ value, label }))} value={tab} onChange={setTab} />
      <PlanGrid plans={current.plans} animateKey={tab} />
      <Link href={current.link.href} className="link-arrow">{current.link.label}<Icon name="arrow" size={16} strokeWidth={2} /></Link>
    </>
  );
}
