'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { ArrowLink } from '@/components/ui';
import type { docs as DocsContent, DocBlock, CodeLine } from '@/content/docs';
import s from './docs.module.css';

type Content = typeof DocsContent;

/** Renders `**bold**` segments from content strings. */
function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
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
export function DocsExplorer({ content }: { content: Content }) {
  const { hero, nav, pages, search, feedback } = content;
  const [item, setItem] = useState(content.defaultItem);
  const [query, setQuery] = useState('');
  const [voted, setVoted] = useState<Record<string, boolean>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const articleRef = useRef<HTMLElement>(null);

  const current = nav.flatMap((g) => g.items).find((it) => it.key === item) ?? nav[0].items[0];
  const page = pages[current.page];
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

  const pick = (key: string) => {
    setItem(key);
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
            <h1 className={`enter ${s.heroTitle}`}>
              {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
            </h1>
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
                if (e.key === 'Enter' && firstMatch) pick(firstMatch.key);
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
                    <button
                      key={it.key}
                      type="button"
                      className={s.navItem}
                      aria-current={it.key === item ? 'page' : undefined}
                      onClick={() => pick(it.key)}
                    >
                      {highlight(it.label, q)}
                    </button>
                  ))}
                </div>
              ))
            )}
          </nav>

          <article ref={articleRef} className={s.article}>
            <span className={s.crumb}>{content.breadcrumbRoot} / {page.section}</span>
            <div key={current.page} className={`fade-in ${s.content}`}>
              <h2 className={s.title}>{page.title}</h2>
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
