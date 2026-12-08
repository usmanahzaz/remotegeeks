import 'server-only';

/**
 * RemoteGeeks Build (the AI website and app builder) is in development. Its home page and /build only show where
 * the builder can be tried: staging and local. The live site keeps the current home page until BUILD_HOME=on is
 * set there (after the builder is tested end to end). BUILD_HOME=off hides it everywhere.
 * Railway sets RAILWAY_ENVIRONMENT_NAME ("live" / "staging") on every service.
 */
export function buildOpen(): boolean {
  const flag = (process.env.BUILD_HOME ?? '').trim().toLowerCase();
  if (flag === 'on') return true;
  if (flag === 'off') return false;
  return (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() !== 'live';
}
