'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { uploadNewVersion } from '@/lib/launchpad/actions';
import p from '@/components/panel/panel.module.css';

/** For apps deployed from uploaded files: choose a new zip and it replaces the code and redeploys. */
export function UploadVersion({ appRef, version, starter = null }: { appRef: string; version: number | null; starter?: { name: string; href: string } | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) return setMsg({ ok: false, text: 'The zip is larger than 50 MB. Leave out node_modules and build output.' });
    setMsg(null);
    start(async () => {
      const fd = new FormData();
      fd.set('file', file);
      const r = await uploadNewVersion(appRef, fd).catch(() => ({ ok: false as const, error: 'The upload didn’t go through. Check your connection and try again.' }));
      if (input.current) input.current.value = '';
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setMsg({ ok: true, text: `Version ${r.version} is deploying.${r.secrets.length ? ` Not uploaded: ${r.secrets.join(', ')} (add those values under Variables).` : ''}${r.builtAs ? ` Your Dockerfile wasn’t used; we built it as a ${r.builtAs} app.` : ''}` });
      router.refresh();
    });
  };

  return (
    <div className={`${p.notice} ${msg && !msg.ok ? p.noticeError : p.noticeInfo}`} style={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Icon name="file" size={16} />
      <span style={{ flex: 1, minWidth: 200 }} role={msg ? 'status' : undefined}>
        {msg ? msg.text : <>This app runs the files you uploaded{version ? <> (version {version})</> : null}. To update it, upload a new zip.{starter && version === 1 ? <> It started from the {starter.name} template: <a className="link-inline" href={starter.href} download>download the files</a>, change them and upload them again.</> : null}</>}
      </span>
      <input ref={input} type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => input.current?.click()}>{pending ? <span className={p.spinner} /> : <Icon name="plus" size={14} />} {pending ? 'Uploading…' : 'Upload new version'}</button>
    </div>
  );
}
