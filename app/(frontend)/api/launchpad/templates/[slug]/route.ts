import { NextResponse } from 'next/server';
import { strToU8, zipSync } from 'fflate';
import { findTemplate } from '@/lib/launchpad/templates';

/** The files of a starter template as a zip: change them, then upload the folder as a new version. Our own files, the same for everyone. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const t = findTemplate((await params).slug);
  if (t?.kind !== 'starter') return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const zip = zipSync(Object.fromEntries(t.files().map((f) => [`${t.slug}/${f.path}`, strToU8(f.content)])), { level: 6 });
  return new NextResponse(Buffer.from(zip), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${t.slug}.zip"`, 'Cache-Control': 'public, max-age=3600' },
  });
}
