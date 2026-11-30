'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { confirmPlan, planFromPrompt, type PromptPlan } from '@/lib/launchpad/actions';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

const EXAMPLES = [
  'Deploy my Next.js store from GitHub, connect a Postgres database, and give me a live URL.',
  'Put the Flask dashboard online from the staging branch.',
  'Deploy the Express API with a database.',
];
const ENGINE: Record<string, string> = { postgresql: 'PostgreSQL', mysql: 'MySQL', redis: 'Redis' };

/** Option C: describe it → review the plan → Confirm. Nothing is created before Confirm. */
export function PromptDeploy({ connected }: { connected: boolean }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [plan, setPlan] = useState<PromptPlan | null>(null);
  const [name, setName] = useState('');
  const [env, setEnv] = useState<{ key: string; value: string; required: boolean }[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const makePlan = (text: string) => start(async () => {
    setError(null); setPlan(null);
    const r = await planFromPrompt(text);
    if (!r.ok) return setError(r.error);
    setPlan(r.plan);
    setName(r.plan.appName);
    setEnv((r.plan.detection?.env ?? []).filter((e) => !(r.plan.database && ['DATABASE_URL', 'REDIS_URL'].includes(e.key))).map((e) => ({ key: e.key, value: e.required ? '' : e.example, required: e.required })));
  });

  const confirm = () => start(async () => {
    if (!plan) return;
    setError(null);
    const r = await confirmPlan(plan, { appName: name, env: env.filter((e) => e.key).map(({ key, value }) => ({ key, value })) });
    if (!r.ok) return setError(r.error);
    router.push(`/panel/launchpad/apps/${r.ref}`);
  });

  const d = plan?.detection;
  return (
    <section className={`card enter ${p.panelCard}`}>
      <div className={s.panelBody}>
        {!connected && <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="branch" size={16} /><span>Connect GitHub first: the assistant picks from your repositories. <a className="link-inline" href="/panel/launchpad/new/github">Connect GitHub</a></span></div>}
        <form onSubmit={(e) => { e.preventDefault(); makePlan(prompt); }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="field">What do you want to deploy?
            <textarea className={`input ${s.bulk}`} style={{ minHeight: 96, fontFamily: 'var(--font-sans)', fontSize: 15 }} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1000} placeholder={EXAMPLES[0]} />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {EXAMPLES.map((ex) => <button key={ex} type="button" className={s.tagSoft} style={{ border: 0, cursor: 'pointer', padding: '5px 10px', fontSize: 12.5 }} onClick={() => setPrompt(ex)}>{ex.length > 48 ? `${ex.slice(0, 46)}…` : ex}</button>)}
          </div>
          <div className={s.actionsRow}>
            <button type="submit" className="btn btn--dark btn--sm" disabled={pending || !connected || prompt.trim().length < 5}>{pending && !plan ? <><span className={p.spinner} /> Planning…</> : <><Icon name="sparkle" size={14} /> Make a plan</>}</button>
          </div>
        </form>

        {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}

        {plan && (
          <div className={s.domainBox}>
            <div className={s.domainRow} style={{ borderBottom: '1px solid var(--line)' }}>
              <span className="icon-tile icon-tile--accent"><Icon name="sparkle" stroke="var(--accent)" /></span>
              <span className={s.domainMain}><strong>Deployment plan</strong><small>{plan.note}</small></span>
            </div>
            {plan.repo && d ? (
              <div className={s.dnsSteps} style={{ borderTop: 0 }}>
                <p style={{ fontSize: 14 }}>This is what will be created. Nothing happens until you click Confirm.</p>
                <ul className={s.planList}>
                  <li><Icon name="rocket" size={15} /> <span>App <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="App name" maxLength={60} style={{ display: 'inline-block', width: 200, height: 32, marginLeft: 6 }} /> from <code>{plan.repo}</code> on branch <code>{plan.branch}</code>{plan.commit && <> (latest commit <code>{plan.commit.sha}</code>)</>}</span></li>
                  <li><Icon name="code" size={15} /> <span>{d.frameworkLabel}{d.packageManager ? ` · ${d.packageManager}` : ''}{d.runtimeVersion ? ` · ${d.runtimeVersion}` : ''}; build <code>{d.buildCommand || 'none'}</code>, start <code>{d.startCommand || (d.buildPack === 'static' ? 'static files' : 'automatic')}</code>, port <code>{d.port}</code>{d.origin.port === 'assumed' && <span className={`${s.origin} ${s.o_assumed}`}>assumed</span>}</span></li>
                  {plan.database && <li><Icon name="database" size={15} /> <span>A new {ENGINE[plan.database]} database, connected as <code>{plan.database === 'redis' ? 'REDIS_URL' : 'DATABASE_URL'}</code></span></li>}
                  <li><Icon name="globe" size={15} /> <span>A live HTTPS address</span></li>
                  <li><Icon name="trend" size={15} /> <span>Uses {plan.limits.apps}{plan.database ? `, ${plan.limits.databases}` : ''} · {plan.limits.resources}</span></li>
                </ul>
                {d.notes.length > 0 && <ul className={s.notes}>{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
                {env.length > 0 && (
                  <div className={s.envRows}>
                    <strong style={{ fontSize: 14 }}>Variables from your .env example</strong>
                    {env.map((e, i) => (
                      <div key={e.key} className={s.envRow}>
                        <input className="input" value={e.key} readOnly aria-label="Variable name" />
                        <input className="input" type="password" autoComplete="off" value={e.value} placeholder={e.required ? 'Required' : 'Value'} aria-label={`Value for ${e.key}`} onChange={(ev) => setEnv((l) => l.map((x, j) => (j === i ? { ...x, value: ev.target.value } : x)))} />
                        <span />
                      </div>
                    ))}
                  </div>
                )}
                {plan.limits.problem && <div className={`${p.notice} ${p.noticeError}`}><Icon name="close" size={16} />{plan.limits.problem}</div>}
                <div className={s.actionsRow}>
                  <button type="button" className="btn btn--light btn--sm" onClick={() => setPlan(null)} disabled={pending}>Change request</button>
                  <button type="button" className="btn btn--dark btn--sm" onClick={confirm} disabled={pending || !plan.limits.ok || !name.trim()}>{pending ? <><span className={p.spinner} /> Creating…</> : <><Icon name="check" size={14} /> Confirm and deploy</>}</button>
                </div>
              </div>
            ) : <div className={s.dnsSteps} style={{ borderTop: 0 }}><p style={{ fontSize: 14 }}>Try naming the repository, for example “Deploy kitefield/store”.</p></div>}
          </div>
        )}
      </div>
    </section>
  );
}
