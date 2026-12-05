'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { applyAccountAI, askAccountAI, dismissAccountAI } from '@/lib/launchpad/account-ai-actions';
import { Bold, Card, type ChatMessage } from './AssistantPanel';
import s from './assistant.module.css';
import a from './account-assistant.module.css';

const STARTERS = ['Are all my apps healthy?', 'Why did my last deploy fail?', 'What can I set up with one click?', 'How do I connect my own domain?'];
const ACTIONS = { apply: applyAccountAI, dismiss: dismissAccountAI };

/** Portal paths, guides and docs in answers become links; everything else stays plain text. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(\/(?:panel|resources|docs)(?:\/[\w-]+)*)/g);
  return <>{parts.map((part, i) => (i % 2 ? <Link key={i} href={part}>{part}</Link> : <Bold key={i} text={part} />))}</>;
}

export function AccountAssistant({ messages, canManage, usage, offline }: { messages: ChatMessage[]; canManage: boolean; usage: { used: number; max: number }; offline: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [optimistic, setOptimistic] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [messages.length, optimistic]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t || pending) return;
    setQ(''); setError(null); setOptimistic(t);
    start(async () => {
      const r = await askAccountAI(t);
      if (!r.ok) { setError(r.error); setQ(t); }
      setOptimistic(null);
      router.refresh();
    });
  };

  return (
    <section className={a.box} aria-label="Launchpad assistant">
      <div className={s.head}>
        <span className={s.title}><Icon name="sparkle" size={15} stroke="var(--accent)" /> Assistant</span>
        <span className={s.usage} title="Assistant requests used this month">{usage.used}/{usage.max} this month</span>
      </div>
      <div ref={list} className={`${s.list} ${a.list}`} aria-live="polite">
        {messages.length === 0 && !optimistic && (
          <div className={`${s.intro} ${a.intro}`}>
            <p>Ask me anything about your Launchpad account: your apps, deployments, logs, domains, databases, backups, plan and usage. I look things up in your account only, never see your secret values, and suggest fixes as cards. Nothing changes until you click Apply.</p>
            {offline && <p className={s.note}>Running a basic summary for now. Full answers switch on when the AI service is connected.</p>}
            {canManage && <div className={`${s.starters} ${a.starters}`}>{STARTERS.map((st) => <button key={st} type="button" onClick={() => send(st)} disabled={pending}>{st}</button>)}</div>}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === 'user' ? s.you : s.ai}>
            <p>{m.role === 'assistant' ? <Linked text={m.text} /> : m.text}</p>
            {m.proposals.map((p) => <Card key={p.id} msgId={m.id} p={p} canManage={canManage} actions={ACTIONS} />)}
          </div>
        ))}
        {optimistic && (<><div className={s.you}><p>{optimistic}</p></div><div className={s.ai}><p className={s.thinking}><span /><span /><span /> Looking at your account…</p></div></>)}
      </div>
      {error && <div className={s.error} role="alert" style={{ margin: '0 14px 8px' }}>{error}</div>}
      {canManage ? (
        <form className={s.form} onSubmit={(e) => { e.preventDefault(); send(q); }}>
          <textarea className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your apps, domains, databases, backups or plan…" rows={2} maxLength={2000} aria-label="Ask the assistant"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(q); } }} />
          <button type="submit" className={s.send} disabled={pending || !q.trim()} aria-label="Send"><Icon name="arrow" size={16} /></button>
        </form>
      ) : <p className={s.note} style={{ padding: '0 14px 14px' }}>Account owners and developers can use the assistant.</p>}
    </section>
  );
}
