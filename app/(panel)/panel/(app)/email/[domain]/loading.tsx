import { Section, Skel } from '@/components/panel/ui';

/** Shown instantly when opening an email service, while its page loads. */
export default function Loading() {
  return (
    <>
      <div><Skel w={120} h={14} /></div>
      <section className="card" style={{ borderRadius: 18, padding: '22px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Skel w="38%" h={30} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
          {[0, 1, 2, 3].map((i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><Skel w="50%" h={11} /><Skel w="70%" h={16} /></div>)}
        </div>
      </section>
      <Section title="Email setup"><div style={{ padding: 20 }}><Skel h={40} r={12} /></div></Section>
      <Section title="DNS for email"><div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}><Skel h={90} r={14} /><Skel h={160} r={14} /></div></Section>
    </>
  );
}
