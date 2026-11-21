'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Segmented } from '@/components/interactive';
import type { Article, ArticleCategory } from '@/content/resources';
import s from './resources.module.css';

type Filter = 'All' | ArticleCategory;

/** Category tabs + article grid. The grid re-keys on change so cards fade back in, staggered. */
export function ArticleFilter({
  eyebrow,
  title,
  filterLabel,
  allLabel,
  categories,
  items,
  emptyTitle,
  emptyText,
}: {
  eyebrow: string;
  title: string;
  filterLabel: string;
  allLabel: string;
  categories: ArticleCategory[];
  items: Article[];
  emptyTitle: string;
  emptyText: string;
}) {
  const [cat, setCat] = useState<Filter>('All');
  const posts = cat === 'All' ? items : items.filter((p) => p.category === cat);
  const options = [{ value: 'All' as Filter, label: allLabel }, ...categories.map((c) => ({ value: c as Filter, label: c }))];

  return (
    <>
      <div className={s.articlesHead}>
        <div className="section-head">
          <span className="eyebrow">{eyebrow}</span>
          <h2 className="h2">{title}</h2>
        </div>
        <div className={s.filters}>
          <Segmented options={options} value={cat} onChange={setCat} label={filterLabel} />
        </div>
      </div>

      <div className={s.grid} aria-live="polite">
        {posts.length === 0 ? (
          <div key={`empty-${cat}`} className={`fade-in ${s.empty}`}>
            <strong>{emptyTitle}</strong>
            <span>{emptyText}</span>
          </div>
        ) : (
          posts.map((p, i) => (
            <Link
              key={`${cat}-${p.slug}`}
              href={p.href}
              className={`card card--hover zoom fade-in ${s.post}`}
              style={{ ['--delay' as string]: `${Math.min(i, 6) * 50}ms` }}
            >
              <div className={s.postImage}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt="" loading="lazy" />
              </div>
              <div className={s.postBody}>
                <span className={s.postMeta}><b>{p.category}</b>·<span>{p.readTime}</span></span>
                <span className={s.postTitle}>{p.title}</span>
                <span className={s.postText}>{p.excerpt}</span>
              </div>
            </Link>
          ))
        )}
      </div>
    </>
  );
}
