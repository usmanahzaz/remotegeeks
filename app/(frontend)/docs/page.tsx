import { getDocs } from '@/lib/cms/docs';
import { DocsExplorer } from '@/components/docs/DocsExplorer';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({ title: 'Documentation and Guides', description: 'Step-by-step guides for deploying apps, connecting your own domain, buying and transferring domains, setting up business email and backups with RemoteGeeks.', path: '/docs' });

export default async function DocsPage() {
  const docs = await getDocs();
  return <DocsExplorer content={docs} />;
}
