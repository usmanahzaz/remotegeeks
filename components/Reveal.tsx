'use client';

import { useEffect, useRef, type ElementType, type ReactNode, type CSSProperties } from 'react';

/**
 * Fades + lifts content in once when it scrolls into view.
 * `stagger` animates direct children one after another (for grids/lists).
 */
export function Reveal({
  as: Tag = 'div',
  stagger = false,
  delay = 0,
  className = '',
  style,
  children,
  ...rest
}: {
  as?: ElementType;
  stagger?: boolean;
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  [key: string]: unknown;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-visible');
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`${stagger ? 'reveal-stagger' : 'reveal'} ${className}`.trim()}
      style={delay ? ({ ...style, ['--delay' as string]: `${delay}ms` } as CSSProperties) : style}
      {...rest}
    >
      {children}
    </Tag>
  );
}
