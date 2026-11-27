import { Skel } from '@/components/panel/ui';
import s from '@/components/panel/panel.module.css';

/** Shown while any portal page loads: the same shapes as the page, shimmering. */
export default function Loading() {
  return (
    <div className={s.loadingFade} style={{ display: 'flex', flexDirection: 'column', gap: 28 }} aria-busy="true" aria-label="Loading">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Skel w={280} h={34} />
        <Skel w={220} h={14} />
      </div>
      <div className={`card ${s.panelCard}`}>
        <div className={s.cardHead}><Skel w={120} h={14} /></div>
        {[0, 1, 2].map((i) => (
          <div key={i} className={s.skelRow}>
            <Skel w={40} h={40} r={10} />
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}><Skel w="40%" h={14} /><Skel w="25%" h={12} /></span>
            <Skel w={72} h={24} r={999} />
          </div>
        ))}
      </div>
      <div className={s.tiles}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={`card ${s.skelCard}`}><Skel w={32} h={32} r={9} /><Skel w={48} h={28} /><Skel w="60%" h={12} /></div>
        ))}
      </div>
    </div>
  );
}
