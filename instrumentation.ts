/** Runs once when the Next.js server starts. The worker only exists in the Node.js runtime (not edge). */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./instrumentation-node');
  }
}
