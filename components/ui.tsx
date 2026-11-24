import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, ArrowIcon, type IconName } from './Icon';
import { Reveal } from './Reveal';

/* Shared, server-rendered building blocks. Interactive pieces live in interactive.tsx. */

export function SectionHead({
  eyebrow,
  title,
  lead,
  center = false,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  center?: boolean;
  children?: ReactNode;
}) {
  return (
    <Reveal className={`section-head ${center ? 'section-head--center' : ''}`}>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2 className="h2">{title}</h2>
      {lead && <p className="lead">{lead}</p>}
      {children}
    </Reveal>
  );
}

export type Feature = { icon: IconName; title: string; text: string };

export function FeatureCard({ icon, title, text }: Feature) {
  return (
    <div className="card card--hover card--pad feature-card">
      <span className="icon-tile"><Icon name={icon} stroke="var(--ink)" /></span>
      <span className="feature-card__title">{title}</span>
      <span className="feature-card__text">{text}</span>
    </div>
  );
}

export function FeatureGrid({ items, min = 250 }: { items: Feature[]; min?: number }) {
  return (
    <Reveal stagger className="grid-auto" style={{ ['--min' as string]: `${min}px` }}>
      {items.map((f) => <FeatureCard key={f.title} {...f} />)}
    </Reveal>
  );
}

export function CheckList({ items, grid = false, color = 'var(--accent)' }: { items: string[]; grid?: boolean; color?: string }) {
  return (
    <ul className={`check-list ${grid ? 'check-list--grid' : ''}`}>
      {items.map((t) => (
        <li key={t}><Icon name="check" stroke={color} strokeWidth={2.2} />{t}</li>
      ))}
    </ul>
  );
}

export function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link-arrow">{children}<Icon name="arrow" size={16} strokeWidth={2} /></Link>
  );
}

export function ButtonLink({
  href,
  variant = 'dark',
  size,
  arrow = false,
  children,
  className = '',
}: {
  href: string;
  variant?: 'dark' | 'light' | 'white' | 'ghost-dark' | 'accent';
  size?: 'sm' | 'lg';
  arrow?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={`btn btn--${variant} ${size ? `btn--${size}` : ''} ${className}`}>
      {children}
      {arrow && <ArrowIcon />}
    </Link>
  );
}

/** Dark full-bleed closing call-to-action with the slowly panning artwork behind it. */
export function CtaBanner({
  title,
  text,
  primary,
  secondary,
}: {
  title: string;
  text: string;
  primary: { label: string; href: string };
  secondary?: { label: string; href: string };
}) {
  return (
    <section style={{ position: 'relative', overflow: 'hidden', padding: '128px 0', background: 'var(--ink)' }}>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', opacity: 0.55 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pan" src="/images/hero-bg.jpg" alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(20,20,19,0.5), rgba(20,20,19,0.78))' }} />
      <Reveal className="wrap" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 22 }}>
        <h2 style={{ maxWidth: 820, font: '400 clamp(40px, 5.6vw, 72px)/1.02 var(--font-display)', letterSpacing: '-0.045em', color: '#fff' }}>{title}</h2>
        <p style={{ fontSize: 19, color: 'rgba(255,255,255,0.84)' }}>{text}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
          <ButtonLink href={primary.href} variant="white" size="lg" arrow>{primary.label}</ButtonLink>
          {secondary && <ButtonLink href={secondary.href} variant="ghost-dark" size="lg">{secondary.label}</ButtonLink>}
        </div>
      </Reveal>
    </section>
  );
}
