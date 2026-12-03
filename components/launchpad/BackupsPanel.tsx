'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { restoreBackup } from '@/lib/launchpad/actions';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

export type BackupView = { id: number; takenAt: string; kind: 'scheduled' | 'before-restore' | 'manual'; sizeBytes: number; files: boolean; databases: number };
export type RestoreView = { status: 'queued' | 'running' | 'done' | 'failed'; takenAt: string | null; finishedAt: string | null; error: string | null };

const KIND: Record<BackupView['kind'], string> = { scheduled: 'Daily backup', 'before-restore': 'Before a restore', manual: 'On request' };

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : b < 1024 ** 3 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${(b / 1024 ** 3).toFixed(2)} GB`);
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const what = (b: BackupView) => [b.files ? 'files' : '', b.databases ? `${b.databases} database${b.databases === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');

/** An app's backups, newest first, each with a Restore button behind a confirmation. */
export function BackupsPanel({ appRef, backups, restore, canManage }: { appRef: string; backups: BackupView[]; restore: RestoreView | null; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = restore?.status === 'queued' || restore?.status === 'running';

  const go = (id: number) => start(async () => {
    setError(null);
    const r = await restoreBackup(appRef, id).catch(() => ({ ok: false as const, error: 'That didn’t go through. Check your connection and try again.' }));
    if (!r.ok) return setError(r.error);
    setConfirming(null);
    router.refresh();
  });

  return (
    <div className={s.panelBody}>
      {restore && (
        busy ? (
          <div className={`${p.notice} ${p.noticeInfo}`} role="status"><span className={p.spinner} /><span><strong>{restore.status === 'queued' ? 'Restore starting…' : 'Restoring…'}</strong> Putting back the backup from {restore.takenAt ? when(restore.takenAt) : 'the date you chose'}. Your app stops for a moment while its files and database are replaced. This page updates by itself.</span></div>
        ) : restore.status === 'done' && restore.finishedAt && Date.now() - new Date(restore.finishedAt).getTime() < 24 * 3600_000 ? (
          <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} /><span><strong>Restored.</strong> Your app is back to {restore.takenAt ? when(restore.takenAt) : 'the backup you chose'}. Changed your mind? Restore the backup marked “Before a restore”.</span></div>
        ) : restore.status === 'failed' && restore.finishedAt && Date.now() - new Date(restore.finishedAt).getTime() < 24 * 3600_000 ? (
          <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} /><span><strong>The restore didn’t finish.</strong> {restore.error ?? ''} Your app is running as it was. Try again, or contact support.</span></div>
        ) : null
      )}
      {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}

      <div className={s.backupList}>
        {backups.map((b) => (
          <div key={b.id} className={s.backupItem}>
            <div className={s.backupRow}>
              <span className="icon-tile icon-tile--accent"><Icon name="backup" stroke="var(--accent)" /></span>
              <span className={s.domainMain}><strong>{when(b.takenAt)}</strong><small>{KIND[b.kind]} · {what(b) || 'empty'} · {size(b.sizeBytes)}</small></span>
              {canManage && confirming !== b.id && <button type="button" className="btn btn--light btn--sm" disabled={pending || busy} onClick={() => { setConfirming(b.id); setError(null); }}>Restore</button>}
            </div>
            {canManage && confirming === b.id && (
              <div className={s.confirmBox} style={{ margin: '0 16px 16px' }}>
                <p style={{ fontSize: 14 }}>This replaces the app’s {[b.files ? 'saved files' : '', b.databases ? (b.databases === 1 ? 'database' : 'databases') : ''].filter(Boolean).join(' and ') || 'data'} with the copy from <strong>{when(b.takenAt)}</strong>. Anything added since then is replaced. The app stops for a moment while this happens.</p>
                <p className="muted" style={{ fontSize: 13 }}>We back up the app as it is now first, so you can undo this.</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => go(b.id)}>{pending ? <span className={p.spinner} /> : null} Restore this backup</button>
                  <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => setConfirming(null)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
