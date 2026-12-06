import Link from 'next/link';

export const metadata = { title: 'Page not found', robots: { index: false } };

/** The website's "page not found" screen, with the header and footer and a way forward. */
export default function NotFound() {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: '72px 20px' }}>
      <div style={{ maxWidth: 480, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
        <span className="eyebrow">404</span>
        <h1 style={{ font: '400 34px/1.15 var(--font-display, Georgia, serif)', letterSpacing: '-0.03em', margin: 0 }}>We can’t find that page.</h1>
        <p style={{ fontSize: 16, lineHeight: 1.6, color: 'var(--muted, #5e5d59)', margin: 0 }}>
          The address may be mistyped, or the page has moved. These will get you back on track.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link href="/" className="btn btn--dark">Home</Link>
          <Link href="/docs" className="btn btn--light">Docs</Link>
          <Link href="/contact" className="btn btn--light">Contact us</Link>
        </div>
      </div>
    </div>
  );
}
