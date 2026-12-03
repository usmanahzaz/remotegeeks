'use client';

import { useEffect } from 'react';

/**
 * Progressive extras for an article, all optional: copy buttons on code blocks and highlighting the current section
 * in the table of contents. The article reads fine without them.
 */
export function ArticleEnhancements({ copied }: { copied: string }) {
  useEffect(() => {
    const body = document.getElementById('article-body');
    if (!body) return;

    const onClick = async (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-copy]');
      if (!btn) return;
      const code = btn.closest('.code-block')?.querySelector('code')?.textContent ?? '';
      try {
        await navigator.clipboard.writeText(code);
        const label = btn.textContent;
        btn.textContent = copied;
        btn.dataset.done = '1';
        window.setTimeout(() => { btn.textContent = label; delete btn.dataset.done; }, 1800);
      } catch {
        /* clipboard unavailable: the code can still be selected by hand */
      }
    };
    body.addEventListener('click', onClick);

    const links = new Map([...document.querySelectorAll<HTMLAnchorElement>('a[data-toc]')].map((a) => [a.dataset.toc!, a]));
    const headings = [...body.querySelectorAll<HTMLElement>('h2[id]')];
    let observer: IntersectionObserver | null = null;
    if (links.size && headings.length && 'IntersectionObserver' in window) {
      const visible = new Set<string>();
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => (en.isIntersecting ? visible.add(en.target.id) : visible.delete(en.target.id)));
          const current = headings.find((h) => visible.has(h.id))?.id;
          if (!current) return;
          links.forEach((a, id) => (id === current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
        },
        { rootMargin: '-80px 0px -60% 0px' },
      );
      headings.forEach((h) => observer!.observe(h));
    }
    return () => {
      body.removeEventListener('click', onClick);
      observer?.disconnect();
    };
  }, [copied]);
  return null;
}
