'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { connectGithub, createAndDeploy, detectRepo, listBranches, listRepos, type NewAppForm } from '@/lib/launchpad/actions';
import type { Detection } from '@/lib/launchpad/detect';
import type { Repo, Commit } from '@/lib/launchpad/github';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

type Install = { id: number; login: string; mock: boolean };
type Env = { key: string; value: string; required?: boolean };

const STEPS = ['Connect GitHub', 'Choose repository', 'Review settings', 'Deploy'];

function Origin({ o }: { o?: string }) {
  if (!o) return null;
  return <span className={`${s.origin} ${s[`o_${o}`]}`} title={o === 'detected' ? 'Read from your repository' : 'A sensible default: please check it'}>{o}</span>;
}

export function GithubWizard({ installations, projects, demo, appDomain, initialInstall, notice }: { installations: Install[]; projects: { id: number; name: string }[]; demo: boolean; appDomain: string; initialInstall?: number | null; notice?: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [install, setInstall] = useState<Install | null>(installations.find((i) => i.id === initialInstall) ?? installations[0] ?? null);
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [query, setQuery] = useState('');
  const [repo, setRepo] = useState<Repo | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [branch, setBranch] = useState('');
  const [root, setRoot] = useState('/');
  const [det, setDet] = useState<Detection | null>(null);
  const [commit, setCommit] = useState<Commit | null>(null);
  const [form, setForm] = useState({ name: '', project: 'new', projectName: '', installCommand: '', buildCommand: '', startCommand: '', port: '3000', healthCheckPath: '/', publishDirectory: '' });
  const [env, setEnv] = useState<Env[]>([]);
  const [showValues, setShowValues] = useState(false);

  const step = !install ? 0 : !repo || !det ? 1 : 2;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Load repositories once connected
  useEffect(() => {
    if (!install || repos) return;
    start(async () => {
      const r = await listRepos(install.id);
      if (r.ok) setRepos(r.repos); else setError(r.error);
    });
  }, [install, repos]);

  const filtered = useMemo(() => (repos ?? []).filter((r) => r.fullName.toLowerCase().includes(query.toLowerCase().trim())), [repos, query]);

  const connect = (intent: 'connect' | 'add' = 'connect') => start(async () => {
    setError(null);
    const r = await connectGithub(intent);
    if (!r.ok) return setError(r.error);
    // Real GitHub: sign in / install on GitHub, then GitHub sends the customer back here
    if (r.redirect) { window.location.href = r.redirect; return; }
    if (r.installationId) setInstall({ id: r.installationId, login: 'kitefield', mock: true });
    router.refresh();
  });

  const runDetect = (rp: Repo, br: string, rt: string) => start(async () => {
    setError(null);
    const r = await detectRepo(install!.id, rp.fullName, br, rt);
    if (!r.ok) return setError(r.error);
    const d = r.detection;
    setDet(d);
    setCommit(r.commit);
    const short = rp.fullName.split('/')[1] ?? rp.fullName;
    setForm((f) => ({
      ...f,
      name: f.name || short,
      projectName: f.projectName || short,
      installCommand: d.installCommand ?? '',
      buildCommand: d.buildCommand ?? '',
      startCommand: d.startCommand ?? '',
      port: String(d.port),
      publishDirectory: d.publishDirectory ?? '',
    }));
    setEnv(d.env.map((e) => ({ key: e.key, value: e.required ? '' : e.example, required: e.required })));
  });

  const pickRepo = (r: Repo) => start(async () => {
    setError(null);
    setRepo(r);
    setDet(null);
    const b = await listBranches(install!.id, r.fullName);
    if (!b.ok) return setError(b.error);
    setBranches(b.branches);
    const br = b.branches.includes(r.defaultBranch) ? r.defaultBranch : b.branches[0] ?? '';
    setBranch(br);
    if (br) runDetect(r, br, root);
  });

  const deploy = () => start(async () => {
    setError(null);
    if (!det || !repo || !install) return;
    const missing = env.filter((e) => e.required && !e.value.trim()).map((e) => e.key);
    if (missing.length && !confirm(`${missing.join(', ')} ${missing.length === 1 ? 'has' : 'have'} no value. Your app may not start without ${missing.length === 1 ? 'it' : 'them'}. Deploy anyway?`)) return;
    const payload: NewAppForm = {
      installationId: install.id,
      repo: repo.fullName,
      branch,
      name: form.name,
      projectId: form.project === 'new' ? null : Number(form.project),
      projectName: form.project === 'new' ? form.projectName : undefined,
      framework: det.frameworkLabel,
      buildPack: det.buildPack,
      packageManager: det.packageManager,
      runtimeVersion: det.runtimeVersion,
      installCommand: form.installCommand,
      buildCommand: form.buildCommand,
      startCommand: form.startCommand,
      rootDirectory: root,
      dockerfilePath: det.dockerfilePath,
      publishDirectory: form.publishDirectory || null,
      port: Number(form.port),
      healthCheckPath: form.healthCheckPath,
      env: env.filter((e) => e.key.trim()).map(({ key, value }) => ({ key: key.trim(), value })),
      detected: Object.fromEntries(Object.entries(det.origin).filter(([, v]) => v)) as Record<string, string>,
    };
    const r = await createAndDeploy(payload);
    if (!r.ok) return setError(r.error);
    router.push(`/panel/launchpad/apps/${r.ref}`);
  });

  const preview = form.name ? `${form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-xxx.${appDomain}` : '';

  return (
    <div className={`enter ${s.wizard}`}>
      <ol className={s.steps} aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} className={i === step ? s.stepOn : i < step ? s.stepDone : undefined} aria-current={i === step ? 'step' : undefined}>
            <b>{i < step ? '✓' : i + 1}</b><span>{label}</span>
          </li>
        ))}
      </ol>

      <section className={`card ${p.panelCard}`}>
        <div className={s.panelBody}>
          {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
          {notice && !error && <div className={`${p.notice} ${p.noticeInfo}`} role="status"><Icon name="branch" size={16} />{notice}</div>}

          {step === 0 && (
            <>
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>Connect your GitHub account</h2>
              <p className="muted" style={{ fontSize: 14, lineHeight: 1.6 }}>
                {demo
                  ? 'Launchpad is in preview, so this connects a set of demo repositories (Next.js, Express, Flask, Laravel, a static site and a Dockerfile app). Real GitHub sign-in opens with the GitHub App setup.'
                  : 'You’ll choose which repositories Launchpad can read. We only ask for read access to code and the ability to receive push notifications.'}
              </p>
              <div><button type="button" className="btn btn--dark" onClick={() => connect()} disabled={pending}>{pending ? <span className={p.spinner} /> : <Icon name="branch" size={16} />} {demo ? 'Connect demo repositories' : 'Connect GitHub'}</button></div>
            </>
          )}

          {step >= 1 && install && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: 18, fontWeight: 600 }}>{repo ? repo.fullName : 'Choose a repository'}</h2>
                <span className="muted" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Icon name="check" size={13} stroke="var(--green)" /> Connected as
                  {installations.length > 1 && !repo ? (
                    <select className="input" style={{ height: 30, width: 'auto', fontSize: 13 }} value={install.id} aria-label="GitHub account" onChange={(e) => { const next = installations.find((i) => i.id === Number(e.target.value)); if (next) { setInstall(next); setRepos(null); } }}>
                      {installations.map((i) => <option key={i.id} value={i.id}>{i.login}</option>)}
                    </select>
                  ) : <strong>{install.login}</strong>}
                  {install.mock ? ' (demo)' : ''}
                  {!demo && !repo && <button type="button" className="link-inline" onClick={() => connect('add')} disabled={pending}>Add account or repositories</button>}
                </span>
              </div>
              {!repo ? (
                <>
                  <input className="input" placeholder="Search repositories" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search repositories" autoFocus />
                  <div className={s.repoList} role="list">
                    {repos === null && <div className={s.repo}><span className={p.spinner} /> Loading repositories…</div>}
                    {repos && filtered.length === 0 && <div className={s.repo}>No repositories match “{query}”.</div>}
                    {filtered.map((r) => (
                      <button key={r.fullName} type="button" className={s.repo} onClick={() => pickRepo(r)} disabled={pending} role="listitem">
                        <Icon name="branch" size={16} stroke="var(--muted)" />
                        <span><strong>{r.fullName}</strong><small>{r.description}</small></span>
                        <span className={s.tag}>{r.private ? 'Private' : 'Public'}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className={s.grid2}>
                  <label className="field">Branch
                    <select className="input" value={branch} onChange={(e) => { setBranch(e.target.value); runDetect(repo, e.target.value, root); }} disabled={pending}>
                      {branches.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="field">Root directory
                    <input className="input" value={root} onChange={(e) => setRoot(e.target.value)} onBlur={() => runDetect(repo, branch, root)} placeholder="/" />
                  </label>
                  <div className={s.fieldFull}><button type="button" className={p.linkBtn} onClick={() => { setRepo(null); setDet(null); }}>← Choose a different repository</button></div>
                </div>
              )}
              {repo && !det && pending && <p className="muted" style={{ fontSize: 14 }}><span className={p.spinner} style={{ display: 'inline-block', verticalAlign: -3, marginRight: 8 }} />Reading your repository…</p>}
            </>
          )}

          {step === 2 && det && repo && (
            <>
              <div className={s.detectHead}>
                <span className="icon-tile icon-tile--accent"><Icon name="search" stroke="var(--accent)" /></span>
                <span>
                  <strong>{det.frameworkLabel}</strong><Origin o={det.origin.framework} />
                  <span className="muted" style={{ display: 'block', fontSize: 13 }}>{[det.packageManager, det.runtimeVersion, commit && `latest commit ${commit.sha} “${commit.message}”`].filter(Boolean).join(' · ')}</span>
                </span>
              </div>
              {det.notes.length > 0 && <ul className={s.notes}>{det.notes.map((n) => <li key={n}>{n}</li>)}</ul>}

              <div className={s.grid2}>
                <label className="field">App name
                  <input className="input" value={form.name} onChange={set('name')} maxLength={60} required />
                  {preview && <span className={p.fieldHint}>Address: https://{preview}</span>}
                </label>
                <label className="field">Project
                  <select className="input" value={form.project} onChange={set('project')}>
                    {projects.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                    <option value="new">+ New project</option>
                  </select>
                </label>
                {form.project === 'new' && <label className={`field ${s.fieldFull}`}>New project name<input className="input" value={form.projectName} onChange={set('projectName')} maxLength={60} /></label>}
                {det.buildPack !== 'dockerfile' && <label className="field"><span>Install command<Origin o={det.origin.installCommand} /></span><input className="input" value={form.installCommand} onChange={set('installCommand')} placeholder="Automatic" /></label>}
                {det.buildPack !== 'dockerfile' && <label className="field"><span>Build command<Origin o={det.origin.buildCommand} /></span><input className="input" value={form.buildCommand} onChange={set('buildCommand')} placeholder="None" /></label>}
                {det.buildPack === 'static' ? (
                  <label className="field"><span>Publish directory<Origin o={det.origin.publishDirectory} /></span><input className="input" value={form.publishDirectory} onChange={set('publishDirectory')} /></label>
                ) : det.buildPack !== 'dockerfile' ? (
                  <label className="field"><span>Start command<Origin o={det.origin.startCommand} /></span><input className="input" value={form.startCommand} onChange={set('startCommand')} placeholder="Automatic" /></label>
                ) : (
                  <label className="field">Dockerfile<input className="input" value={det.dockerfilePath ?? '/Dockerfile'} readOnly /></label>
                )}
                <label className="field"><span>Port<Origin o={det.origin.port} /></span><input className="input" type="number" min={1} max={65535} value={form.port} onChange={set('port')} /></label>
                <label className="field">Health check path<input className="input" value={form.healthCheckPath} onChange={set('healthCheckPath')} /></label>
              </div>

              <div className={s.envRows}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <strong style={{ fontSize: 15 }}>Environment variables</strong>
                  <button type="button" className={p.linkBtn} onClick={() => setShowValues((v) => !v)}>{showValues ? 'Hide values' : 'Show values'}</button>
                </div>
                {env.length === 0 && <p className="muted" style={{ fontSize: 13 }}>None detected. Add any your app needs (API keys, database URLs). Values are encrypted.</p>}
                {env.map((e, i) => (
                  <div key={i} className={s.envRow}>
                    <input className="input" value={e.key} placeholder="NAME" aria-label="Variable name" onChange={(ev) => setEnv((l) => l.map((x, j) => (j === i ? { ...x, key: ev.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') } : x)))} />
                    <input className="input" type={showValues ? 'text' : 'password'} value={e.value} placeholder={e.required ? 'Required' : 'Value'} aria-label={`Value for ${e.key || 'variable'}`} autoComplete="off" onChange={(ev) => setEnv((l) => l.map((x, j) => (j === i ? { ...x, value: ev.target.value } : x)))} />
                    <button type="button" className={s.iconBtn} aria-label={`Remove ${e.key || 'variable'}`} onClick={() => setEnv((l) => l.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
                  </div>
                ))}
                <div><button type="button" className="btn btn--light btn--sm" onClick={() => setEnv((l) => [...l, { key: '', value: '' }])}><Icon name="plus" size={14} /> Add variable</button></div>
                {env.some((e) => e.required && !e.value.trim()) && <p className={p.fieldHint}><span className={s.req}>Required</span> values came from your .env example with no default.</p>}
              </div>

              <div className={s.actionsRow}>
                <button type="button" className="btn btn--dark" onClick={deploy} disabled={pending || !form.name.trim()}>
                  {pending ? <span className={p.spinner} /> : <Icon name="rocket" size={16} />} Deploy {form.name || 'app'}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
