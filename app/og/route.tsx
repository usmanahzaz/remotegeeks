import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';

let mark: Promise<string> | null = null;
const logo = () => (mark ??= readFile(join(process.cwd(), 'public/images/mark-dark.png')).then((b) => `data:image/png;base64,${b.toString('base64')}`));

/** The link-preview picture for a page: brand colours, the logo and the page title (text only, length-capped). */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('title') ?? '';
  const title = raw.replace(/\s+/g, ' ').trim().slice(0, 90) || 'Build, deploy and host';
  const size = title.length > 60 ? 60 : title.length > 36 ? 70 : 82;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: '#faf9f5', color: '#141413' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={await logo()} width={56} height={55} alt="" />
          <span style={{ fontSize: 38, fontWeight: 600, letterSpacing: -0.5 }}>RemoteGeeks</span>
        </div>
        <div style={{ display: 'flex', fontSize: size, fontWeight: 600, lineHeight: 1.08, letterSpacing: -1.5, maxWidth: 1000 }}>{title}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 28, color: '#5e5d59' }}>
          <div style={{ width: 44, height: 6, borderRadius: 3, background: '#a9502f' }} />
          Apps, domains and business email in one account
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } },
  );
}
