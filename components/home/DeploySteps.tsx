'use client';

import { useEffect, useRef, useState } from 'react';
import type { home as HomeContent, LogTone } from '@/content/home';
import s from './home.module.css';

const TONE: Record<LogTone, string> = {
  plain: 'var(--line-2)',
  muted: 'var(--faint)',
  green: 'var(--green-light)',
  accent: 'var(--peach)',
  amber: '#fcd34d',
};

/**
 * Five-step walkthrough. Auto-advances gently while in view until the visitor
 * picks a step themselves; then it stays where they put it.
 */
export function DeploySteps({ deploy }: { deploy: typeof HomeContent.deploy }) {
  const steps = deploy.steps;
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(true);
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto || !inView) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setStep((v) => (v + 1) % steps.length), 4200);
    return () => clearTimeout(t);
  }, [auto, inView, step, steps.length]);

  const current = steps[step];

  return (
    <div ref={ref} className={s.deploy}>
      <div className={s.deployIntro}>
      <span className="eyebrow">{deploy.eyebrow}</span>
      <h2 className="h2">{deploy.title}</h2>
      <ol className={s.steps}>
        {steps.map((st, i) => {
          const on = i === step;
          return (
            <li key={st.title}>
              <button
                className={`${s.step} ${on ? s.stepOn : ''}`}
                aria-current={on ? 'step' : undefined}
                onClick={() => { setAuto(false); setStep(i); }}
              >
                <span className={s.stepNum}>{String(i + 1).padStart(2, '0')}</span>
                <span className={s.stepBody}>
                  <span className={s.stepTitle}>{st.title}</span>
                  <span className={`collapse ${on ? 'is-open' : ''}`}>
                    <span><span className={s.stepText}>{st.text}</span></span>
                  </span>
                </span>
                {on && auto && inView && <span key={step} className={s.stepProgress} />}
              </button>
            </li>
          );
        })}
      </ol>
      </div>

      <div className={`terminal ${s.deployTerm}`}>
        <div className="terminal__bar"><i /><i /><i /><span key={current.file} className="fade-in">{current.file}</span></div>
        <div className={s.deployLog} key={step}>
          {current.log.map(({ text, tone }, i) => (
            <span key={i} className="fade-in" style={{ animationDelay: `${i * 140}ms` }}>
              <span style={{ color: 'var(--muted)' }}>{String(i + 1).padStart(2, '0')}</span>{'  '}
              <span style={{ color: TONE[tone] }}>{text}</span>
            </span>
          ))}
          <span className={s.cursor} style={{ animationDelay: `${current.log.length * 140}ms` }} />
        </div>
      </div>
    </div>
  );
}
