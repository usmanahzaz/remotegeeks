import { EmptyState, PageHead, Section, SoonNote } from '@/components/panel/ui';
import { requirePanel } from '@/lib/panel/session';

export const metadata = { title: 'Support' };

export default async function SupportPage() {
  await requirePanel();
  return (
    <>
      <PageHead title="Support" lead="Real people, ready to help with your domains, email and billing." action={<SoonNote>Tickets open shortly</SoonNote>} />
      <Section title="Your tickets" delay={60}>
        <EmptyState icon="headset" title="No tickets" text="When you open a ticket, the whole conversation lives here and we email you each time we reply. Until tickets open, use the contact form and we'll get back to you.">
          <a href={`${process.env.NEXT_PUBLIC_SERVER_URL ?? ""}/contact`} className="btn btn--light btn--sm">Contact us</a>
        </EmptyState>
      </Section>
    </>
  );
}
