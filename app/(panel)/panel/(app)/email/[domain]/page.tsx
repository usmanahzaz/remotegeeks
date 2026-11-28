import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DnsStatus, EmailAdminButton, Mailboxes, SeatsControl } from '@/components/email/manage';
import { Notice } from '@/components/panel/forms';
import { StatusPill } from '@/components/panel/StatusPill';
import { PageHead, Section, formatDate } from '@/components/panel/ui';
import { checkDns } from '@/lib/email/actions';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEmailProvider } from '@/lib/suppliers';
import s from '@/components/domains/domains.module.css';

export async function generateMetadata({ params }: { params: Promise<{ domain: string }> }) {
  return { title: `Email · ${decodeURIComponent((await params).domain)}` };
}

export default async function EmailServicePage({ params }: { params: Promise<{ domain: string }> }) {
  const domain = decodeURIComponent((await params).domain).toLowerCase();
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: 'email' }, domain: { equals: domain }, organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 1, overrideAccess: true });
  const svc = docs[0];
  if (!svc) notFound();
  const plan = typeof svc.emailPlan === 'object' ? svc.emailPlan : null;
  const provider = await getEmailProvider(payload);
  const canManage = role === 'owner' || role === 'developer';
  const canBill = role === 'owner' || role === 'billing';

  let mailboxes = null;
  if (provider?.manageMailboxes && svc.supplierOrderId) mailboxes = await provider.listMailboxes(svc.supplierOrderId, domain).catch(() => null);
  const dns = await checkDns(domain);
  const seats = svc.quantity ?? 1;
  const unit = svc.interval === 'year' ? (plan?.priceYearly ?? null) : (plan?.priceMonthly ?? null);

  return (
    <>
      <div className="enter"><Link href="/panel/email" className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← Premium Email</Link></div>
      <PageHead
        title={domain}
        lead={<>{plan?.name ?? 'Premium Email'} · {svc.cancelAtPeriodEnd ? 'ends' : 'renews'} {formatDate(svc.currentPeriodEnd)}</>}
        action={<span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><StatusPill status={svc.status} /><a href={provider?.webmailUrl(domain) ?? 'https://app.titan.email/'} target="_blank" rel="noopener noreferrer" className="btn btn--light btn--sm">Open webmail</a><Link href={`/panel/support/new?service=${svc.id}`} className="btn btn--light btn--sm">Get help</Link></span>}
      />
      {!dns.error && !dns.ready && <Notice tone="info">One step left: add the DNS records below so email can reach your inboxes.</Notice>}
      {!canManage && <Notice tone="info">You have view access. Owners and developers manage mailboxes.</Notice>}

      <Section title="Plan" delay={60}>
        <SeatsControl domain={domain} seats={seats} min={plan?.minMailboxes ?? 1} used={mailboxes ? mailboxes.length : null} unit={unit} period={svc.interval === 'year' ? 'year' : 'month'} canChange={canBill} />
      </Section>

      <Section title="Mailboxes" delay={110}>
        {mailboxes ? (
          <Mailboxes domain={domain} mailboxes={mailboxes} seats={seats} canManage={canManage} />
        ) : (
          <div style={{ padding: 20, display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 520 }}>Create, rename and remove mailboxes in the Titan admin panel — we’ll sign you in. Your plan includes {seats} mailbox{seats > 1 ? 'es' : ''}.</span>
            {canManage && <EmailAdminButton domain={domain} />}
          </div>
        )}
      </Section>

      <Section title="DNS for email" delay={160}>
        <DnsStatus domain={domain} {...dns} />
      </Section>

      <Section title="Set up on your devices" delay={210}>
        <div className={s.facts} style={{ padding: 20 }}>
          <div className={`card ${s.fact}`}><span>Webmail</span><strong>app.titan.email</strong><span>Sign in with the full email address</span></div>
          <div className={`card ${s.fact}`}><span>Phone</span><strong>Titan app</strong><span>iPhone and Android</span></div>
          <div className={`card ${s.fact}`}><span>Outlook / Apple Mail</span><strong>imap.titan.email</strong><span>IMAP 993 (SSL) · SMTP smtp.titan.email 465 (SSL)</span></div>
        </div>
      </Section>
    </>
  );
}
