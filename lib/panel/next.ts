/**
 * Where sign-in may send the customer afterwards: a portal page, or the GitHub connection callback (GitHub's return
 * trip has to finish after signing in, or the connection is lost). Never another site.
 */
export function isSafeNext(v: unknown): v is string {
  if (typeof v !== 'string' || v.startsWith('//') || v.includes('\\')) return false;
  return v === '/panel' || v.startsWith('/panel/') || v.startsWith('/panel?') || v.startsWith('/api/launchpad/github/callback?');
}
