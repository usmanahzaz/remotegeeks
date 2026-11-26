'use client';

import { useState } from 'react';
import type { cloudHosting as CloudContent } from '@/content/cloud-hosting';
import s from './hosting.module.css';

/** Project architecture mock: pick a service node to inspect its latest deployment. */
export function ServiceCanvas({ canvas: c }: { canvas: typeof CloudContent.canvas }) {
  const [sel, setSel] = useState(0);
  const cur = c.services[sel];

  return (
    <div className={`window ${s.canvas}`}>
      <div className={s.canvasBar}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/mark-dark.png" alt="" />
        <span>{c.workspace}</span>
        <span>/</span>
        <b>{c.project}</b>
        <span className={`hide-sm ${s.canvasTabs}`}>
          {c.tabs.map((t) => <span key={t}>{t}</span>)}
        </span>
        <span className={s.newService}>{c.newService}</span>
      </div>
      <div className={s.canvasBody}>
        <div className={s.nodesArea}>
          <div className={s.nodes}>
            {c.services.map((n, i) => {
              const on = i === sel;
              return (
                <button
                  key={n.name}
                  type="button"
                  className={`${s.node} ${on ? s.nodeOn : ''}`}
                  aria-pressed={on}
                  onClick={() => setSel(i)}
                >
                  <span className={s.nodeName}><span className={s.monoTile}>{n.mono}</span>{n.name}</span>
                  <span className={s.mono12}>{n.sub}</span>
                  <span className={`${s.nodeStatus} ${n.status === 'Building' ? s.building : ''}`}><i />{n.status}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className={s.inspector} aria-live="polite">
          <div key={`h-${sel}`} className={`fade-in ${s.inspectorHead}`}>
            <b>{cur.name}</b>
            <span className={s.mono12}>{cur.url}</span>
          </div>
          <div className={s.inspectorTabs}>
            {c.panelTabs.map((t) => <span key={t}>{t}</span>)}
          </div>
          <div key={`d-${sel}`} className={`fade-in ${s.deploys}`}>
            <div className={`${s.deploy} ${s.deployActive}`}>
              <span className={s.deployTop}><b>{cur.commit}</b><span className={s.green}>{c.activeLabel}</span></span>
              <span className={s.mono12}>{c.branch} · {cur.sha} {c.activeMeta}</span>
            </div>
            <div className={s.deploy}>
              <span className={s.deployTop}><b>{c.previous.commit}</b><span className="muted">{c.previous.status}</span></span>
              <span className={s.mono12}>{c.previous.meta}</span>
            </div>
            <div className={s.deployLog}>
              <span style={{ color: 'var(--faint)' }}>{c.logsLabel}</span>
              <span>→ {cur.log1}</span>
              <span>→ {cur.log2}</span>
              <span style={{ color: 'var(--green-light)' }}>{c.healthy}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
