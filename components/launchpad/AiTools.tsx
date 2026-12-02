'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { createApiToken, revokeApiToken } from '@/lib/launchpad/actions';
import { disconnectConnectedApp } from '@/lib/launchpad/oauth/actions';
import { AI_TOOL_REGISTRY, fillTemplate } from '@/lib/launchpad/ai-tools-registry';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

type TokenRow = { id: number; name: string; prefix: string; scopes: string[]; expires: string; lastUsed: string; revoked: boolean };
type ConnectedApp = { id: number; name: string; scopes: string[]; approved: string; lastUsed: string; by: string };
const SCOPES = [
  { value: 'read', label: 'Read apps, logs and status', fixed: true },
  { value: 'deploy', label: 'Deploy, redeploy and roll back' },
  { value: 'configure', label: 'Change variables and settings' },
  { value: 'domains', label: 'Add and remove domains' },
];

function CopyBlock({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className={s.codeBlock}>
      <pre><code>{code}</code></pre>
      <button type="button" className={s.textBtn} onClick={() => navigator.clipboard.writeText(code).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>{done ? 'Copied' : 'Copy'}</button>
    </div>
  );
}

/** "Connect your AI tool": personal tokens + copy-paste setup per tool, with the new token filled in. */
export function AiTools({ tokens, connected, mcpUrl, apiUrl, canManage }: { tokens: TokenRow[]; connected: ConnectedApp[]; mcpUrl: string; apiUrl: string; canManage: boolean }) {
  const router = useRouter();
  const [tool, setTool] = useState(AI_TOOL_REGISTRY[0].id);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['read', 'deploy']);
  const [expiry, setExpiry] = useState('90');
  const [fresh, setFresh] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const current = AI_TOOL_REGISTRY.find((t) => t.id === tool)!;
  const vars = { TOKEN: fresh ?? '<your-token>', MCP_URL: mcpUrl, API_URL: apiUrl };

  const create = () => start(async () => {
    setError(null);
    const r = await createApiToken(name || `${current.name} token`, scopes, expiry === 'never' ? null : Number(expiry));
    if (!r.ok) return setError(r.error);
    setFresh(r.token); setName('');
    router.refresh();
  });

  return (
    <>
      <section className={`card enter ${p.panelCard}`}>
        <div className={p.cardHead}><span className={p.cardTitle}>1. Choose your tool</span></div>
        <div className={s.panelBody} style={{ paddingTop: 0 }}>
          <div className={s.toolTabs} role="tablist" aria-label="AI tools">
            {AI_TOOL_REGISTRY.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tool === t.id} className={s.toolTab} onClick={() => setTool(t.id)}>
                <strong>{t.name}</strong><small>{t.method}</small>
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 14 }}>{current.tagline}</p>
        </div>
      </section>

      {!current.noToken && <section className={`card enter ${p.panelCard}`} style={{ ['--delay' as string]: '60ms' }}>
        <div className={p.cardHead}><span className={p.cardTitle}>2. Create a token</span></div>
        <div className={s.panelBody} style={{ paddingTop: 0 }}>
          {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
          {fresh ? (
            <div className={`${p.notice} ${p.noticeOk}`} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <strong>Your new token. Copy it now: you won’t see it again.</strong>
              <CopyBlock code={fresh} />
              <span style={{ fontSize: 13 }}>It’s already filled into the setup steps below.</span>
            </div>
          ) : canManage ? (
            <>
              <div className={s.grid2}>
                <label className="field">Name<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={`${current.name} on my laptop`} maxLength={60} /></label>
                <label className="field">Expires
                  <select className="input" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                    <option value="7">In 7 days</option><option value="30">In 30 days</option><option value="90">In 90 days</option><option value="365">In 1 year</option><option value="never">Never</option>
                  </select>
                </label>
              </div>
              <fieldset className={s.scopes}>
                <legend>What it can do</legend>
                {SCOPES.map((sc) => (
                  <label key={sc.value} className={p.check}>
                    <input type="checkbox" checked={scopes.includes(sc.value)} disabled={sc.fixed} onChange={(e) => setScopes((l) => (e.target.checked ? [...l, sc.value] : l.filter((x) => x !== sc.value)))} /> {sc.label}
                  </label>
                ))}
              </fieldset>
              <div><button type="button" className="btn btn--dark btn--sm" onClick={create} disabled={pending}>{pending ? 'Creating…' : 'Create token'}</button></div>
            </>
          ) : <p className="muted" style={{ fontSize: 14 }}>Only account owners and developers can create tokens.</p>}
        </div>
      </section>}

      <section className={`card enter ${p.panelCard}`} style={{ ['--delay' as string]: '120ms' }}>
        <div className={p.cardHead}><span className={p.cardTitle}>{current.noToken ? 2 : 3}. Set up {current.name}</span></div>
        <div className={s.panelBody} style={{ paddingTop: 0 }}>
          <ol className={s.toolSteps}>
            {current.steps.map((st, i) => (
              <li key={i}><span>{fillTemplate(st.text, vars)}</span>{st.code && <CopyBlock code={fillTemplate(st.code, vars)} />}</li>
            ))}
          </ol>
          {current.note && <p className="muted" style={{ fontSize: 13 }}>{current.note}</p>}
        </div>
      </section>

      <section className={`card enter ${p.panelCard}`} style={{ ['--delay' as string]: '150ms' }}>
        <div className={p.cardHead}><span className={p.cardTitle}>Connected apps</span></div>
        {connected.length === 0 ? <p className="muted" style={{ fontSize: 14, padding: '0 20px 20px' }}>No apps connected with “Sign in with RemoteGeeks” yet.</p> : (
          <div>
            {connected.map((c) => (
              <div key={c.id} className={s.depRow} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
                <span className={s.depMain}><strong style={{ fontSize: 14.5, fontWeight: 600 }}>{c.name}</strong><small>{c.scopes.join(', ')} · allowed {c.approved}{c.by ? ` by ${c.by}` : ''} · last used {c.lastUsed}</small></span>
                {canManage ? <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => confirm(`Disconnect ${c.name}? It loses access straight away.`) && start(async () => { const r = await disconnectConnectedApp(c.id); if (!r.ok) setError(r.error); router.refresh(); })}>Disconnect</button> : <span />}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`card enter ${p.panelCard}`} style={{ ['--delay' as string]: '180ms' }}>
        <div className={p.cardHead}><span className={p.cardTitle}>Your tokens</span></div>
        {tokens.length === 0 ? <p className="muted" style={{ fontSize: 14, padding: '0 20px 20px' }}>No tokens yet.</p> : (
          <div>
            {tokens.map((t) => (
              <div key={t.id} className={s.depRow} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto auto' }}>
                <span className={s.depMain}><strong style={{ fontSize: 14.5, fontWeight: 600 }}>{t.name}</strong><small><code className={s.sha}>{t.prefix}…</code> · {t.scopes.join(', ')} · {t.revoked ? 'revoked' : `expires ${t.expires}`} · last used {t.lastUsed}</small></span>
                <span className={`${s.status} ${t.revoked ? s.s_cancelled : s.s_live}`}><span className={s.statusDot} />{t.revoked ? 'Revoked' : 'Active'}</span>
                {canManage && !t.revoked ? <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => confirm(`Revoke “${t.name}”? Tools using it stop working straight away.`) && start(async () => { const r = await revokeApiToken(t.id); if (!r.ok) setError(r.error); router.refresh(); })}>Revoke</button> : <span />}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
