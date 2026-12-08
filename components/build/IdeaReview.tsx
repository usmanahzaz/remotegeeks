'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { IDEA_KEY } from './PromptBox';

/** Shows the idea from the home page box. Placeholder until the plan preview and builder are built. */
export function IdeaReview() {
  const [idea, setIdea] = useState<string | null>(null);
  useEffect(() => {
    try { setIdea(sessionStorage.getItem(IDEA_KEY) ?? ''); } catch { setIdea(''); }
  }, []);

  if (idea === null) return null;
  return (
    <div className="stack" style={{ gap: 20 }}>
      <span className="eyebrow">RemoteGeeks Build</span>
      <h1 className="h2">{idea ? 'Your idea is saved.' : 'Start with your idea.'}</h1>
      {idea && (
        <blockquote className="card" style={{ margin: 0, padding: '20px 22px', fontSize: 17, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
          {idea}
        </blockquote>
      )}
      <p className="lead">
        The builder is still being made. Next, this page will show the pages and features we&apos;ll build, then
        sign-up and payment, then the builder itself.
      </p>
      <div><Link href="/#build" className="btn btn--light">{idea ? 'Change my idea' : 'Describe your idea'}</Link></div>
    </div>
  );
}
