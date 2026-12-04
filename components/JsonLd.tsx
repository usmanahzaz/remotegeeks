import { jsonLd } from '@/lib/resources/site';

/** Structured data for search engines: one script with an @graph of the given items. */
export function JsonLd({ items }: { items: object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ '@context': 'https://schema.org', '@graph': items }) }} />;
}
