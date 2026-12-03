import { getPayloadClient } from '@/lib/panel/session';
import { bundleLinkValid } from '@/lib/launchpad/bundle';
import { readBundle } from '@/lib/launchpad/upload-source';

export const dynamic = 'force-dynamic';

/**
 * The build server downloads an app's uploaded files here, with the short-lived signed link from the build recipe
 * (lib/launchpad/upload-source.ts). No link, a changed link or an expired one: nothing.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1 || !bundleLinkValid(process.env.PAYLOAD_SECRET ?? '', n, url.searchParams.get('exp'), url.searchParams.get('sig'))) {
    return new Response('Not found', { status: 404 });
  }
  const data = await readBundle(await getPayloadClient(), n);
  if (!data) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'application/gzip', 'Content-Length': String(data.length), 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } });
}
