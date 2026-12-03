'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { connectGithub, listRepos, quickDeploy, templateDeploy, uploadDeploy } from '@/lib/launchpad/actions';
import type { TemplateCard } from '@/lib/launchpad/template-deploy';
import { BrandLogo, hasBrandLogo } from './BrandLogo';
import type { Repo } from '@/lib/launchpad/github';
import p from '@/components/panel/panel.module.css';
import b from './board.module.css';

type Install = { id: number; login: string };
type View = 'menu' | 'github' | 'upload' | 'templates';
const TITLE: Record<View, string> = { menu: 'What do you want to deploy?', github: 'Deploy a GitHub repository', upload: 'Upload your files', templates: 'Start from a template' };

/**
 * "+ New" on the board. GitHub repository: connect GitHub once, pick a repository, and it deploys with the settings we
 * detect (no forms). The step-by-step setup stays available for anyone who wants to check the settings first.
 */
export function NewService({ installations, templates, demo, canManage, full, open: openAt = null, initialInstall = null, notice = null, variant = 'button' }: {
  installations: Install[];
  /** Ready-made apps and starter projects, with the reason each can’t be deployed right now (if any) */
  templates: TemplateCard[];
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
      const r = await quickDeploy(install!.id, repo.fullName).catch(() => ({ ok: false as const, error: 'We couldn’t start the deployment. Please try again in a moment.' }));
      if (!r.ok) { setDeploying(null); return setError(r.error); }
      router.push(`/panel/launchpad/apps/${r.ref}${r.missingEnv.length ? `?needs=${encodeURIComponent(r.missingEnv.slice(0, 12).join(','))}` : ''}`);
    });
  };

  const [zip, setZip] = useState<File | null>(null);
  const [zipName, setZipName] = useState('');
  const upload = () => {
    if (!zip) return setError('Choose a .zip file of your project.');
    if (zip.size > 50 * 1024 * 1024) return setError('The zip is larger than 50 MB. Leave out node_modules and build output.');
    setError(null);
    setDeploying(zip.name);
    start(async () => {
      const fd = new FormData();
      fd.set('file', zip);
      fd.set('name', zipName);
      // A dropped connection or a server refusal must come back here as a message, not crash the page
      const r = await uploadDeploy(fd).catch(() => ({ ok: false as const, error: 'The upload didn’t go through. Check your connection and try again; if it keeps failing, the zip may be too large for your connection.' }));
      if (!r.ok) { setDeploying(null); return setError(r.error); }
      const q = new URLSearchParams({ ...(r.missingEnv.length ? { needs: r.missingEnv.slice(0, 12).join(',') } : {}), ...(r.secrets.length ? { left: r.secrets.slice(0, 5).join(',') } : {}), ...(r.builtAs ? { as: r.builtAs.slice(0, 30) } : {}) });
      router.push(`/panel/launchpad/apps/${r.ref}${q.size ? `?${q}` : ''}`);
    });
  };

  // One click: no name to choose, no settings to confirm. The app page takes over as soon as the deployment has started.
  const fromTemplate = (t: TemplateCard) => {
    setError(null);
    setDeploying(`Setting up ${t.name}`);
    start(async () => {
      const r = await templateDeploy(t.slug).catch(() => ({ ok: false as const, error: 'That didn’t go through. Check your connection and try again.' }));
      if (!r.ok) { setDeploying(null); return setError(r.error); }
      router.push(`/panel/launchpad/apps/${r.ref}`);
    });
  };

  if (!canManage) return null;
  const trigger = variant === 'hero'
    ? (
      <span style={{ display: 'inline-flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        <button type="button" className="btn btn--dark" onClick={() => setView('github')}><Icon name="branch" size={16} /> Deploy from GitHub</button>
        <button type="button" className="btn btn--light" onClick={() => setView('upload')}><Icon name="file" size={16} /> Upload files</button>
        <button type="button" className="btn btn--light" onClick={() => setView('templates')}><Icon name="layout" size={16} /> Start from a template</button>
      </span>
    )
    : <button type="button" className="btn btn--dark btn--sm" onClick={() => setView('menu')}><Icon name="plus" size={15} /> New</button>;

  return (
    <>
      {trigger}
      {/* On <body>: an animated or transformed parent (the empty-board card) would otherwise trap the overlay inside it */}
      {view && mounted && createPortal(
        <div className={b.backdrop} onClick={(e) => { if (e.target === e.currentTarget && !deploying) setView(null); }}>
          <div className={b.dialog} role="dialog" aria-modal="true" aria-label={TITLE[view]}>
            <div className={b.dialogHead}>
              {view !== 'menu' && !deploying && <button type="button" className={b.iconBtn} onClick={() => setView('menu')} aria-label="Back"><Icon name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} /></button>}
              <h2>{deploying && view !== 'menu' ? 'Deploying' : TITLE[view]}</h2>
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
                  <button type="button" className={b.option} onClick={() => setView('templates')}>
                    <span className={b.optionIcon}><Icon name="layout" size={17} /></span>
                    <span><strong>Start from a template</strong><small>WordPress or a starter project, online with one click.</small></span>
                    <Icon name="chevron" size={15} />
                  </button>
                  <button type="button" className={b.option} onClick={() => setView('upload')}>
                    <span className={b.optionIcon}><Icon name="file" size={17} /></span>
                    <span><strong>Upload files</strong><small>No GitHub needed: upload a .zip of your site or app.</small></span>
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
                  <small>{view === 'upload' ? 'Uploading, reading the files, choosing the build settings and starting the first deployment…' : view === 'templates' ? 'Creating the app and everything it needs, then starting the first deployment…' : 'Reading the code, choosing the build settings and starting the first deployment…'}</small>
                </div>
              ) : view === 'templates' ? (
                <>
                  {(['app', 'starter'] as const).map((kind) => {
                    const list = templates.filter((t) => t.kind === kind);
                    if (!list.length) return null;
                    return (
                      <div key={kind} className={b.tplGroup}>
                        <h3>{kind === 'app' ? 'Ready-made apps' : 'Starter projects'}</h3>
                        <div className={b.repos}>
                          {list.map((t) => (
                            <button key={t.slug} type="button" className={`${b.repo} ${t.blocked ? b.tplBlocked : ''}`} onClick={() => fromTemplate(t)} disabled={pending || !!t.blocked}>
                              <span className={b.tplLogo} aria-hidden="true">{hasBrandLogo(t.logo) ? <BrandLogo name={t.logo} size={18} /> : <Icon name="box" size={17} />}</span>
                              <span className={b.tplText}><strong>{t.name}</strong><small>{t.blocked ?? t.tagline}</small></span>
                              {!t.blocked && <span className={b.repoGo}>Deploy</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <p className={b.foot}>One click and it’s live on its own address. Starter projects can be downloaded, changed and uploaded again from the app’s page.</p>
                </>
              ) : view === 'upload' ? (
                <>
                  <p style={{ fontSize: 14, lineHeight: 1.55 }}>Zip your project folder and upload it. Works for static sites (an index.html), Node apps (package.json) and Python apps (requirements.txt).</p>
                  <label className={b.drop}>
                    <input type="file" accept=".zip,application/zip,application/x-zip-compressed" onChange={(e) => { const f = e.target.files?.[0] ?? null; setZip(f); setError(null); if (f && !zipName) setZipName(f.name.replace(/\.zip$/i, '').slice(0, 60)); }} />
                    <Icon name="file" size={20} />
                    <span>{zip ? <><strong>{zip.name}</strong> · {zip.size < 1048576 ? `${Math.max(1, Math.round(zip.size / 1024))} KB` : `${(zip.size / 1048576).toFixed(1)} MB`}</> : <><strong>Choose a .zip file</strong> · up to 50 MB</>}</span>
                  </label>
                  <label className="field">App name<input className="input" value={zipName} onChange={(e) => setZipName(e.target.value)} placeholder="my-site" maxLength={60} /></label>
                  <div><button type="button" className="btn btn--dark" onClick={upload} disabled={pending || !zip}><Icon name="rocket" size={16} /> Upload and deploy</button></div>
                  <p className={b.foot}>Leave out node_modules and build output; we install and build for you. Files named .env are not uploaded: add those values under Variables. To update the app later, upload a new zip from its page.</p>
                </>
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
