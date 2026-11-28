'use client';

import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useRef, useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { Field, Notice } from '@/components/panel/forms';
import { openTicket, replyToTicket, setTicketClosed, type TicketFormState } from '@/lib/support/actions';
import t from './support.module.css';
import p from '@/components/panel/panel.module.css';

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,text/csv,application/zip';
const MAX_FILES = 5;
const MAX_SIZE = 10 * 1024 * 1024;
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** File picker with a list of chosen files; checks count and size before upload. */
function Attachments({ files, setFiles }: { files: File[]; setFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files, ...Array.from(list)];
    const big = next.find((f) => f.size > MAX_SIZE);
    if (big) return setError(`${big.name} is larger than 10 MB.`);
    if (next.length > MAX_FILES) return setError(`Attach up to ${MAX_FILES} files.`);
    setError(null);
    setFiles(next);
  };
  return (
    <div className={t.attach}>
      <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <button type="button" className="btn btn--light btn--sm" onClick={() => input.current?.click()}><Icon name="plus" size={14} strokeWidth={2.2} />Attach files</button>
      <span className={t.attachHint}>Screenshots, PDFs or logs · up to 5 files, 10 MB each</span>
      {files.length > 0 && (
        <ul className={t.fileList}>
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}><Icon name="file" size={14} /><span>{f.name}</span><small>{kb(f.size)}</small><button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}><Icon name="close" size={13} strokeWidth={2.2} /></button></li>
          ))}
        </ul>
      )}
      {error && <span className={p.fieldError}>{error}</span>}
    </div>
  );
}

const withFiles = (form: HTMLFormElement, files: File[]) => {
  const fd = new FormData(form);
  fd.delete('files');
  for (const f of files) fd.append('files', f);
  return fd;
};

export function NewTicketForm({ services, categories, initialService }: { services: { id: number; label: string }[]; categories: { value: string; label: string }[]; initialService?: number }) {
  const [files, setFiles] = useState<File[]>([]);
  const [state, action, pending] = useActionState(async (prev: TicketFormState, fd: FormData) => {
    const r = await openTicket(prev, fd);
    if (r.redirectTo) window.location.href = r.redirectTo;
    return r;
  }, {} as TicketFormState);
  const fe = state.fieldErrors ?? {};
  return (
    <form className={`card enter ${t.form}`} noValidate onSubmit={(e) => { e.preventDefault(); const fd = withFiles(e.currentTarget, files); startTransition(() => action(fd)); }}>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <Field name="subject" label="What do you need help with?" placeholder="e.g. My email isn’t receiving messages" error={fe.subject} autoComplete="off" required />
      <div className={t.two}>
        <label className="field">
          <span className={p.fieldRow}><span>Topic</span></span>
          <select name="category" className="input" defaultValue="other">{categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
        </label>
        <label className="field">
          <span className={p.fieldRow}><span>Related service</span><span className={p.fieldHint}>optional</span></span>
          <select name="service" className={`input ${fe.service ? p.inputError : ''}`} defaultValue={initialService ?? ''}>
            <option value="">Not about a specific service</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          {fe.service && <span className={p.fieldError}>{fe.service}</span>}
        </label>
      </div>
      <label className="field">
        <span className={p.fieldRow}><span>Details</span><span className={p.fieldHint}>What happened, what you expected, any error messages</span></span>
        <textarea name="body" className={`input ${fe.body ? p.inputError : ''}`} rows={8} required />
        {fe.body && <span className={p.fieldError}>{fe.body}</span>}
      </label>
      <Attachments files={files} setFiles={setFiles} />
      <div className={t.actions}>
        <button type="submit" className="btn btn--dark" disabled={pending}>{pending ? <><span className={p.spinner} aria-hidden="true" />Sending…</> : 'Open ticket'}</button>
      </div>
    </form>
  );
}

export function ReplyForm({ reference, closed }: { reference: string; closed: boolean }) {
  const [files, setFiles] = useState<File[]>([]);
  const [key, setKey] = useState(0);
  const [state, action, pending] = useActionState(async (prev: TicketFormState, fd: FormData) => {
    const r = await replyToTicket(prev, fd);
    if (r.ok) { setFiles([]); setKey((k) => k + 1); } // clear the box only after it was sent
    return r;
  }, {} as TicketFormState);
  return (
    <form key={key} className={t.reply} noValidate onSubmit={(e) => { e.preventDefault(); const fd = withFiles(e.currentTarget, files); startTransition(() => action(fd)); }}>
      <input type="hidden" name="ref" value={reference} />
      <textarea name="body" className={`input ${state.fieldErrors?.body ? p.inputError : ''}`} rows={4} placeholder={closed ? 'Write to reopen this ticket…' : 'Write a reply…'} defaultValue="" />
      {state.fieldErrors?.body && <span className={p.fieldError}>{state.fieldErrors.body}</span>}
      <div className={t.replyBar}>
        <Attachments files={files} setFiles={setFiles} />
        <button type="submit" className="btn btn--dark btn--sm" disabled={pending}>{pending ? <><span className={p.spinner} aria-hidden="true" />Sending…</> : closed ? 'Send and reopen' : 'Send reply'}</button>
      </div>
      {state.error && <span className={p.fieldError}>{state.error}</span>}
      {state.ok && <span className={`fade-in ${t.sent}`} role="status">{state.ok}</span>}
    </form>
  );
}

export function CloseTicket({ reference, closed }: { reference: string; closed: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => start(async () => { await setTicketClosed(reference, !closed); router.refresh(); })}>
      {pending ? <span className={p.spinner} aria-hidden="true" /> : null}{closed ? 'Reopen ticket' : 'Mark as solved'}
    </button>
  );
}
