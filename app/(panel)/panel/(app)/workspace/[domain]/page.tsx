import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { SeatsControl } from '@/components/email/manage';
import { DnsSetupPanel, SetupTracker } from '@/components/email/setup';
import { GoogleVerificationForm } from '@/components/workspace/portal';
import { Notice } from '@/components/panel/forms';
import { StatusPill } from '@/components/panel/StatusPill';
import { Section, Skel, formatDate } from '@/components/panel/ui';
import { loadEmailSetup } from '@/lib/email/actions';
import { GENERIC_GUIDE, PROVIDERS } from '@/lib/email/dns-provider';
import { workspaceStatus } from '@/lib/workspace/actions';
import { formatUsd } from '@/lib/pricing/rules';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import x from '@/components/email/setup.module.css';

export async function generateMetadata({ params }: { params: Promise<{ domain: string }> }) {
  return { title: `Google Workspace · ${decodeURIComponent((await params).domain)}` };
}

export default async function WorkspaceServicePage({ params }: { params: Promise<{ domain: string }> }) {
  const domain = decodeURIComponent((await params).domain).toLowerCase();
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: 'workspace' }, domain: { equals: domain }, organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 1, overrideAccess: true });
  const svc = docs[0];
  if (!svc) notFound();
  const plan = typeof svc.emailPlan === 'object' ? svc.emailPlan : null;
  const canManage = role === 'owner' || role === 'developer';
  const canBill = role === 'owner' || role === 'billing';
  const yearly = svc.interval === 'year';
  const unit = yearly ? (plan?.priceYearly ?? null) : (plan?.priceMonthly ?? null);
  const status = await workspaceStatus(domain);
  const seats = status.seats || svc.quantity || 1;
  const provisioned = !!svc.supplierOrderId && svc.status === 'active';
  const admin = (await payload.find({ collection: 'order-items', where: { service: { equals: svc.id }, kind: { equals: 'workspace_new' } }, limit: 1, depth: 0, overrideAccess: true })).docs[0];
  const adminEmail = (admin?.details as { admin?: { email?: string; alternateEmail?: string } } | null)?.admin;

  return (
    <>
      <div className="enter"><Link href="/panel/workspace" className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← Google Workspace</Link></div>

      <section className="card enter" style={{ borderRadius: 18 }}>
        <div className={x.overview}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h1 style={{ font: '500 clamp(26px, 3vw, 34px)/1.1 var(--font-display)', letterSpacing: '-0.035em', margin: 0 }}>{domain}</h1>
              <StatusPill status={svc.status} />
            </div>
            <div className={x.facts}>
              <div className={x.fact}><span>Plan</span><strong>{plan?.name ?? 'Google Workspace'}</strong></div>
              <div className={x.fact}><span>Users</span><strong>{status.usedAccounts != null ? `${status.usedAccounts} of ${seats} created` : `${seats} purchased`}</strong></div>
              <div className={x.fact}><span>{yearly ? 'Yearly price' : 'Monthly price'}</span><strong>{unit != null ? formatUsd(unit * seats) : '—'}</strong></div>
              <div className={x.fact}><span>{svc.cancelAtPeriodEnd ? 'Ends' : 'Renews'}</span><strong>{formatDate(status.expiresAt ?? svc.currentPeriodEnd)}</strong></div>
            </div>
          </div>
          <div className={x.overviewActions}>
            <a href="https://admin.google.com/" target="_blank" rel="noopener noreferrer" className="btn btn--dark btn--sm">Open Google Admin</a>
            <a href="https://mail.google.com/" target="_blank" rel="noopener noreferrer" className="btn btn--light btn--sm">Open Gmail</a>
            {canBill && <a href="#users" className="btn btn--light btn--sm">Add users</a>}
          </div>
        </div>
      </section>

      {!provisioned && <Notice tone="info">We’re setting up Google Workspace for {domain} — usually a few minutes. This page updates when it’s ready.</Notice>}

      <Section title="Getting started" delay={40}>
        <ol className={x.guide} style={{ margin: 20 }}>
          <li><b>Sign in to Google Admin</b> at admin.google.com{adminEmail?.email ? <> with <code>{adminEmail.email}</code></> : ''}. Google sends the first sign-in details to {adminEmail?.alternateEmail ? <code>{adminEmail.alternateEmail}</code> : 'your backup email'}.</li>
          <li><b>Verify your domain.</b> Google Admin asks you to add a TXT record that proves you own {domain}. If your DNS is with us, paste it below and we add it.</li>
          <li><b>Create your users</b> in Google Admin → Directory → Users. You have {seats} user{seats > 1 ? 's' : ''}; add more below.</li>
          <li><b>Switch on Gmail delivery</b> with the DNS records below, then press “Scan DNS again”.</li>
        </ol>
      </Section>

      <Suspense fallback={<Section title="Email setup"><div style={{ padding: 20 }}><Skel h={60} r={14} /></div></Section>}>
        <DnsSections domain={domain} provisioned={provisioned} canManage={canManage} checkedAt={svc.emailSetup?.checkedAt ?? null} />
      </Suspense>

      <div id="users" />
      <Section title="Users and billing" delay={140}>
        <SeatsControl product="workspace" domain={domain} seats={seats} min={plan?.minMailboxes ?? 1} used={status.usedAccounts} unit={unit} period={yearly ? 'year' : 'month'} canChange={canBill} />
        <div style={{ padding: '0 20px 20px', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)', flex: '1 1 320px' }}>
            “Users” are what you pay for; people are created in Google Admin. {yearly ? 'Annual plans can add users but not remove them until renewal.' : 'Monthly plans can add or remove users.'}
          </span>
          <Link href="/panel/billing" className="btn btn--light btn--sm">Invoices and payment</Link>
          {canBill && <Link href={`/panel/support/new?service=${svc.id}&subject=${encodeURIComponent(`Cancel Google Workspace for ${domain}`)}`} className="btn btn--light btn--sm">Request cancellation</Link>}
        </div>
      </Section>
    </>
  );
}

async function DnsSections({ domain, provisioned, canManage, checkedAt }: { domain: string; provisioned: boolean; canManage: boolean; checkedAt: string | null }) {
  const setup = await loadEmailSetup(domain, 'workspace');
  const known = PROVIDERS.find((p) => p.key === setup.detection.provider?.key);
  return (
    <>
      <Section title="Setup progress" delay={60}>
        <SetupTracker provisioned={provisioned} detected={setup.detection.nameservers.length > 0 || setup.detection.hosting !== 'unknown'} stage={setup.stage} />
      </Section>
      {setup.detection.canConfigure && canManage && (
        <Section title="Verify your domain with Google" delay={80}>
          <div style={{ padding: 20 }}><GoogleVerificationForm domain={domain} /></div>
        </Section>
      )}
      <Section title="DNS for Gmail" delay={100}>
        <DnsSetupPanel product="workspace" domain={domain} detection={setup.detection} checks={setup.result?.checks ?? []} otherMx={setup.result?.otherMx ?? []} checkedAt={checkedAt ?? setup.result?.checkedAt} canManage={canManage} guide={known?.guide ?? GENERIC_GUIDE} error={setup.error} />
      </Section>
    </>
  );
}
