import type { Metadata } from 'next';
import { SITE_URL, absolute } from '@/lib/resources/site';

export const SITE_NAME = 'RemoteGeeks';
const SUFFIX = ` — ${SITE_NAME}`;

/** The branded 1200×630 share picture for a page, with its title on it (app/og/route.tsx). */
export const ogImage = (title: string) => absolute(`/og?title=${encodeURIComponent(title.slice(0, 90))}`);

/** "Title — RemoteGeeks", unless that would be cut off in search results; then the title alone. */
export const withBrand = (title: string) => ((title + SUFFIX).length > 65 ? title : title + SUFFIX);

/** A page title from the CMS, or a fuller one for search when the CMS only holds the bare product name. */
export const seoTitle = (cms: string | undefined, fuller: string) => (!cms || cms.split(' ').length <= 2 ? fuller : cms);

/**
 * Everything search engines and link previews read for one public page: title, description, the canonical
 * address, and Open Graph / X cards. `path` is the page's own address (canonical, so query strings that only
 * filter or track are dropped unless given here).
 */
export function pageMeta({ title, description, path, image, absoluteTitle = false }: {
  title: string;
  description: string;
  path: string;
  /** A picture for link previews; defaults to the branded title card. */
  image?: string;
  /** The title is used as is, without " — RemoteGeeks". */
  absoluteTitle?: boolean;
}): Metadata {
  const url = absolute(path);
  // Long titles get cut in search results: the brand suffix goes first
  const full = absoluteTitle ? title : withBrand(title);
  const img = image ? absolute(image) : ogImage(title);
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title: full, description, siteName: SITE_NAME, locale: 'en_GB', images: [{ url: img, width: 1200, height: 630, alt: full }] },
    twitter: { card: 'summary_large_image', title: full, description, images: [img] },
  };
}

/** Who we are, for search engines and AI answers (home page). */
export const organizationLd = (description: string) => ({
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: { '@type': 'ImageObject', url: absolute('/images/logo.png'), width: 917, height: 133 },
  description,
  legalName: 'Digital Otters FZE LLC',
  address: { '@type': 'PostalAddress', streetAddress: 'SPC Free Zone', addressLocality: 'Sharjah', addressCountry: 'AE' },
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', url: absolute('/contact'), availableLanguage: ['English'] },
});

export const websiteLd = () => ({
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: SITE_URL,
  inLanguage: 'en-GB',
  publisher: { '@id': `${SITE_URL}/#organization` },
});

/** Questions and answers that are visible on the page. */
export const faqLd = (items: { q: string; a: string }[]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })),
});

/** Home › … › this page. Each crumb is [name, path]. */
export const breadcrumbLd = (crumbs: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })),
});

/** A product or service with its monthly prices, shown on the page. */
export const serviceLd = ({ name, description, path, prices, category }: { name: string; description: string; path: string; prices?: { name: string; price: number; currency: string }[]; category?: string }) => ({
  '@type': 'Service',
  name,
  description,
  url: absolute(path),
  serviceType: category ?? name,
  provider: { '@id': `${SITE_URL}/#organization` },
  areaServed: 'Worldwide',
  ...(prices?.length
    ? { offers: prices.map((p) => ({ '@type': 'Offer', name: p.name, price: p.price.toFixed(2), priceCurrency: p.currency, url: absolute(path), availability: 'https://schema.org/InStock' })) }
    : {}),
});
