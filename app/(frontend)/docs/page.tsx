import { getContent } from '@/lib/cms/get-content';
import { DocsExplorer } from '@/components/docs/DocsExplorer';

export const metadata = { title: 'Documentation' };

export default async function DocsPage() {
  const docs = await getContent('docs');
  return <DocsExplorer content={docs} />;
}
