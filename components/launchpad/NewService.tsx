'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { connectGithub, listRepos, quickDeploy } from '@/lib/launchpad/actions';
import type { Repo } from '@/lib/launchpad/github';
import p from '@/components/panel/panel.module.css';
import b from './board.module.css';

type Install = { id: number; login: string };
type View = 'menu' | 'github';

/**
 * "+ New" on the board. GitHub repository: connect GitHub once, pick a repository, and it deploys with the settings we
 * detect (no forms). The step-by-step setup stays available for anyone who wants to check the settings first.
 */
export function NewService({ installations, demo, canManage, full, open: openAt = null, initialInstall = null, notice = null, variant = 'button' }: {
  installations: Install[];
  /** Preview mode: demo repositories instead of real GitHub */
  demo: boolean;
  canManage: boolean;
  /** Set when the plan's apps are all used: what to tell the customer instead of deploying */
  full: string | null;
  open?: View | null;
  initialInstall?: number | null;
  notice?: string | null;
  variant?: 'button' | 'hero';
}) {
  const router = useRouter();
  const [view, setView] = useState<View | null>(openAt);
  const [install, setInstall] = useState<Install | null>(installations.find((i) => i.id === initialInstall) ?? installations[0] ?? null);
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [query, setQuery] = useState('');
  const [deploying, setDeploying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Repositories load when the GitHub list is first shown (and again when the account changes)
  useEffect(() => {
    if (view !== 'github' || !install || repos || full) return;
    let stale = false;
    listRepos(install.id).then((r) => { if (stale) return; if (r.ok) setRepos(r.repos); else setError(r.error); });
    return () => { stale = true; };
  }, [view, install, repos, full]);

  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !deploying) setView(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, deploying]);

  const filtered = useMemo(() => (repos ?? []).filter((r) => r.fullName.toLowerCase().includes(query.toLowerCase().trim())), [repos, query]);

  const connect = (intent: 'connect' | 'add') => start(async () => {
    setError(null);
    const r = await connectGithub(intent);
    if (!r.ok) return setError(r.error);
    if (r.redirect) { window.location.href = r.redirect; return; }
    if (r.installationId) { setInstall({ id: r.installationId, login: 'demo' }); setRepos(null); router.refresh(); }
  });

  const deploy = (repo: Repo) => {
    setError(null);
    setDeploying(repo.fullName);
    start(async () => {
      const r = await quickDeploy(install!.id, repo.fullName);
      if (!r.ok) { setDeploying(null); return setError(r.error); }
      router.push(`/panel/launchpad/apps/${r.ref}${r.missingEnv.length ? `?needs=${encodeURIComponent(r.missingEnv.slice(0, 12).join(','))}` : ''}`);
    });
  };

  if (!canManage) return null;
  const trigger = variant === 'hero'
    ? <button type="button" className="btn btn--dark" onClick={() => setView('github')}><Icon name="branch" size={16} /> Deploy from GitHub</button>
    : <button type="button" className="btn btn--dark btn--sm" onClick={() => setView('menu')}><Icon name="plus" size={15} /> New</button>;

  return (
    <>
      {trigger}
      {/* On <body>: an animated or transformed parent (the empty-board card) would otherwise trap the overlay inside it */}
      {view && mounted && createPortal(
        <div className={b.backdrop} onClick={(e) => { if (e.target === e.currentTarget && !deploying) setView(null); }}>
          <div className={b.dialog} role="dialog" aria-modal="true" aria-label={view === 'menu' ? 'What do you want to deploy?' : 'Deploy a GitHub repository'}>
            <div className={b.dialogHead}>
              {view === 'github' && !deploying && <button type="button" className={b.iconBtn} onClick={() => setView('menu')} aria-label="Back"><Icon name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} /></button>}
              <h2>{view === 'menu' ? 'What do you want to deploy?' : deploying ? 'Deploying' : 'Deploy a GitHub repository'}</h2>
              {!deploying && <button type="button" className={b.iconBtn} onClick={() => setView(null)} aria-label="Close"><Icon name="close" size={16} /></button>}
            </div>
            <div className={b.dialogBody}>
              {notice && !error && !deploying && <div className={`${p.notice} ${p.noticeInfo}`} role="status">{notice}</div>}
              {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}

              {full ? (
                <>
                  <p style={{ fontSize: 14, lineHeight: 1.55 }}>{full}</p>
                  <div><Link href="/panel/launchpad/plans" className="btn btn--dark btn--sm">See plans</Link></div>
                </>
              ) : view === 'menu' ? (
                <div className={b.options}>
                  <button type="button" className={`${b.option} ${b.optionMain}`} onClick={() => setView('github')}>
                    <span className={b.optionIcon}><Icon name="branch" size={17} /></span>
                    <span><strong>GitHub repository</strong><small>Pick a repository and it’s live in about a minute. Redeploys on every push.</small></span>
                    <Icon name="chevron" size={15} />
                  </button>
                  <Link href="/panel/launchpad/new/prompt" className={b.option}>
                    <span className={b.optionIcon}><Icon name="sparkle" size={17} /></span>
                    <span><strong>Describe it</strong><small>Tell the assistant what to deploy and review its plan.</small></span>
                    <Icon name="chevron" size={15} />
                  </Link>
                  <Link href="/panel/launchpad/ai-tools" className={b.option}>
                    <span className={b.optionIcon}><Icon name="code" size={17} /></span>
                    <span><strong>From your AI tool</strong><small>Connect Claude, Cursor or ChatGPT and deploy from there.</small></span>
                    <Icon name="chevron" size={15} />
                  </Link>
                </div>
              ) : deploying ? (
                <div className={b.deploying} role="status">
                  <span className={p.spinner} />
                  <strong>{deploying}</strong>
                  <small>Reading the code, choosing the build settings and starting the first deployment…</small>
                </div>
              ) : !install ? (
                <>
                  <p style={{ fontSize: 14, lineHeight: 1.55 }}>{demo ? 'Launchpad is in preview mode: connect the demo repositories to try a deployment.' : 'Connect your GitHub account and choose which repositories Launchpad may deploy. You can change that on GitHub at any time; we only read the code.'}</p>
                  <div><button type="button" className="btn btn--dark" onClick={() => connect('connect')} disabled={pending}>{pending ? <span className={p.spinner} /> : <Icon name="branch" size={16} />} {demo ? 'Connect demo repositories' : 'Connect GitHub'}</button></div>
                </>
              ) : (
                <>
                  <div className={b.repoTools}>
                    {installations.length > 1 && (
                      <select className="input" value={install.id} aria-label="GitHub account" onChange={(e) => { const next = installations.find((i) => i.id === Number(e.target.value)); if (next) { setInstall(next); setRepos(null); } }}>
                        {installations.map((i) => <option key={i.id} value={i.id}>{i.login}</option>)}
                      </select>
                    )}
                    <input className="input" type="search" placeholder={`Search ${install.login}’s repositories`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search repositories" autoFocus />
                  </div>
                  {!repos ? (
                    <div className={b.deploying} role="status"><span className={p.spinner} /><small>Loading repositories…</small></div>
                  ) : filtered.length === 0 ? (
                    <p className="muted" style={{ fontSize: 14, padding: '8px 2px' }}>{repos.length === 0 ? 'Launchpad can’t see any repositories on this account yet.' : 'No repository matches that search.'}</p>
                  ) : (
                    <div className={b.repos}>
                      {filtered.map((r) => (
                        <button key={r.fullName} type="button" className={b.repo} onClick={() => deploy(r)} disabled={pending}>
                          <span><strong>{r.fullName}</strong><small>{r.description || `Branch ${r.defaultBranch}`}</small></span>
                          {r.private && <span className={b.tag}>Private</span>}
                          <span className={b.repoGo}>Deploy</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <p className={b.foot}>
                    {!demo && <><button type="button" className={p.linkBtn} onClick={() => connect('add')} disabled={pending}>Add an account or more repositories</button> · </>}
                    Want to check the build settings and variables first? <Link href="/panel/launchpad/new/github" className="link-inline">Step-by-step setup</Link>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
