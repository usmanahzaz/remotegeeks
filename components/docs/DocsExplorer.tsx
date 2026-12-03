'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { ArrowLink } from '@/components/ui';
import type { docs as DocsContent, DocBlock, CodeLine } from '@/content/docs';
import s from './docs.module.css';

type Content = typeof DocsContent;

/** Renders `**bold**`, `` `code` `` and `[label](/path)` from content strings. Links only go to our own pages. */
function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(\/[^)\s]*\))/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i} className={s.inlineCode}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\((\/[^)\s]*)\)$/.exec(part);
    if (link) return <Link key={i} href={link[2]} className="link-inline">{link[1]}</Link>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Wraps the matched part of a nav label in <mark>. */
function highlight(label: string, q: string): ReactNode {
  if (!q) return label;
  const i = label.toLowerCase().indexOf(q);
  if (i < 0) return label;
  return <>{label.slice(0, i)}<mark>{label.slice(i, i + q.length)}</mark>{label.slice(i + q.length)}</>;
}

const TONE = { comment: 'var(--faint)', value: 'var(--peach)' } as const;

function Code({ lines }: { lines: CodeLine[] }) {
  return (
    <pre className={s.code}>
      <code>
        {lines.map((line, i) => (
          <Fragment key={i}>
            {line.map((t, j) =>
              typeof t === 'string' ? <Fragment key={j}>{t}</Fragment> : <span key={j} style={{ color: TONE[t.tone] }}>{t.text}</span>,
            )}
            {i < lines.length - 1 && '\n'}
          </Fragment>
        ))}
      </code>
    </pre>
  );
}

function Block({ block }: { block: DocBlock }) {
  switch (block.type) {
    case 'heading':
      return <h3 id={block.id} className={s.heading}>{block.text}</h3>;
    case 'text':
      return <p className={s.text}>{rich(block.text)}</p>;
    case 'steps':
      return <ol className={s.steps}>{block.items.map((item, i) => <li key={i}>{rich(item)}</li>)}</ol>;
    case 'code':
      return <Code lines={block.lines} />;
    case 'tip':
      return <div className={s.tip}><b>{block.label}</b><span>{block.text}</span></div>;
  }
}

/**
 * Docs browser: hero search filters the sidebar, the sidebar picks the article,
 * and "On this page" follows the reader's scroll position.
 */
export function DocsExplorer({ content, initial }: { content: Content; initial?: string }) {
  const { hero, nav, pages, search, feedback } = content;
  // The address decides the guide (/docs/<slug>), so every guide can be linked to and the back button works
  const pathname = usePathname();
  const fromPath = /^\/docs\/([^/]+)/.exec(pathname ?? '')?.[1];
  const item = pages.some((pg) => pg.slug === fromPath) ? fromPath! : pages.some((pg) => pg.slug === initial) ? initial! : content.defaultPage;
  const [query, setQuery] = useState('');
  const [voted, setVoted] = useState<Record<string, boolean>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const articleRef = useRef<HTMLElement>(null);

  const page = pages.find((pg) => pg.slug === item) ?? pages[0];
  const current = { page: page.slug };
  const q = query.trim().toLowerCase();

  const groups = useMemo(() => {
    if (!q) return nav;
    return nav
      .map((g) => (g.name.toLowerCase().includes(q) ? g : { ...g, items: g.items.filter((it) => it.label.toLowerCase().includes(q)) }))
      .filter((g) => g.items.length > 0);
  }, [nav, q]);

  // "/" focuses search (unless typing elsewhere); Escape clears it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Highlight the section currently being read.
  useEffect(() => {
    setActiveId(page.toc[0]?.id ?? null);
    if (typeof IntersectionObserver === 'undefined') return;
    const els = page.toc.map((t) => document.getElementById(t.id)).filter((el): el is HTMLElement => !!el);
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActiveId(top.target.id);
      },
      { rootMargin: '-90px 0px -60% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [page]);

  const pick = (slug: string) => {
    // No page load: the address changes and the guide swaps in place
    window.history.pushState(null, '', `/docs/${slug}`);
    // On narrow screens the article sits below the sidebar; bring it into view.
    if (window.matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() => articleRef.current?.scrollIntoView({ block: 'start' }));
    }
  };

  const firstMatch = groups[0]?.items[0];

  return (
    <>
      <section className={s.hero}>
        <div className={`wrap ${s.heroInner}`}>
          <div className={s.heroText}>
            <span className="eyebrow">{hero.eyebrow}</span>
            <p className={`enter ${s.heroTitle}`}>
              {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
            </p>
          </div>
          <label className={`enter ${s.search}`} style={{ ['--delay' as string]: '80ms' }}>
            <Icon name="search" stroke="var(--muted)" strokeWidth={2} />
            <span className="sr-only">{hero.searchLabel}</span>
            <input
              ref={inputRef}
              type="search"
              value={query}
              placeholder={hero.searchPlaceholder}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setQuery('');
                if (e.key === 'Enter' && firstMatch) pick(firstMatch.page);
              }}
              aria-controls="docs-nav"
            />
            {query ? (
              <button type="button" className={s.searchClear} onClick={() => { setQuery(''); inputRef.current?.focus(); }} aria-label={search.clear}>
                <Icon name="close" size={12} strokeWidth={2.4} />
              </button>
            ) : (
              <span className={s.kbd} aria-hidden="true">{hero.searchShortcut}</span>
            )}
          </label>
        </div>
      </section>

      <section className={s.body}>
        <div className={`wrap ${s.layout}`}>
          <nav id="docs-nav" aria-label={content.navLabel} className={s.nav}>
            {groups.length === 0 ? (
              <div className={`fade-in ${s.empty}`} role="status">
                <strong>{search.emptyTitle}</strong>
                <span>{search.emptyText}</span>
                <button type="button" className={s.emptyBtn} onClick={() => setQuery('')}>{search.clear}</button>
              </div>
            ) : (
              groups.map((g) => (
                <div key={`${g.name}-${q}`} className={`${q ? 'fade-in' : ''} ${s.group}`}>
                  <span className={s.groupName}>{g.name}</span>
                  {g.items.map((it) => (
                    <a
                      key={it.page}
                      href={`/docs/${it.page}`}
                      className={s.navItem}
                      aria-current={it.page === item ? 'page' : undefined}
                      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); pick(it.page); }}
                    >
                      {highlight(it.label, q)}
                    </a>
                  ))}
                </div>
              ))
            )}
          </nav>

          <article ref={articleRef} className={s.article}>
            <span className={s.crumb}>{content.breadcrumbRoot} / {page.section}</span>
            <div key={current.page} className={`fade-in ${s.content}`}>
              <h1 className={s.title}>{page.title}</h1>
              <p className={s.lede}>{page.lede}</p>
              {page.blocks.map((b, i) => <Block key={i} block={b} />)}
            </div>

            <div className={s.feedback}>
              <span className={s.feedbackAsk}>
                {voted[current.page] ? (
                  <span className={`fade-in ${s.thanks}`} role="status">
                    <Icon name="check" stroke="var(--green)" strokeWidth={2.2} />
                    {feedback.thanks}
                  </span>
                ) : (
                  <>
                    {feedback.question}
                    <button type="button" className={s.feedbackBtn} onClick={() => setVoted((v) => ({ ...v, [current.page]: true }))}>{feedback.yes}</button>
                    <button type="button" className={s.feedbackBtn} onClick={() => setVoted((v) => ({ ...v, [current.page]: true }))}>{feedback.no}</button>
                  </>
                )}
              </span>
              <span className={s.support}><ArrowLink href={feedback.support.href}>{feedback.support.label}</ArrowLink></span>
            </div>
          </article>

          <aside className={s.toc} aria-label={content.tocTitle}>
            <span className={s.tocTitle}>{content.tocTitle}</span>
            {page.toc.map((t) => (
              <a key={t.id} href={`#${t.id}`} className={s.tocLink} aria-current={activeId === t.id ? 'true' : undefined}>
                {t.label}
              </a>
            ))}
          </aside>
        </div>
      </section>
    </>
  );
}
