/**
 * The built-in articles: one Markdown file per article in /content/articles. The start-up seed loads them into the
 * CMS (Articles collection); the site falls back to them only when the CMS can't be read.
 */
import fs from 'fs';
import path from 'path';
import { parseFrontMatter } from './markdown';
import { isCategory, type ArticleCategory } from './categories';

export type ArticleSource = {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: ArticleCategory;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  publishedAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  featured: boolean;
  related: string[];
  /** /images/articles/<slug>.jpg when that file exists */
  image: string | null;
  imageAlt: string;
  /** Optional byline (a person); empty means the RemoteGeeks Editorial Team */
  author: string;
  body: string;
};

export const ARTICLES_DIR = path.resolve(process.cwd(), 'content/articles');
const IMAGES_DIR = path.resolve(process.cwd(), 'public/images/articles');

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : typeof v === 'string' && v ? v.split(',').map((s) => s.trim()) : []);

export function parseArticle(file: string, src: string): ArticleSource {
  const { data, body } = parseFrontMatter(src);
  const slug = str(data.slug) || path.basename(file, '.md');
  const category = str(data.category);
  if (!isCategory(category)) throw new Error(`${file}: unknown category "${category}"`);
  if (!str(data.title)) throw new Error(`${file}: missing title`);
  const image = ['webp', 'jpg', 'png'].map((ext) => `${slug}.${ext}`).find((f) => fs.existsSync(path.join(IMAGES_DIR, f)));
  return {
    slug,
    title: str(data.title),
    subtitle: str(data.subtitle),
    excerpt: str(data.excerpt),
    category,
    tags: list(data.tags),
    seoTitle: str(data.seoTitle),
    seoDescription: str(data.seoDescription),
    publishedAt: str(data.publishedAt),
    updatedAt: str(data.updatedAt) || str(data.publishedAt),
    reviewedAt: str(data.reviewedAt) || null,
    featured: str(data.featured) === 'true',
    related: list(data.related),
    image: image ? `/images/articles/${image}` : null,
    imageAlt: str(data.imageAlt),
    author: str(data.author),
    body: body.trim(),
  };
}

/** Every article file, newest first (then by title). */
export function loadArticleFiles(dir = ARTICLES_DIR): ArticleSource[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => parseArticle(f, fs.readFileSync(path.join(dir, f), 'utf8')))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.title.localeCompare(b.title));
}
