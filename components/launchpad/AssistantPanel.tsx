'use client';

import { Fragment, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { applyAI, askAI, dismissAI } from '@/lib/launchpad/ai-actions';
import type { Proposal } from '@/lib/launchpad/ai/tools';
import { needsConfirmStep } from '@/lib/launchpad/ai/confirm-policy';
import { AssistantComposer } from './AssistantComposer';
import s from './assistant.module.css';

export type ChatMessage = { id: number; role: 'user' | 'assistant'; text: string; proposals: Proposal[]; at: string };

const STARTERS = ['Why did my last deploy fail?', 'Is my app healthy?', 'How do I connect a database?', 'Roll back to the previous version'];

type CardActions = {
  apply: (msgId: number, proposalId: string, opts: { value?: string; confirmed?: boolean }) => Promise<{ ok: true } | { ok: false; error: string }>;
  dismiss: (msgId: number, proposalId: string) => Promise<unknown>;
};

/** A suggested change. `actions` defaults to the per-app assistant's; the account assistant passes its own. */
/** Answers are plain text; a stray **word** from the model shows as bold instead of asterisks. */
export function Bold({ text }: { text: string }) {
  const parts = text.split(/\*\*([^*\n]+)\*\*/g);
  return <>{parts.map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>))}</>;
}

export function Card({ appRef, msgId, p, canManage, actions }: { appRef?: string; msgId: number; p: Proposal; canManage: boolean; actions?: CardActions }) {
  const act: CardActions = actions ?? {
    apply: (m, id, o) => applyAI(appRef ?? '', m, id, o),
    dismiss: (m, id) => dismissAI(appRef ?? '', m, id),
  };
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [confirming, setConfirming] = useState(false);
  const apply = () => start(async () => {
    setError(null);
    if (needsConfirmStep(p) && !confirming) return setConfirming(true);
    const r = await act.apply(msgId, p.id, { value: p.needsValue ? value : undefined, confirmed: needsConfirmStep(p) ? true : undefined });
    if (!r.ok) setError(r.error);
    setConfirming(false);
    router.refresh();
  });
  return (
    <div className={`${s.card} ${p.destructive ? s.cardDanger : ''} ${p.status !== 'proposed' ? s.cardDone : ''}`}>
      <span className={s.cardLabel}>{p.status === 'applied' ? '✓ Applied' : p.status === 'dismissed' ? 'Dismissed' : p.status === 'failed' ? 'Failed' : p.spoken ? 'Proposed change · by voice · needs confirmation' : p.destructive ? 'Proposed change · needs confirmation' : 'Proposed change'}</span>
      <code className={s.cardText}>{p.summary}</code>
      {p.result && <span className={s.cardResult}>{p.result}{p.link && <> <Link href={p.link} className="link-inline">Open it</Link></>}</span>}
      {p.status === 'proposed' && canManage && (
        <>
          {p.needsValue && <input className={`input ${s.cardInput}`} type="password" autoComplete="off" placeholder={`Value for ${String(p.input.key)}`} value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Value for ${String(p.input.key)}`} />}
          {confirming && <span className={s.confirmText}>{p.destructive ? 'This affects your live app. Are you sure?' : 'You asked for this by voice. Is this what you meant?'}</span>}
          <span className={s.cardBtns}>
            <button type="button" className={`btn btn--sm ${p.destructive ? s.btnDanger : 'btn--dark'}`} disabled={pending || (p.needsValue && !value)} onClick={(e) => { if (e.isTrusted) apply(); }}>{pending ? 'Applying…' : confirming ? 'Yes, apply' : 'Apply'}</button>
            <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => (confirming ? setConfirming(false) : start(async () => { await act.dismiss(msgId, p.id); router.refresh(); }))}>{confirming ? 'Cancel' : 'Dismiss'}</button>
          </span>
        </>
      )}
      {error && <span className={s.error} role="alert">{error}</span>}
    </div>
  );
}

/** Persistent assistant on the right of every app page (a drawer on small screens). */
export function AssistantPanel({ appRef, appName, messages, canManage, usage, offline, floating = false, children }: { appRef: string; appName: string; messages: ChatMessage[]; canManage: boolean; usage: { used: number; max: number }; offline: boolean; /** Inside the app panel beside the board: a button that opens the assistant over the page, at every width */ floating?: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [optimistic, setOptimistic] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { try { if (localStorage.getItem('lp-assistant') === 'closed') setOpen(false); } catch { /* storage unavailable */ } }, []);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [messages.length, optimistic]);
  const toggle = (v: boolean) => { setOpen(v); try { localStorage.setItem('lp-assistant', v ? 'open' : 'closed'); } catch { /* ignore */ } };

  /** Resolves false when the question wasn't accepted (the composer then puts it back in the box). */
  const send = (text: string, spoken = false) => new Promise<boolean>((done) => {
    const t = text.trim();
    if (!t || pending) return done(false);
    setError(null); setOptimistic(t);
    start(async () => {
      const r = await askAI(appRef, t, { spoken });
      if (!r.ok) setError(r.error);
      setOptimistic(null);
      router.refresh();
      done(r.ok);
    });
  });

  const body = (
    <>
      <div className={s.head}>
        <span className={s.title}><Icon name="sparkle" size={15} stroke="var(--accent)" /> Assistant</span>
        <span className={s.usage} title="Assistant requests this month">{usage.used}/{usage.max}</span>
        <button type="button" className={s.iconBtn} onClick={() => { toggle(false); setDrawer(false); }} aria-label="Close assistant"><Icon name="close" size={14} /></button>
      </div>
      <div ref={list} className={s.list} aria-live="polite">
        {messages.length === 0 && !optimistic && (
          <div className={s.intro}>
            <p>I know {appName}’s settings, recent deploys and logs (but never your secret values). Ask me why something failed or what to change. I’ll propose fixes; nothing changes until you click Apply. You can type or speak your question.</p>
            {offline && <p className={s.note}>Running the built-in troubleshooter. Full AI answers switch on when the AI service is connected.</p>}
            {canManage && <div className={s.starters}>{STARTERS.map((st) => <button key={st} type="button" onClick={() => void send(st)} disabled={pending}>{st}</button>)}</div>}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === 'user' ? s.you : s.ai}>
            <p>{m.role === 'assistant' ? <Bold text={m.text} /> : m.text}</p>
            {m.proposals.map((p) => <Card key={p.id} appRef={appRef} msgId={m.id} p={p} canManage={canManage} />)}
          </div>
        ))}
        {optimistic && (<><div className={s.you}><p>{optimistic}</p></div><div className={s.ai}><p className={s.thinking}><span /><span /><span /> Looking at your app…</p></div></>)}
      </div>
      {error && <div className={s.error} role="alert" style={{ margin: '0 14px 8px' }}>{error}</div>}
      {canManage ? (
        <AssistantComposer onSend={send} pending={pending} placeholder={`Ask about ${appName}, or tap the microphone…`} />
      ) : <p className={s.note} style={{ padding: '0 14px 14px' }}>Owners and developers can ask the assistant to change this app.</p>}
    </>
  );

  if (floating) {
    return (
      <div className={s.layoutClosed}>
        <div className={s.main}>{children}</div>
        <button type="button" className={s.reopen} style={{ display: 'inline-flex' }} onClick={() => setDrawer(true)} aria-label="Open the AI assistant"><Icon name="sparkle" size={16} stroke="var(--accent)" /> Assistant</button>
        {drawer && (
          <div className={s.backdrop} onClick={(e) => { if (e.target === e.currentTarget) setDrawer(false); }}>
            <aside className={s.drawer} aria-label="AI assistant" role="dialog" aria-modal="true">{body}</aside>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={open ? s.layout : s.layoutClosed}>
      <div className={s.main}>{children}</div>
      {/* Desktop: docked on the right */}
      {open ? <aside className={s.panel} aria-label="AI assistant">{body}</aside> : (
        <button type="button" className={s.reopen} onClick={() => toggle(true)} aria-label="Open the AI assistant"><Icon name="sparkle" size={16} stroke="var(--accent)" /> Assistant</button>
      )}
      {/* Phones: floating button + slide-over drawer */}
      <button type="button" className={s.fab} onClick={() => setDrawer(true)} aria-label="Open the AI assistant"><Icon name="sparkle" size={18} stroke="#fff" /></button>
      {drawer && (
        <div className={s.backdrop} onClick={(e) => { if (e.target === e.currentTarget) setDrawer(false); }}>
          <aside className={s.drawer} aria-label="AI assistant" role="dialog" aria-modal="true">{body}</aside>
        </div>
      )}
    </div>
  );
}
