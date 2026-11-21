import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { Faq, type FaqItem } from '@/components/interactive';
import s from './hosting.module.css';

/* Server-rendered sections shared by the Web Hosting and Cloud Hosting pages. */

/** Large feature card: accent label, serif title, lead and a small product visual underneath. */
export function ShowcaseCard({
  icon,
  label,
  title,
  text,
  children,
}: {
  icon: IconName;
  label: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <article className={`card card--hover ${s.showcase}`}>
      <span className={s.showcaseLabel}>
        <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name={icon} stroke="var(--accent)" /></span>
        {label}
      </span>
      <h3 className="h3">{title}</h3>
      <p className={s.showcaseText}>{text}</p>
      {children}
    </article>
  );
}

/** Two-column FAQ: intro with a docs link on the left, accordion on the right. */
export function FaqSection({
  eyebrow,
  title,
  note,
  items,
}: {
  eyebrow: string;
  title: string;
  note: { before: string; link: { label: string; href: string }; after: string };
  items: FaqItem[];
}) {
  return (
    <section className="section section--flush-top">
      <div className={`wrap ${s.faqLayout}`}>
        <Reveal className={s.faqIntro}>
          <span className="eyebrow">{eyebrow}</span>
          <h2 className="h2">{title}</h2>
          <p>
            {note.before}
            <Link href={note.link.href} className="link-inline">{note.link.label}</Link>
            {note.after}
          </p>
        </Reveal>
        <Reveal className={s.faqList} delay={80}><Faq items={items} /></Reveal>
      </div>
    </section>
  );
}
