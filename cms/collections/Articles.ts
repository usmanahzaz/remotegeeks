import type { Access, CollectionConfig } from 'payload';
import { staff, staffRole } from '../access';
import { revalidateSite } from '../revalidate';
import { ARTICLE_CATEGORIES } from '../../lib/resources/categories';
import { readingMinutes } from '../../lib/resources/markdown';

/** Visitors see published articles; staff see drafts too. */
const publishedOrStaff: Access = ({ req }) => (staffRole(req.user) ? true : { status: { equals: 'published' } });

/**
 * Resources articles (/resources/<slug>). The body is Markdown: ## sections, lists, tables, ```code``` blocks,
 * callouts (> [!TIP]) and diagrams. The built-in articles come from /content/articles via the start-up seed, which
 * only refreshes an article while nobody has edited it here.
 */
export const Articles: CollectionConfig = {
  slug: 'articles',
  labels: { singular: 'Article', plural: 'Articles' },
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'category', 'status', 'featured', 'publishedAt'],
    listSearchableFields: ['title', 'slug', 'excerpt'],
    description: 'Guides and tutorials on /resources. Only published articles are shown on the site.',
    preview: (doc) => (doc?.slug ? `/resources/${doc.slug}` : null),
  },
  access: { read: publishedOrStaff, create: staff('content', 'admin'), update: staff('content', 'admin'), delete: staff('content', 'admin') },
  defaultSort: '-publishedAt',
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'The address: /resources/<slug>. Lowercase letters, numbers and dashes. Changing it breaks old links.' },
      validate: (v: unknown) => (typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ? true : 'Use lowercase letters, numbers and dashes only.'),
    },
    { name: 'subtitle', type: 'text', admin: { description: 'One sentence under the title on the article page.' } },
    { name: 'excerpt', type: 'textarea', required: true, maxLength: 300, admin: { description: 'Shown on cards and in search results. Keep it under 160 characters.' } },
    {
      type: 'row',
      fields: [
        { name: 'category', type: 'select', required: true, options: ARTICLE_CATEGORIES.map((c) => ({ label: c.label, value: c.value })), admin: { width: '50%' } },
        { name: 'author', type: 'text', defaultValue: 'RemoteGeeks Editorial Team', admin: { width: '50%' } },
      ],
    },
    { name: 'tags', type: 'text', hasMany: true, admin: { description: 'Lowercase keywords, e.g. nodejs, dns, backups.' } },
    { name: 'featuredImage', type: 'upload', relationTo: 'media', admin: { description: '16:9, at least 1600 × 900. Its alt text describes the picture.' } },
    {
      name: 'body',
      type: 'code',
      required: true,
      admin: {
        language: 'markdown',
        description: 'Markdown. ## for sections (they make the table of contents), ### for sub-sections, ```bash for code, > [!TIP] for a callout, | tables |, and ![Alt](/images/articles/diagrams/name.svg "Caption") for a diagram. A section called “Frequently asked questions” with ### questions is also published as FAQ data for search engines.',
      },
    },
    { name: 'relatedArticles', type: 'relationship', relationTo: 'articles', hasMany: true, maxRows: 4, admin: { description: 'Shown under the article. Leave empty to pick from the same category.' } },
    {
      name: 'seo',
      label: 'Search engines',
      type: 'group',
      fields: [
        { name: 'title', type: 'text', admin: { description: 'Up to 60 characters. Defaults to the title.' } },
        { name: 'description', type: 'textarea', admin: { description: '140–160 characters. Defaults to the excerpt.' } },
        { name: 'canonical', type: 'text', admin: { description: 'Only if this article was first published elsewhere: the full original address.' } },
      ],
    },

    // Sidebar
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      required: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'featured', type: 'checkbox', defaultValue: false, admin: { position: 'sidebar', description: 'Shown in the Featured row on /resources.' } },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar', date: { pickerAppearance: 'dayOnly' }, description: 'Set automatically when first published.' } },
    { name: 'contentUpdatedAt', label: 'Last updated', type: 'date', admin: { position: 'sidebar', date: { pickerAppearance: 'dayOnly' }, description: 'Shown as “Updated”. Change it when the content changes meaningfully.' } },
    { name: 'reviewedAt', label: 'Facts reviewed', type: 'date', admin: { position: 'sidebar', date: { pickerAppearance: 'dayOnly' }, description: 'For fast-moving topics: when the facts were last checked.' } },
    { name: 'readingTime', label: 'Reading time (minutes)', type: 'number', admin: { position: 'sidebar', readOnly: true, description: 'Worked out from the body when saved.' } },
    { name: 'helpfulYes', label: 'Found it helpful', type: 'number', defaultValue: 0, admin: { position: 'sidebar', readOnly: true } },
    { name: 'helpfulNo', label: 'Not helpful', type: 'number', defaultValue: 0, admin: { position: 'sidebar', readOnly: true } },
    // Fingerprint of the built-in version, so the seed knows whether anyone edited the article here
    { name: 'seedHash', type: 'text', admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        if (typeof data.body === 'string') data.readingTime = readingMinutes(data.body);
        if (data.status === 'published' && !data.publishedAt && !originalDoc?.publishedAt) data.publishedAt = new Date().toISOString();
        return data;
      },
    ],
    afterChange: [
      ({ doc, previousDoc, context }) => {
        if (context?.skipRevalidate) return doc;
        revalidateSite('/resources');
        revalidateSite(`/resources/${doc.slug}`);
        if (previousDoc?.slug && previousDoc.slug !== doc.slug) revalidateSite(`/resources/${previousDoc.slug}`);
        return doc;
      },
    ],
    afterDelete: [
      ({ doc }) => {
        revalidateSite('/resources');
        revalidateSite(`/resources/${doc.slug}`);
      },
    ],
  },
};
