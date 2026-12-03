'use client';

import { useState } from 'react';

export function CopyLinkButton({ url, label, done, className }: { url: string; label: string; done: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        } catch {
          /* no clipboard access */
        }
      }}
    >
      {copied ? done : label}
    </button>
  );
}
