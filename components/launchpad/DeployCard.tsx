'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import s from './launchpad.module.css';

type Deploy = { app: string; branch: string; commit: string; steps: string[]; url: string; status: string };

/**
 * Hero visual: a deploy running step by step, ending on the live URL, then starting again.
 * Shows the finished state straight away for people who prefer reduced motion.
 */
export function DeployCard({ deploy }: { deploy: Deploy }) {
  const total = deploy.steps.length;
  const [done, setDone] = useState(total); // server render + reduced motion: finished deploy

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setDone(0);
    let n = 0;
    const id = window.setInterval(() => {
      n = n >= total + 4 ? 0 : n + 1; // pause on "Live" for a few ticks before replaying
      setDone(Math.min(n, total));
    }, 700);
    return () => window.clearInterval(id);
  }, [total]);

  const live = done >= total;
  return (
    <div className={`window ${s.deploy}`} role="img" aria-label={`Deploy of ${deploy.app}: ${deploy.steps.join(', ')}. ${deploy.status} at ${deploy.url}`}>
      <div className={s.deployHead}>
        <span className={s.deployApp}>
          <span className={s.appMark} aria-hidden="true">{deploy.app.slice(0, 1).toUpperCase()}</span>
          <span>
            <strong>{deploy.app}</strong>
            <small>{deploy.branch} · {deploy.commit}</small>
          </span>
        </span>
        <span className={`${s.status} ${live ? s.statusLive : s.statusBuilding}`}>
          <span className={s.statusDot} />
          {live ? deploy.status : 'Building'}
        </span>
      </div>
      <ol className={s.deploySteps} aria-hidden="true">
        {deploy.steps.map((step, i) => (
          <li key={step} className={i < done ? s.stepDone : i === done ? s.stepNow : s.stepTodo}>
            <span className={s.stepIcon}>{i < done ? '✓' : i === done ? '' : '·'}</span>
            {step}
          </li>
        ))}
      </ol>
      <div className={`${s.deployUrl} ${live ? s.deployUrlLive : ''}`} aria-hidden="true">
        <Icon name="lock" size={14} strokeWidth={2} />
        <span>https://{deploy.url}</span>
      </div>
    </div>
  );
}
