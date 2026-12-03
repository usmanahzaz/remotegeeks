import Image from 'next/image';
import Link from 'next/link';
import { categoryLabel } from '@/lib/resources/categories';
import type { ArticleView } from '@/lib/resources/articles';
import s from './resources.module.css';

/** What a card shows (no body, so pages don't carry whole articles around). */
export type CardArticle = Pick<ArticleView, 'slug' | 'title' | 'excerpt' | 'category' | 'readingTime' | 'image'>;
export const toCard = ({ slug, title, excerpt, category, readingTime, image }: ArticleView): CardArticle => ({ slug, title, excerpt, category, readingTime, image });

/** One article card: image, category · reading time, title and excerpt. The whole card is the link. */
export function ArticleCard({
  article,
  minRead,
  large = false,
  priority = false,
  headingLevel = 3,
}: {
  article: CardArticle;
  minRead: string;
  large?: boolean;
  priority?: boolean;
  headingLevel?: 2 | 3;
}) {
  const H = `h${headingLevel}` as const;
  return (
    <Link href={`/resources/${article.slug}`} className={`card card--hover zoom ${s.post} ${large ? s.postLarge : ''}`}>
      <div className={s.postImage}>
        {article.image ? (
          <Image
            src={article.image.src}
            alt=""
            width={article.image.width}
            height={article.image.height}
            sizes={large ? '(max-width: 900px) 100vw, 720px' : '(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 380px'}
            priority={priority}
            loading={priority ? undefined : 'lazy'}
          />
        ) : null}
      </div>
      <div className={s.postBody}>
        <span className={s.postMeta}>
          <b>{categoryLabel(article.category)}</b>
          <span aria-hidden="true">·</span>
          <span>
            {article.readingTime} {minRead}
          </span>
        </span>
        <H className={s.postTitle}>{article.title}</H>
        <span className={s.postText}>{article.excerpt}</span>
      </div>
    </Link>
  );
}
