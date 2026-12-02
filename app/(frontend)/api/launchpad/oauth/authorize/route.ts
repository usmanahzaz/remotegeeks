import { currentOrigin } from '@/lib/panel/url';

export const dynamic = 'force-dynamic';

/** Authorization endpoint: the customer signs in and approves on /panel/authorize (same query). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  return Response.redirect(`${await currentOrigin()}/panel/authorize${url.search}`, 302);
}
