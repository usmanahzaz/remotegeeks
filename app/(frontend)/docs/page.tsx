import { getDocs } from '@/lib/cms/docs';
import { DocsExplorer } from '@/components/docs/DocsExplorer';

export const metadata = { title: 'Documentation', description: 'Step-by-step guides for deploying apps, buying domains and setting up email with RemoteGeeks.' };

export default async function DocsPage() {
  const docs = await getDocs();
  return <DocsExplorer content={docs} />;
}
