import type { Field, GlobalConfig } from 'payload';
import { staff } from '../access';
import { audit, actorFrom } from '../audit';
import { revalidateSite } from '../revalidate';
import { verificationCode } from '../../lib/seo-verification';

const code = (name: string, label: string, description: string): Field => ({
  name,
  label,
  type: 'text',
  admin: { description },
  validate: (v: unknown) => (!v || verificationCode(String(v)) ? true : 'Paste the verification tag or just its code (letters, numbers, - _ = . :).'),
});

/**
 * Proof for search engines and social sites that we own remotegeeks.com. Each code is shown on every website
 * page as the <meta> tag that service asks for; paste the whole tag or just the code.
 */
export const SeoSettings: GlobalConfig = {
  slug: 'seo-settings',
  label: 'Search engines',
  admin: {
    group: 'Website pages',
    description: 'Verify remotegeeks.com with search engines. Copy the "HTML tag" a service gives you, paste it here (the whole tag or just the code), save, then press Verify on that service. Codes appear on every page of the website within a minute.',
  },
  access: { read: staff('content', 'admin'), update: staff('content', 'admin') },
  fields: [
    code('google', 'Google Search Console', 'Search Console → Add property → URL prefix → https://remotegeeks.com → HTML tag. Example: <meta name="google-site-verification" content="abc123…" />'),
    code('bing', 'Bing Webmaster Tools', 'Bing Webmaster Tools → Add site → HTML Meta Tag (msvalidate.01). Bing can also import the site from Google Search Console instead.'),
    code('yandex', 'Yandex Webmaster', 'Yandex Webmaster → Add site → Meta tag (yandex-verification).'),
    code('facebook', 'Meta (Facebook) domain verification', 'Meta Business Settings → Brand safety → Domains → Meta-tag (facebook-domain-verification).'),
    code('pinterest', 'Pinterest', 'Pinterest → Settings → Claimed accounts → Website → HTML tag (p:domain_verify).'),
    {
      name: 'extra',
      label: 'Other verification tags',
      type: 'array',
      admin: { description: 'For any other service that asks for a <meta name="…" content="…"> tag.', initCollapsed: true },
      fields: [
        { name: 'name', type: 'text', required: true, validate: (v: unknown) => (/^[a-z0-9:._-]{2,60}$/i.test(String(v ?? '')) ? true : 'The tag’s name, e.g. ahrefs-site-verification') },
        { name: 'content', type: 'text', required: true, validate: (v: unknown) => (verificationCode(String(v ?? '')) ? true : 'Paste the tag or just its code.') },
      ],
    },
  ],
  hooks: {
    beforeChange: [
      ({ data }) => {
        // Keep only the code, whether staff pasted the whole <meta> tag or just the value
        for (const k of ['google', 'bing', 'yandex', 'facebook', 'pinterest']) if (typeof data[k] === 'string') data[k] = data[k].trim() ? verificationCode(data[k]) ?? data[k] : null; // anything else is left for the field check to reject
        if (Array.isArray(data.extra)) for (const row of data.extra) if (row && typeof row.content === 'string') row.content = verificationCode(row.content) || row.content;
        return data;
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        const changed = ['google', 'bing', 'yandex', 'facebook', 'pinterest', 'extra'].filter((k) => JSON.stringify(doc[k]) !== JSON.stringify(previousDoc?.[k]));
        if (changed.length) await audit(req.payload, { action: 'website.seo_settings_changed', entity: 'seo-settings', meta: { changed }, ...actorFrom(req) });
        revalidateSite('/', true);
        return doc;
      },
    ],
  },
};
