import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { build } from '@/content/build';
import { BuildSteps, BuildPricing } from '@/components/build/BuildSections';
import { GeekieHero, GeekieFacts, GeekieTour, GeekieMade, GeekieCompare } from '@/components/build/GeekieProduct';
import { FaqSection } from '@/components/hosting/sections';
import { CtaBanner } from '@/components/ui';
import { breadcrumbLd, faqLd, pageMeta, serviceLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

export function generateMetadata(): Metadata {
  return pageMeta({ title: build.meta.title, description: build.meta.description, path: '/geekie', absoluteTitle: true });
}

/** Geekie's product page (the site menu links here). The home page leads with the prompt box; this one explains the product. */
export default function GeekiePage() {
  if (!buildOpen()) notFound();
  return (
    <>
      <JsonLd
        items={[
          serviceLd({ name: 'Geekie', description: build.meta.description, path: '/geekie', category: 'AI website and app builder' }),
          breadcrumbLd([['Home', '/'], ['Geekie', '/geekie']]),
          faqLd(build.faq),
        ]}
      />
      <GeekieHero />
      <GeekieFacts />
      <GeekieTour />
      <GeekieMade />
      <GeekieCompare />
      <BuildSteps />
      <BuildPricing startHref="/build" />
      <FaqSection
        eyebrow="FAQ"
        title="Questions, answered."
        note={{ before: 'Can’t find what you need? ', link: { label: 'Talk to our team', href: '/contact' }, after: '.' }}
        items={build.faq}
      />
      <CtaBanner {...build.cta} primary={{ ...build.cta.primary, href: '/build' }} secondary={{ ...build.cta.secondary, href: '#pricing' }} />
    </>
  );
}
