import type { ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { LpStatus, ago, appMark } from './bits';
import type { BoardProject } from '@/lib/launchpad/board';
import s from './portal.module.css';
import b from './board.module.css';

/**
 * The Launchpad board: every project is a frame on the canvas and every app in it a card showing where it comes from,
 * its address and whether it is live. A card opens the app's panel beside the board.
 */
export function Board({ projects, activeRef = null, linkHosts = true, children }: { projects: BoardProject[]; activeRef?: string | null; linkHosts?: boolean; children?: ReactNode }) {
  return (
    <div className={`${b.canvas} ${activeRef ? b.canvasBehind : ''}`}>
      {projects.map((proj) => (
        <section key={proj.id} className={b.group} aria-label={`Project ${proj.name}`}>
          <h2 className={b.groupName}><Icon name="layers" size={13} />{proj.name}</h2>
          <div className={b.cards}>
            {proj.apps.map((a) => (
              <Link key={a.ref} href={`/panel/launchpad/apps/${a.ref}`} className={`${b.card} ${activeRef === a.ref ? b.cardActive : ''}`} aria-current={activeRef === a.ref ? 'true' : undefined}>
                <span className={b.cardTop}>
                  <span className={s.mark} aria-hidden="true">{appMark(a.name)}</span>
                  <span className={b.cardName}><strong>{a.name}</strong><small>{a.repo ? <><Icon name="branch" size={12} />{a.repo}</> : a.uploaded ? <><Icon name="file" size={12} />Uploaded files{a.framework ? ` · ${a.framework}` : ''}</> : a.framework ?? 'App'}</small></span>
                </span>
                {a.host && <span className={b.cardHost} title={linkHosts ? a.host : undefined}><Icon name="globe" size={12} />{a.host}</span>}
                <span className={b.cardFoot}>
                  <LpStatus status={a.status} />
                  <small>{a.deployedAt ? ago(a.deployedAt) : 'not live yet'}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {children}
    </div>
  );
}
