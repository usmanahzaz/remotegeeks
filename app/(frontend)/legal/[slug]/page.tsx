import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LEGAL } from '@/content/legal';
import { buildOpen } from '@/lib/build/flags';
import l from './legal.module.css';
import { pageMeta } from '@/lib/seo';

export function generateStaticParams() {
  return Object.keys(LEGAL).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const doc = LEGAL[(await params).slug];
  const slug = (await params).slug;
  if (!doc) return {};
  const description = doc.summary.length < 70 ? `${doc.summary} Read the full RemoteGeeks ${doc.title}.` : doc.summary;
  return pageMeta({ title: doc.title, description, path: `/legal/${slug}` });
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = LEGAL[slug];
  if (!doc) notFound();
  return (
    <section className="section">
      <div className={`wrap ${l.layout}`}>
        <nav className={l.nav} aria-label="Legal">
          {Object.entries(LEGAL).map(([s, d]) => <Link key={s} href={`/legal/${s}`} aria-current={s === slug ? 'page' : undefined}>{d.title}</Link>)}
        </nav>
        <article className={l.doc}>
          {doc.draft && <p className={l.draft}>Draft — this document is being finalised and may change before launch.</p>}
          <span className="eyebrow">Legal</span>
          <h1>{doc.title}</h1>
          <p className={l.summary}>{doc.summary}</p>
          <p className={l.updated}>Last updated {doc.updated}</p>
          {doc.sections.filter((sec) => sec.only !== 'build' || buildOpen()).map((sec, i) => (
            <section key={sec.heading}>
              <h2>{i + 1}. {sec.heading}</h2>
              {sec.body.map((p) => <p key={p.slice(0, 40)}>{p}</p>)}
            </section>
          ))}
        </article>
      </div>
    </section>
  );
}
