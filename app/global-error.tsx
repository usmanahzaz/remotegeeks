'use client';

import { useEffect } from 'react';
import { report } from '@/components/ErrorScreen';

/**
 * Last resort: a crash in a root layout itself. Replaces the whole document, so it carries its own minimal styles.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { report(error, 'root'); }, [error]);
  const btn = { height: 44, padding: '0 20px', borderRadius: 999, border: '1px solid #141413', font: '600 15px system-ui, sans-serif', cursor: 'pointer' } as const;
  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#faf9f5', color: '#141413', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div style={{ maxWidth: 460, textAlign: 'center' }}>
            <h1 style={{ fontSize: 28, fontWeight: 500, margin: '0 0 12px' }}>This page hit a problem.</h1>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: '#5e5d59', margin: '0 0 20px' }}>Nothing was charged and nothing was lost on our side. Try again, or reload the page. We’ve been told about it automatically.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" style={{ ...btn, background: '#141413', color: '#fff' }} onClick={() => reset()}>Try again</button>
              <button type="button" style={{ ...btn, background: '#fff', color: '#141413' }} onClick={() => window.location.reload()}>Reload the page</button>
            </div>
            <p style={{ fontSize: 13, color: '#87867f', marginTop: 18 }}>Still stuck? Try a private window, or <a href="/contact" style={{ color: '#141413' }}>contact us</a>.</p>
          </div>
        </div>
      </body>
    </html>
  );
}
