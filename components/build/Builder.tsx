'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { checkLive, deleteProject, goLive, restoreVersion, sendMessage, takeSiteOffline, uploadFiles } from '@/lib/build/actions';
import { splitFiles, type Upload } from '@/lib/build/files-note';
import type { LiveState } from '@/lib/build/live';
import type { BuildStep } from '@/lib/build/agent';
import type { Files } from '@/lib/build/template';
import { BuildIcon } from './BuildIcon';
import { AddonsPanel, LaunchPanel } from './LaunchPanel';
import s from './builder.module.css';

export type BuilderMessage = { id: number; role: 'user' | 'assistant'; text: string; steps: BuildStep[]; version: number | null; failed: boolean; at: string };
type Version = { number: number; summary: string; at: string };

const WORKING = ['Reading your project…', 'Planning the change…', 'Writing the pages…', 'Checking it works…'];

/** Versions in package.json ("^19.2.0" → "19.2.0") for the preview's package loader. */
function depsOf(files: Files): Record<string, string> {
  try {
    const d = (JSON.parse(files['package.json'] ?? '{}') as { dependencies?: Record<string, string> }).dependencies ?? {};
    return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.replace(/^[^\d]*/, '')]));
  } catch {
    return {};
  }
}

export function Builder({ project, messages: initial, versions: initialVersions, credits: initialCredits, canEdit, previewOrigin, live: initialLive, canDownload, startFiles = [] }: {
  project: { id: number; name: string; version: number; files: Files };
  messages: BuilderMessage[];
  versions: Version[];
  credits: number;
  canEdit: boolean;
  /** The preview's own address (BUILD_PREVIEW_ORIGIN); '' = a sandboxed frame on ours. */
  previewOrigin: string;
  live: LiveState;
  /** The plan includes the code (Starter and up) */
  canDownload: boolean;
  /** Upload names the first build should use (added with the idea on the home page) */
  startFiles?: string[];
}) {
  const [messages, setMessages] = useState(initial);
  const [files, setFiles] = useState(project.files);
  const [version, setVersion] = useState(project.version);
  const [versions, setVersions] = useState(initialVersions);
  const [credits, setCredits] = useState(initialCredits);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(0);
  const [error, setError] = useState('');
  const [needCredits, setNeedCredits] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<'preview' | 'code'>('preview');
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'phone'>('desktop');
  const [chatOpen, setChatOpen] = useState(true);
  const [reload, setReload] = useState(0);
  const [previewError, setPreviewError] = useState('');
  const [openFile, setOpenFile] = useState('src/App.jsx');
  const [live, setLive] = useState(initialLive);
  const [publishing, setPublishing] = useState(false);
  const [panel, setPanel] = useState<'geekie' | 'launchpad' | 'addons'>('geekie');
  // The + button: photos and videos for Geekie to use, and links
  const [attached, setAttached] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  // The preview frame says "ready", then gets the files. A new version reloads the frame. A sandboxed frame's
  // origin is "null", so files can only be sent to it with "*"; it is checked by its window instead.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== (previewOrigin || 'null')) return;
      const d = e.data as { source?: string; type?: string; text?: string };
      if (d?.source !== 'rg-preview') return;
      if (d.type === 'ready') frame.current?.contentWindow?.postMessage({ source: 'rg-builder', type: 'files', files, deps: depsOf(files), project: project.id }, previewOrigin || '*');
      if (d.type === 'error') setPreviewError(d.text ?? 'The preview hit an error.');
      if (d.type === 'ok') setPreviewError('');
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [files, previewOrigin, project.id]);

  // While the site is going live, ask every few seconds how it's doing
  useEffect(() => {
    if (live.state !== 'working') return;
    const t = window.setInterval(async () => {
      const r = await checkLive(project.id).catch(() => null);
      if (r?.ok) setLive(r.live);
    }, 4000);
    return () => window.clearInterval(t);
  }, [live.state, project.id]);

  // "Take offline" and "Delete project" ask once more on the page before doing anything
  const [confirm, setConfirm] = useState<'' | 'offline' | 'delete'>('');
  /** A live site with a database keeps its data on the server: taking it offline deletes that */
  const withData = 'server/app.js' in files;
  const [managing, setManaging] = useState(false);
  const offline = async () => {
    setManaging(true);
    setError('');
    const r = await takeSiteOffline(project.id).catch(() => null);
    setManaging(false);
    setConfirm('');
    if (!r?.ok) { setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    setLive(r.live);
  };
  const remove = async () => {
    setManaging(true);
    setError('');
    const r = await deleteProject(project.id).catch(() => null);
    if (!r?.ok) { setManaging(false); setConfirm(''); setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    window.location.assign('/panel/build?deleted=1');
  };

  const putLive = async () => {
    if (publishing || busy) return;
    setPublishing(true);
    setError('');
    const r = await goLive(project.id).catch(() => null);
    setPublishing(false);
    if (!r?.ok) { setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    setLive(r.live);
  };

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [messages, busy]);

  useEffect(() => {
    if (!busy) return;
    setWorking(0);
    const t = window.setInterval(() => setWorking((i) => Math.min(i + 1, WORKING.length - 1)), 2500);
    return () => window.clearInterval(t);
  }, [busy]);

  const send = useCallback(async (message: string, files: Upload[] = []) => {
    setBusy(true);
    setError('');
    setNeedCredits(false);
    const optimistic: BuilderMessage = { id: -Date.now(), role: 'user', text: message || (files.length && version > 0 ? 'Use these on the site where they fit best.' : 'Build it'), steps: [], version: null, failed: false, at: new Date().toISOString() };
    setMessages((m) => [...m, optimistic]);
    const r = await sendMessage(project.id, message, files.map((f) => f.name)).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      setMessages((m) => m.filter((x) => x.id !== optimistic.id));
      setError(r?.error ?? 'We couldn’t reach the server. Try again.');
      if (r && 'needCredits' in r && r.needCredits) setNeedCredits(true);
      if (message) setText(message);
      if (files.length) setAttached(files);
      return;
    }
    setMessages((m) => [...m.filter((x) => x.id !== optimistic.id), ...r.messages]);
    setCredits(r.credits);
    setNotice(r.notice);
    if (r.version !== version) {
      setFiles(r.files);
      setVersion(r.version);
      const made = r.messages.find((x) => x.role === 'assistant');
      setVersions((v) => [{ number: r.version, summary: made?.text.slice(0, 200) ?? '', at: new Date().toISOString() }, ...v]);
      setReload((n) => n + 1);
    }
  }, [project.id, version]);

  // A new project builds itself when it opens
  useEffect(() => {
    if (started.current || project.version > 0 || !canEdit) return;
    started.current = true;
    void send('', startFiles.map((name) => ({ name }) as Upload));
    // The file names were only for this first build: keep them out of the address
    if (startFiles.length) window.history.replaceState(null, '', window.location.pathname);
  }, [project.version, canEdit, send, startFiles]);

  const submit = () => {
    const m = text.trim();
    if ((!m && !attached.length) || busy || uploading) return;
    const files = attached;
    setText('');
    setAttached([]);
    void send(m, files);
  };

  const addFiles = async (list: FileList | null) => {
    setPlusOpen(false);
    if (!list?.length) return;
    const room = 6 - attached.length;
    if (room <= 0) { setError('Add up to 6 files to one message.'); return; }
    setUploading(true);
    setError('');
    // One file per request, so a few big videos stay under the upload size limit
    const problems: string[] = [];
    for (const f of Array.from(list).slice(0, room)) {
      const fd = new FormData();
      fd.append('file', f);
      const r = await uploadFiles(project.id, fd).catch(() => null);
      if (r?.ok) setAttached((a) => [...a, ...r.files].slice(0, 6));
      else problems.push(r?.error ?? `“${f.name}” didn’t upload. Photos must be under 15 MB and videos under 40 MB.`);
    }
    setUploading(false);
    if (picker.current) picker.current.value = '';
    if (problems.length) setError(problems.join(' '));
    textBox.current?.focus();
  };

  const addLink = () => {
    const url = link.trim();
    if (!url) return;
    setText((t) => `${t.trim() ? `${t.trim()}\n` : ''}Use this link: ${/^https?:\/\//i.test(url) ? url : `https://${url}`}`);
    setLink('');
    setLinkOpen(false);
    textBox.current?.focus();
  };

  const undoTo = async (n: number) => {
    if (busy) return;
    setBusy(true);
    const r = await restoreVersion(project.id, n).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    setFiles(r.files);
    setVersion(r.version);
    setVersions((v) => [{ number: r.version, summary: `Back to version ${n}`, at: new Date().toISOString() }, ...v]);
    setReload((x) => x + 1);
  };

  const paths = Object.keys(files).sort();

  return (
    <div className={`${s.builder} ${chatOpen ? '' : s.chatHidden}`}>
      <aside className={s.chat} hidden={!chatOpen}>
        <header className={s.chatHead}>
          <Link href="/panel/build" className={s.back} aria-label="All projects"><Icon name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} /></Link>
          <div className={s.titleBox}>
            <strong>{project.name}</strong>
            <span>{credits} message{credits === 1 ? '' : 's'} left</span>
          </div>
          {canEdit && version > 0 && <LiveButton live={live} version={version} working={publishing} disabled={busy} onClick={putLive} />}
        </header>
        {live.url && live.state !== 'none' && (
          <div className={`${s.liveBar} ${live.problem ? s.liveBarWarn : ''}`} role="status">
            {live.state === 'working' ? <><span className={s.spinner} aria-hidden="true" /><span className={s.liveText}>{live.step === 'securing' ? <>Version {live.version} is running. Setting up https, which can take a few minutes the first time.</> : <>Putting version {live.version} live. This takes a minute or two.</>}</span></>
              : live.state === 'live' ? <>
                <span className={s.livePill}><span className={s.liveDot} aria-hidden="true" />Live{live.version ? ` · v${live.version}` : ''}</span>
                <a href={live.url} target="_blank" rel="noopener noreferrer" className={s.liveUrl} title={live.url}>{live.url.replace(/^https:\/\//, '')}</a>
              </>
              : null}
            {canEdit && live.state !== 'working' && confirm !== 'offline' && (
              <button type="button" className={s.liveMore} onClick={() => setConfirm('offline')} disabled={busy || publishing}>Take offline</button>
            )}
            {live.problem && <span className={s.liveProblem}>{live.problem}</span>}
          </div>
        )}
        {confirm === 'offline' && (
          <div className={s.confirm} role="alertdialog" aria-label="Take the site offline">
            <span>Take the site offline? The address stops working.{withData ? ' Its saved data and user accounts are deleted.' : ''} Your project stays, and going live again gives it a new address.</span>
            <button type="button" className="btn btn--dark btn--sm" onClick={offline} disabled={managing}>{managing ? 'Taking it offline…' : 'Take offline'}</button>
            <button type="button" className={s.textBtn} onClick={() => setConfirm('')} disabled={managing}>Cancel</button>
          </div>
        )}

        <div className={s.panelTabs} role="tablist" aria-label="Panels">
          {([['geekie', 'Geekie', 'sparkle'], ['launchpad', 'Launchpad', 'rocket'], ['addons', 'Add-ons', 'layers']] as const).map(([key, label, icon]) => (
            <button key={key} type="button" role="tab" aria-selected={panel === key} className={panel === key ? s.panelOn : ''} onClick={() => setPanel(key)}>
              <Icon name={icon} size={16} />{label}{key === 'addons' && <span className={s.betaTag}>Beta</span>}
            </button>
          ))}
        </div>

        {panel === 'launchpad' && <LaunchPanel projectId={project.id} live={live.state === 'live'} onGoLive={() => { if (version > 0) void putLive(); }} />}
        {panel === 'addons' && <AddonsPanel projectId={project.id} canEdit={canEdit} onUse={(prompt) => { setPanel('geekie'); setText(prompt); window.setTimeout(() => { textBox.current?.focus(); textBox.current?.setSelectionRange(prompt.length, prompt.length); }, 50); }} />}

        {panel === 'geekie' && <>
        <div className={s.messages} ref={list} aria-live="polite">
          {messages.map((m) => { const shown = m.role === 'user' ? splitFiles(m.text) : { text: m.text, files: [] }; return (
            <div key={m.id} className={`${s.msg} ${m.role === 'user' ? s.mine : s.theirs} ${m.failed ? s.failed : ''}`}>
              {shown.files.length > 0 && (
                <div className={s.msgFiles}>
                  {shown.files.map((f) => f.kind === 'photo'
                    ? <img key={f.url} src={f.url} alt={f.label} loading="lazy" />
                    : <video key={f.url} src={f.url} muted playsInline preload="metadata" aria-label={f.label} />)}
                </div>
              )}
              <p>{shown.text}</p>
              {m.steps.length > 0 && (
                <details className={s.steps}>
                  <summary>{m.steps.length} file{m.steps.length === 1 ? '' : 's'} changed{m.version ? ` · version ${m.version}` : ''}</summary>
                  <ul>{m.steps.map((st, i) => <li key={i}><code>{st.action === 'package' ? `+ ${st.path}` : st.path}</code></li>)}</ul>
                </details>
              )}
            </div>
          ); })}
          {busy && (
            <div className={`${s.msg} ${s.theirs} ${s.working}`} role="status">
              <span className={s.spinner} aria-hidden="true" />
              {WORKING[working]}
            </div>
          )}
        </div>

        {notice && !error && (
          <p className={s.notice} role="status">
            {notice} <Link href={`/panel/build/plans?project=${project.id}`} className="link-inline">See plans</Link>
          </p>
        )}

        {error && (
          <p className={s.error} role="alert">
            {error}
            {needCredits && <> <Link href={`/panel/build/plans?project=${project.id}`} className="link-inline">See plans</Link></>}
          </p>
        )}

        {canEdit ? (
          <form className={s.composer} onSubmit={(e) => { e.preventDefault(); submit(); }}>
            {confirm === 'delete' && (
              <div className={s.confirm} role="alertdialog" aria-label="Delete this project">
                <span>Delete “{project.name}”? {live.state !== 'none' ? `Its live site goes offline${withData ? ' with its saved data and user accounts' : ''}, and its` : 'Its'} files, versions and conversation are removed. This can’t be undone.</span>
                <button type="button" className="btn btn--dark btn--sm" onClick={remove} disabled={managing}>{managing ? 'Deleting…' : 'Delete project'}</button>
                <button type="button" className={s.textBtn} onClick={() => setConfirm('')} disabled={managing}>Cancel</button>
              </div>
            )}
            {(attached.length > 0 || uploading) && (
              <div className={s.attached}>
                {attached.map((f) => (
                  <div key={f.name} className={s.thumb}>
                    {f.kind === 'photo' ? <img src={f.url} alt={f.label} /> : <span className={s.videoThumb}><BuildIcon name="video" size={18} /></span>}
                    <button type="button" aria-label={`Remove ${f.label}`} onClick={() => setAttached((a) => a.filter((x) => x.name !== f.name))}><Icon name="close" size={12} strokeWidth={2.4} /></button>
                  </div>
                ))}
                {uploading && <div className={`${s.thumb} ${s.thumbBusy}`}><span className={s.spinner} aria-label="Uploading" /></div>}
              </div>
            )}
            {linkOpen && (
              <div className={s.linkRow}>
                <label htmlFor="build-link" className="sr-only">Link</label>
                <input id="build-link" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } if (e.key === 'Escape') setLinkOpen(false); }} placeholder="Paste a link: your old website, Instagram…" autoFocus autoCapitalize="none" spellCheck={false} />
                <button type="button" className="btn btn--light btn--sm" onClick={addLink} disabled={!link.trim()}>Add</button>
              </div>
            )}
            <label htmlFor="build-msg" className="sr-only">Ask for a change</label>
            <textarea
              ref={textBox}
              id="build-msg"
              rows={3}
              value={text}
              maxLength={4000}
              placeholder={!version ? 'Building your first version…' : attached.length ? 'Where should these go? e.g. “Use the photos in the gallery”' : 'Ask for a change: “Make the buttons green”, “Add a prices page”…'}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
              disabled={busy && !version}
            />
            <div className={s.composerBar}>
              <div className={s.plusWrap}>
                <button type="button" className={`${s.plus} ${plusOpen ? s.plusOn : ''}`} aria-label="Add files or photos" title="Add files or photos" aria-haspopup="menu" aria-expanded={plusOpen} disabled={!version || uploading} onClick={() => setPlusOpen((o) => !o)}>
                  <Icon name="plus" size={18} strokeWidth={2} />
                </button>
                {plusOpen && (
                  <div className={s.plusMenu} role="menu" aria-label="Add files or photos" onKeyDown={(e) => { if (e.key === 'Escape') setPlusOpen(false); }}>
                    <span className={s.plusTitle}>Add files or photos</span>
                    <button type="button" role="menuitem" autoFocus onClick={() => picker.current?.click()}><BuildIcon name="image" size={18} /><span>Add photos and videos</span><small>JPG, PNG, MP4</small></button>
                    <button type="button" role="menuitem" onClick={() => { setPlusOpen(false); setLinkOpen(true); }}><BuildIcon name="link" size={18} /><span>Add a link</span><small>Website, Instagram</small></button>
                  </div>
                )}
                <input ref={picker} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime" onChange={(e) => void addFiles(e.target.files)} />
              </div>
              <span className={s.composerNote}>1 message per change · <button type="button" className={s.textBtn} onClick={() => setConfirm('delete')} disabled={busy || publishing}>Delete project</button></span>
              <button type="submit" className="btn btn--dark btn--sm" disabled={busy || uploading || (!text.trim() && !attached.length)}>Send</button>
            </div>
          </form>
        ) : (
          <p className={s.readOnly}>Only account owners and developers can make changes.</p>
        )}
        </>}
      </aside>

      <section className={s.stage}>
        <div className={s.toolbar}>
          <button type="button" className={s.chatToggle} aria-label={chatOpen ? 'Hide the chat' : 'Show the chat'} aria-pressed={!chatOpen} title={chatOpen ? 'Hide the chat for a bigger preview' : 'Show the chat'} onClick={() => setChatOpen((o) => !o)}>
            <BuildIcon name="sidebar" size={17} />{!chatOpen && <span>Chat</span>}
          </button>
          <div className={s.tabs} role="tablist" aria-label="View">
            <button type="button" role="tab" aria-selected={view === 'preview'} className={view === 'preview' ? s.tabOn : ''} onClick={() => setView('preview')}>Preview</button>
            <button type="button" role="tab" aria-selected={view === 'code'} className={view === 'code' ? s.tabOn : ''} onClick={() => setView('code')}>Code</button>
          </div>
          {view === 'code' && version > 0 && (
            canDownload && canEdit
              ? <a href={`/api/build/projects/${project.id}/code`} className={`btn btn--light btn--sm ${s.download}`} download><BuildIcon name="download" size={16} />Download code</a>
              : <span className={s.locked}><Icon name="lock" size={15} />{canDownload ? 'Owners and developers can download the code.' : <>Download your code on Starter and up. <Link href={`/panel/build/plans?project=${project.id}`} className="link-inline">See plans</Link></>}</span>
          )}
          {view === 'preview' && (
            <div className={s.tools}>
              <button type="button" aria-label="Desktop size" title="Desktop" aria-pressed={device === 'desktop'} className={device === 'desktop' ? s.toolOn : ''} onClick={() => setDevice('desktop')}><BuildIcon name="monitor" size={17} /></button>
              <button type="button" aria-label="Tablet size" title="Tablet" aria-pressed={device === 'tablet'} className={device === 'tablet' ? s.toolOn : ''} onClick={() => setDevice('tablet')}><BuildIcon name="tablet" size={17} /></button>
              <button type="button" aria-label="Phone size" title="Phone" aria-pressed={device === 'phone'} className={device === 'phone' ? s.toolOn : ''} onClick={() => setDevice('phone')}><BuildIcon name="phone" size={17} /></button>
              <button type="button" aria-label="Reload preview" onClick={() => setReload((n) => n + 1)}><Icon name="backup" size={17} /></button>
            </div>
          )}
          <label className={s.versionPick}>
            <span className="sr-only">Version</span>
            <select value="" onChange={(e) => { const n = Number(e.target.value); if (n) void undoTo(n); }} disabled={busy || versions.length < 2}>
              <option value="">{version ? `Version ${version}` : 'No versions yet'}</option>
              {versions.filter((v) => v.number !== version).map((v) => <option key={v.number} value={v.number}>Go back to version {v.number}: {v.summary.slice(0, 50)}</option>)}
            </select>
          </label>
        </div>

        {view === 'preview' ? (
          <div className={`${s.previewArea} ${device !== 'desktop' ? s.deviceArea : ''}`}>
            {version > 0 ? (
              <iframe
                key={`${version}-${reload}`}
                ref={frame}
                title={`${project.name} preview`}
                src={`${previewOrigin}/api/build/preview`}
                sandbox={previewOrigin ? undefined : 'allow-scripts allow-forms allow-popups allow-modals'}
                className={`${s.frame} ${device === 'phone' ? s.phone : device === 'tablet' ? s.tablet : s.desktop}`}
              />
            ) : (
              <div className={s.placeholder}><span className={s.spinner} aria-hidden="true" />Your first version is being built…</div>
            )}
            {previewError && version > 0 && (
              <div className={s.previewError}>
                <span>The preview hit an error.</span>
                {canEdit && <button type="button" className="btn btn--light btn--sm" disabled={busy} onClick={() => void send(`Fix this error in the preview:\n${previewError.slice(0, 1500)}`)}>Ask the builder to fix it</button>}
              </div>
            )}
          </div>
        ) : (
          <div className={s.code}>
            <ul className={s.tree}>
              {paths.map((p) => <li key={p}><button type="button" className={p === openFile ? s.fileOn : ''} onClick={() => setOpenFile(p)}>{p}</button></li>)}
            </ul>
            <pre className={s.source}><code>{files[openFile] ?? ''}</code></pre>
          </div>
        )}
      </section>
    </div>
  );
}

/** "Go live" the first time; then "Update live site" when there are changes that aren't live yet. */
function LiveButton({ live, version, working, disabled, onClick }: { live: LiveState; version: number; working: boolean; disabled: boolean; onClick: () => void }) {
  if (working || live.state === 'working') return <button type="button" className={`btn btn--dark btn--sm ${s.liveBtn}`} disabled><span className={s.spinner} aria-hidden="true" />Going live…</button>;
  if (live.state === 'paused') return null;
  const first = live.state === 'none' || (live.state === 'failed' && !live.version);
  const upToDate = live.state === 'live' && live.version === version && !live.problem;
  if (upToDate) return null;
  return (
    <button type="button" className={`btn btn--dark btn--sm ${s.liveBtn}`} onClick={onClick} disabled={disabled}>
      {first ? 'Go live' : live.state === 'failed' ? 'Try again' : 'Update live site'}
    </button>
  );
}
