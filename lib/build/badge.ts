/**
 * "Built with RemoteGeeks": a small link in the corner of live Build sites on plans that show it (Basic, and the test
 * allowance without a plan). It is added only to the copy that goes live, never to the customer's own files, so the
 * code they see and download stays theirs. A plan without the badge removes it at the next "Update live site".
 */

const STYLE = [
  'position:fixed', 'right:12px', 'bottom:12px', 'z-index:2147483647', 'display:inline-flex', 'align-items:center', 'gap:6px',
  'padding:7px 11px', 'border-radius:999px', 'background:#141413', 'color:#faf9f5', 'font:500 12px/1 system-ui,-apple-system,Segoe UI,sans-serif',
  'text-decoration:none', 'box-shadow:0 2px 10px rgba(0,0,0,.18)', 'opacity:.92',
].join(';');

/** The badge's link: our Build page, tagged so sign-ups from it can be counted. */
export function badgeHref(site = process.env.NEXT_PUBLIC_SERVER_URL || 'https://remotegeeks.com'): string {
  return `${site.replace(/\/$/, '')}/build?utm_source=badge&utm_medium=built-with&utm_campaign=build`;
}

export function badgeHtml(href = badgeHref()): string {
  return `<a id="rg-badge" href="${href}" target="_blank" rel="noopener" style="${STYLE}">Built with RemoteGeeks</a>`;
}

/** The site's index.html with the badge just before </body> (or at the end when there is none). */
export function withBadge(indexHtml: string, href = badgeHref()): string {
  if (indexHtml.includes('id="rg-badge"')) return indexHtml;
  const tag = badgeHtml(href);
  const at = indexHtml.toLowerCase().lastIndexOf('</body>');
  return at === -1 ? `${indexHtml}\n${tag}\n` : `${indexHtml.slice(0, at)}  ${tag}\n  ${indexHtml.slice(at)}`;
}
