'use client';

import { useState } from 'react';
import type { home as HomeContent } from '@/content/home';
import { Icon } from '@/components/Icon';
import { Segmented } from '@/components/interactive';
import s from './home.module.css';

type View = 'cloud' | 'web';

/** Product preview window in the hero: switches between a cloud project and a hosted website. */
export function HeroDashboard({ dashboard: d }: { dashboard: typeof HomeContent.dashboard }) {
  const [view, setView] = useState<View>('cloud');

  return (
    <div className={`window ${s.dash}`}>
      <div className={s.dashBar}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/mark-dark.png" alt="" width={16} height={16} />
        <span>RemoteGeeks</span>
        <span>/</span>
        <span key={view} className={`fade-in ${s.dashCrumb}`}>{view === 'cloud' ? 'production' : d.website.domain}</span>
        <div style={{ marginLeft: 'auto' }}>
          <Segmented
            size="sm"
            label="Dashboard view"
            value={view}
            onChange={setView}
            options={[{ value: 'cloud', label: 'Cloud project' }, { value: 'web', label: 'Website' }]}
          />
        </div>
      </div>

      {view === 'cloud' ? (
        <div key="cloud" className={`fade-in ${s.dashCloud}`}>
          <div className={s.services}>
            {d.services.map((svc) => (
              <div key={svc.name} className={s.service}>
                <span className={s.serviceMain}>
                  <span className={`${s.status} ${svc.live ? 'live' : ''}`} style={{ background: svc.live ? 'var(--green)' : 'var(--amber)' }} />
                  <span className={s.serviceText}>
                    <span className={s.serviceName}>{svc.name}</span>
                    <span className={s.serviceMeta}>{svc.meta}</span>
                  </span>
                </span>
                <span className={s.serviceStatus}>{svc.status}</span>
              </div>
            ))}
          </div>
          <div className={s.metrics}>
            <div className={s.metricsHead}>
              <span>Requests · storefront</span>
              <small>Last 24 hours</small>
            </div>
            <div className={s.bars}>
              {d.bars.map((h, i) => (
                <div
                  key={i}
                  className={`bar ${s.barItem}`}
                  style={{
                    height: `${h}%`,
                    animationDelay: `${i * 30}ms`,
                    background: i < 17 ? 'var(--peach)' : i === 17 ? 'var(--accent)' : 'var(--line-2)',
                  }}
                />
              ))}
            </div>
            <div className={s.log}>
              {d.log.map((l) => (
                <span key={l.time}>
                  <span style={{ color: 'var(--faint)' }}>{l.time}</span>{'  '}
                  <span style={{ color: l.tag === 'live' ? 'var(--green-light)' : 'var(--peach)' }}>{l.tag.padEnd(6, ' ')}</span>{'  '}
                  {l.text}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div key="web" className={`fade-in ${s.dashWeb}`}>
          <div className={s.site}>
            <span className={s.siteText}>
              <span className={s.siteDomain}>{d.website.domain}</span>
              <small>{d.website.meta}</small>
            </span>
            <span style={{ display: 'flex', gap: 8 }}>
              <span className={s.tag} style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>Online</span>
              <span className={s.tag} style={{ background: 'var(--ink)', color: '#fff' }}>Open cPanel</span>
            </span>
          </div>
          <div className={s.stats}>
            {d.website.stats.map((st) => (
              <div key={st.label} className={s.stat}>
                <small>{st.label}</small>
                <strong>{st.value}</strong>
                <small>{st.sub}</small>
              </div>
            ))}
          </div>
          <div className={s.tools}>
            {d.website.tools.map((t) => (
              <span key={t.label} className={s.tool}>
                <Icon name={t.icon} stroke="var(--ink)" />
                {t.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
