'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { createProject, planIdea } from '@/lib/build/actions';
import type { Plan } from '@/lib/build/plan';
import { IDEA_KEY, PromptBox } from './PromptBox';
import { build } from '@/content/build';
import s from './start.module.css';

const PLAN_KEY = 'rg-build-plan';

/**
 * /build: the idea from the home page → the free plan preview → "Build it". Signed-out visitors sign up first; the
 * idea and its plan are kept in this browser, so they come back to the same plan without asking for it again.
 */
export function BuildStart({ signedIn, database = false }: { signedIn: boolean; /** the account's plan includes a database */ database?: boolean }) {
  const router = useRouter();
  const [idea, setIdea] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (text: string) => {
    setIdea(text);
    setPlan(null);
    setError('');
    if (!text) return;
    try {
      const cached = JSON.parse(localStorage.getItem(PLAN_KEY) ?? 'null') as { idea: string; plan: Plan } | null;
      if (cached?.idea === text) { setPlan(cached.plan); return; }
    } catch { /* ignore */ }
    planIdea(text).then((r) => {
      if (!r.ok) { setError(r.error); return; }
      setPlan(r.plan);
      try { localStorage.setItem(PLAN_KEY, JSON.stringify({ idea: text, plan: r.plan })); } catch { /* ignore */ }
    }).catch(() => setError('We couldn’t reach the server. Check your connection and try again.'));
  };

  useEffect(() => {
    let text = '';
    try { text = localStorage.getItem(IDEA_KEY) ?? ''; } catch { /* storage blocked */ }
    load(text);
  }, []);

  const changeIdea = () => {
    try { localStorage.removeItem(IDEA_KEY); } catch { /* ignore */ }
    setIdea('');
    setPlan(null);
    setError('');
  };

  const start = async () => {
    if (!idea || !plan) return;
    setBusy(true);
    setError('');
    const r = await createProject(idea, plan).catch(() => null);
    if (!r?.ok) { setBusy(false); setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    try { localStorage.removeItem(IDEA_KEY); localStorage.removeItem(PLAN_KEY); } catch { /* ignore */ }
    router.push(`/panel/build/${r.id}`);
  };

  if (idea === null) return null;

  if (!idea) {
    return (
      <div className={s.empty}>
        <h1 className="h2">What do you want to build?</h1>
        <PromptBox placeholders={build.hero.placeholders} button={build.hero.button} hint={build.hero.hint} chips={build.hero.chips} onIdea={load} />
      </div>
    );
  }

  return (
    <div className={s.wrap}>
      <div className={s.idea}>
        <span className="eyebrow">Your idea</span>
        <p>{idea}</p>
        <button type="button" className={`link-inline ${s.change}`} onClick={changeIdea}>Change it</button>
      </div>

      {!plan && !error && (
        <div className={s.loading} role="status">
          <span className={s.spinner} aria-hidden="true" />
          Planning your pages and features…
        </div>
      )}

      {error && <p className={s.error} role="alert">{error}</p>}

      {plan && (
        <article className={`card ${s.plan}`}>
          <header className={s.planHead}>
            <span className={s.swatch} style={{ background: plan.look.accent }} aria-hidden="true" />
            <div>
              <h1 className={s.planName}>{plan.name}</h1>
              <p className="muted">{plan.summary}</p>
            </div>
          </header>

          <div className={s.cols}>
            <section>
              <h2 className={s.label}>Pages</h2>
              <ol className={s.pages}>
                {plan.pages.map((p) => <li key={p.name}><b>{p.name}</b><span>{p.about}</span></li>)}
              </ol>
            </section>
            <section>
              <h2 className={s.label}>Features</h2>
              <ul className={s.features}>
                {plan.features.map((f) => <li key={f}><Icon name="check" size={16} strokeWidth={2.2} />{f}</li>)}
              </ul>
              <h2 className={s.label} style={{ marginTop: 20 }}>Look</h2>
              <p className={s.look}>
                <span className={s.dot} style={{ background: plan.look.accent }} />
                <span className={s.dot} style={{ background: plan.look.background }} />
                {plan.look.mood}, {plan.look.font === 'serif' ? 'classic serif' : 'clean sans-serif'} font
              </p>
            </section>
          </div>

          {plan.needsStarterReason && (
            <p className={s.note}>
              <Icon name="database" size={16} />
              {database
                ? <span><b>{plan.needsStarterReason}.</b> Your plan includes them, so we’ll build them in.</span>
                : <span><b>{plan.needsStarterReason}.</b> We’ll build the pages now; sign-in and saved data arrive with the Starter plan.</span>}
            </p>
          )}

          <footer className={s.actions}>
            {signedIn ? (
              <button type="button" className="btn btn--dark" onClick={start} disabled={busy}>
                {busy ? 'Starting…' : 'Build it'}
                {!busy && <Icon name="arrow" size={16} strokeWidth={2} className="arrow" />}
              </button>
            ) : (
              <>
                <Link href="/panel/signup?next=%2Fbuild" className="btn btn--dark">Sign up to build it <Icon name="arrow" size={16} strokeWidth={2} className="arrow" /></Link>
                <Link href="/panel/login?next=%2Fbuild" className="btn btn--light">Sign in</Link>
              </>
            )}
            <span className="muted" style={{ fontSize: 14 }}>The first build uses 1 message.</span>
          </footer>
        </article>
      )}
    </div>
  );
}
