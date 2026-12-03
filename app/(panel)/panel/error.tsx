'use client';

import { ErrorScreen } from '@/components/ErrorScreen';

/** A crash in the browser shows a way forward (and reports itself) instead of a bare error line. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen error={error} reset={reset} where="portal" />;
}
