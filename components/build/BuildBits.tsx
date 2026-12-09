'use client';

import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { PICK_EVENT } from './PromptBox';

/** "Build a website" etc.: scrolls up to the prompt box and opens its idea picker for that kind. */
export function PickButton({ kind, className, children }: { kind: string; className?: string; children: ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent(PICK_EVENT, { detail: kind }))}>
      {children}
      <Icon name="arrow" size={16} strokeWidth={2} className="arrow" />
    </button>
  );
}
