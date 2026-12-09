import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { build } from '@/content/build';
import { BuildHero, BuildKinds, BuildStack, BuildSteps, BuildPricing } from '@/components/build/BuildSections';
import { FaqSection } from '@/components/hosting/sections';
import { CtaBanner } from '@/components/ui';
import { breadcrumbLd, faqLd, pageMeta, serviceLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

export function generateMetadata(): Metadata {
  return pageMeta({ title: build.meta.title, description: build.meta.description, path: '/geekie', absoluteTitle: true });
}

/** Geekie's own product page (the site menu links here): the same sections as the builder home, without the other services. */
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
      <BuildHero />
      <BuildKinds />
      <BuildStack />
      <BuildSteps />
      <BuildPricing />
      <FaqSection
        eyebrow="FAQ"
        title="Questions, answered."
        note={{ before: 'Can’t find what you need? ', link: { label: 'Talk to our team', href: '/contact' }, after: '.' }}
        items={build.faq}
      />
      <CtaBanner {...build.cta} />
    </>
  );
}
