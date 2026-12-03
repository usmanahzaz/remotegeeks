'use client';

import Link from 'next/link';
import { useState } from 'react';
import s from './article.module.css';

/** “Was this article helpful?” The answer is counted on the article in the CMS (Found it helpful / Not helpful). */
export function ArticleFeedback({
  slug,
  question,
  yes,
  no,
  thanks,
  support,
}: {
  slug: string;
  question: string;
  yes: string;
  no: string;
  thanks: string;
  support: { label: string; href: string };
}) {
  const [answered, setAnswered] = useState<null | boolean>(null);
  const send = (helpful: boolean) => {
    setAnswered(helpful);
    fetch('/api/resources/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug, helpful }), keepalive: true }).catch(() => {});
  };
  return (
    <div className={s.feedback}>
      <div className={s.feedbackAsk} aria-live="polite">
        {answered === null ? (
          <>
            <span>{question}</span>
            <button type="button" className={s.feedbackBtn} onClick={() => send(true)}>{yes}</button>
            <button type="button" className={s.feedbackBtn} onClick={() => send(false)}>{no}</button>
          </>
        ) : (
          <span>{thanks}</span>
        )}
      </div>
      {answered === false ? <Link href={support.href} className="link-arrow">{support.label}</Link> : null}
    </div>
  );
}
