'use client';

import { useEffect } from 'react';

/**
 * What a visitor sees if a page crashes in their browser, instead of the framework's bare "Application error" line:
 * a plain explanation and two ways forward. The error itself is sent to us (once per page load) so the cause can be
 * found: these crashes often depend on the visitor's own browser (an extension, page translation) and can't be seen
 * from the server.
 */
export function report(error: Error & { digest?: string }, where: string) {
  try {
    const key = '__rg_err_sent';
    const w = window as unknown as Record<string, unknown>;
    if (w[key]) return;
    w[key] = true;
    const body = JSON.stringify({
      where,
      message: String(error?.message ?? error).slice(0, 500),
      name: String(error?.name ?? '').slice(0, 80),
      stack: String(error?.stack ?? '').slice(0, 3000),
      digest: error?.digest ?? null,
      url: location.pathname + location.search.replace(/(token|code|sig|state)=[^&]+/g, '$1=…'),
      // Signs that something else is changing the page (translation, extensions)
      translated: !!document.querySelector('font[style*="vertical-align"], html.translated-ltr, html.translated-rtl'),
      foreign: [...document.querySelectorAll('body > *')].map((e) => e.tagName.toLowerCase()).filter((t) => t.includes('-')).slice(0, 10),
    });
    // Tried up to three times: a crash caused by a failed request (a cut-off upload) can leave the connection broken
    // for a moment, and the first attempt would be lost with it
    const send = (left: number) => {
      fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true })
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); })
        .catch(() => { if (left > 0) setTimeout(() => send(left - 1), 3000); });
    };
    send(2);
  } catch { /* reporting must never make things worse */ }
}

export function ErrorScreen({ error, reset, where }: { error: Error & { digest?: string }; reset: () => void; where: string }) {
  useEffect(() => { report(error, where); }, [error, where]);
  return (
    <div style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: '48px 20px', fontFamily: 'var(--font-sans, system-ui, sans-serif)' }}>
      <div style={{ maxWidth: 460, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
        <h1 style={{ font: '400 30px/1.15 var(--font-display, Georgia, serif)', letterSpacing: '-0.03em', margin: 0 }}>This page hit a problem.</h1>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--muted, #5e5d59)', margin: 0 }}>
          Nothing was charged and nothing was lost on our side. Try again; if it happens once more, reload the page. We’ve been told about it automatically.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" className="btn btn--dark" onClick={() => reset()}>Try again</button>
          <button type="button" className="btn btn--light" onClick={() => window.location.reload()}>Reload the page</button>
        </div>
        <p style={{ fontSize: 13, color: 'var(--faint, #87867f)', margin: 0 }}>
          Still stuck? A browser extension or automatic page translation can cause this: try a private window, or <a href="/contact" className="link-inline">contact us</a> and we’ll finish it with you.
        </p>
      </div>
    </div>
  );
}
