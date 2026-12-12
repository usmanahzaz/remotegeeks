'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { createProject, planIdea, uploadFiles } from '@/lib/build/actions';
import { clearIdeaFiles, loadIdeaFiles } from '@/lib/build/idea-files';
import type { Plan } from '@/lib/build/plan';
import { IDEA_KEY, PromptBox } from './PromptBox';
import { build } from '@/content/build';
import s from './start.module.css';

const PLAN_KEY = 'rg-build-plan';

/**
 * /build: the idea from the home page → an outline of the plan → "Build it". Until the account has a Geekie plan the
 * outline is made without AI (free), and the button sends them to sign up, then to choose a plan; the idea and its
 * outline are kept in this browser the whole way, so they come back to the same thing after paying.
 */
export function BuildStart({ signedIn, ready = false, database = false }: {
  signedIn: boolean;
  /** Signed in with a Geekie plan (or messages left): the plan comes from the AI and "Build it" starts */
  ready?: boolean;
  /** the account's plan includes a database */
  database?: boolean;
}) {
  const router = useRouter();
  const [idea, setIdea] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Photos and videos added with the idea (+ in the prompt box), kept in this browser until the project exists */
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const showFiles = () => loadIdeaFiles().then((list) => setFiles((cur) => {
    cur.forEach((f) => URL.revokeObjectURL(f.url));
    return list.map((file) => ({ file, url: URL.createObjectURL(file) }));
  }));

  const load = (text: string) => {
    setIdea(text);
    setPlan(null);
    setError('');
    if (!text) return;
    try {
      // Kept from before: reused, except the free outline once the account can have the AI plan it properly
      const cached = JSON.parse(localStorage.getItem(PLAN_KEY) ?? 'null') as { idea: string; plan: Plan; auto?: boolean } | null;
      if (cached?.idea === text && !(ready && cached.auto)) { setPlan(cached.plan); setAuto(!!cached.auto); return; }
    } catch { /* ignore */ }
    planIdea(text).then((r) => {
      if (!r.ok) { setError(r.error); return; }
      setPlan(r.plan);
      setAuto(r.auto);
      try { localStorage.setItem(PLAN_KEY, JSON.stringify({ idea: text, plan: r.plan, auto: r.auto })); } catch { /* ignore */ }
    }).catch(() => setError('We couldn’t reach the server. Check your connection and try again.'));
  };

  useEffect(() => {
    let text = '';
    try { text = localStorage.getItem(IDEA_KEY) ?? ''; } catch { /* storage blocked */ }
    load(text);
    if (text) void showFiles();
  }, []);

  const changeIdea = () => {
    try { localStorage.removeItem(IDEA_KEY); } catch { /* ignore */ }
    void clearIdeaFiles();
    setFiles([]);
    setIdea('');
    setPlan(null);
    setError('');
  };

  const start = async () => {
    if (!idea || !plan) return;
    setBusy(true);
    setError('');
    const r = await createProject(idea, plan).catch(() => null);
    if (r && !r.ok && r.needCredits) { router.push('/panel/build/plans?next=build'); return; }
    if (!r?.ok) { setBusy(false); setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    // The added photos and videos go up now, one at a time, and the first build is told to use them
    const names: string[] = [];
    for (const f of files) {
      const fd = new FormData();
      fd.append('file', f.file);
      const up = await uploadFiles(r.id, fd).catch(() => null);
      if (up?.ok) names.push(...up.files.map((x) => x.name));
    }
    try { localStorage.removeItem(IDEA_KEY); localStorage.removeItem(PLAN_KEY); } catch { /* ignore */ }
    void clearIdeaFiles();
    router.push(`/panel/build/${r.id}${names.length ? `?files=${names.join(',')}` : ''}`);
  };

  if (idea === null) return null;

  if (!idea) {
    return (
      <div className={s.empty}>
        <h1 className="h2">What do you want to build?</h1>
        <PromptBox placeholders={build.hero.placeholders} button={build.hero.button} onIdea={(text) => { load(text); void showFiles(); }} />
      </div>
    );
  }

  return (
    <div className={s.wrap}>
      <div className={s.idea}>
        <span className="eyebrow">Your idea</span>
        <p>{idea}</p>
        {files.length > 0 && (
          <ul className={s.files} aria-label="Photos and videos you added">
            {files.map((f) => (
              <li key={f.url}>{f.file.type.startsWith('video/') ? <video src={f.url} muted playsInline preload="metadata" /> : <img src={f.url} alt={f.file.name} />}</li>
            ))}
          </ul>
        )}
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

          {auto && (
            <p className={s.note}>
              <Icon name="sparkle" size={16} />
              <span>A quick outline from your words. Once you start, Geekie plans every page and feature in detail.</span>
            </p>
          )}

          {plan.needsStarterReason && (
            <p className={s.note}>
              <Icon name="database" size={16} />
              {database
                ? <span><b>{plan.needsStarterReason}.</b> Your plan includes them, so we’ll build them in.</span>
                : <span><b>{plan.needsStarterReason}.</b> We’ll build the pages now; sign-in and saved data arrive with the Starter plan.</span>}
            </p>
          )}

          <footer className={s.actions}>
            {ready ? (
              <button type="button" className="btn btn--dark" onClick={start} disabled={busy}>
                {busy ? 'Starting…' : 'Build it'}
                {!busy && <Icon name="arrow" size={16} strokeWidth={2} className="arrow" />}
              </button>
            ) : signedIn ? (
              <Link href="/panel/build/plans?next=build" className="btn btn--dark">Choose a plan to build it <Icon name="arrow" size={16} strokeWidth={2} className="arrow" /></Link>
            ) : (
              <>
                <Link href="/panel/signup?next=%2Fbuild" className="btn btn--dark">Sign up to build it <Icon name="arrow" size={16} strokeWidth={2} className="arrow" /></Link>
                <Link href="/panel/login?next=%2Fbuild" className="btn btn--light">Sign in</Link>
              </>
            )}
            <span className="muted" style={{ fontSize: 14 }}>{ready ? `The first build uses 1 message.${files.length ? ` Your ${files.length === 1 ? 'file goes' : `${files.length} files go`} in too.` : ''}` : `Your idea${files.length ? ' and files are' : ' is'} saved while you sign up and choose a plan.`}</span>
          </footer>
        </article>
      )}
    </div>
  );
}
