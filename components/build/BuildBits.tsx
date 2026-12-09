'use client';

import { useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { PICK_EVENT } from './PromptBox';
import s from './build.module.css';

/** "Build a website" etc.: scrolls up to the prompt box and opens its idea picker for that kind. */
export function PickButton({ kind, className, children }: { kind: string; className?: string; children: ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent(PICK_EVENT, { detail: kind }))}>
      {children}
      <Icon name="arrow" size={16} strokeWidth={2} className="arrow" />
    </button>
  );
}

/**
 * The two summary plan cards, with "See all plans" in the second one opening every plan card underneath.
 * The full cards stay in the page (hidden) so search engines still see the prices.
 */
export function PlanCards({ start, paid, show, hide, all }: { start: ReactNode; paid: ReactNode; show: string; hide: string; all: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={s.introCards}>
        <div className={`${s.introCard} ${s.introStart}`}>{start}</div>
        <div className={`${s.introCard} ${s.introPaid}`}>
          {paid}
          <button
            type="button"
            className={`btn btn--dark btn--sm ${s.introBtn}`}
            aria-expanded={open}
            aria-controls="build-all-plans"
            onClick={() => {
              setOpen(!open);
              if (!open) requestAnimationFrame(() => document.getElementById('build-all-plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            }}
          >
            {open ? hide : show}
            <Icon name="chevron" size={16} strokeWidth={2} style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 200ms' }} />
          </button>
        </div>
      </div>
      <div id="build-all-plans" className={s.allPlans} hidden={!open}>{all}</div>
    </>
  );
}
