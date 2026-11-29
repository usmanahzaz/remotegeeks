import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Mailboxes, SeatsControl } from '@/components/email/manage';
import { DnsSetupPanel, SetupTracker } from '@/components/email/setup';
import { Notice } from '@/components/panel/forms';
import { StatusPill } from '@/components/panel/StatusPill';
import { Section, Skel, formatDate } from '@/components/panel/ui';
import { loadEmailSetup } from '@/lib/email/actions';
import { GENERIC_GUIDE, PROVIDERS } from '@/lib/email/dns-provider';
import { formatUsd } from '@/lib/pricing/rules';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEmailProvider } from '@/lib/suppliers';
import x from '@/components/email/setup.module.css';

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
  const seats = svc.quantity ?? 1;
  const yearly = svc.interval === 'year';
  const unit = yearly ? (plan?.priceYearly ?? null) : (plan?.priceMonthly ?? null);
  const provisioned = !!svc.supplierOrderId && svc.status === 'active';

  return (
    <>
      <div className="enter"><Link href="/panel/email" className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← Premium Email</Link></div>

      {/* ---------- Overview ---------- */}
      <section className="card enter" style={{ borderRadius: 18 }}>
        <div className={x.overview}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h1 style={{ font: '500 clamp(26px, 3vw, 34px)/1.1 var(--font-display)', letterSpacing: '-0.035em', margin: 0 }}>{domain}</h1>
              <StatusPill status={svc.status} />
            </div>
            <div className={x.facts}>
              <div className={x.fact}><span>Plan</span><strong>{plan?.name ?? 'Premium Email'}</strong></div>
              <div className={x.fact}><span>Mailboxes</span><strong>{mailboxes ? `${mailboxes.length} of ${seats}` : seats}</strong></div>
              <div className={x.fact}><span>{yearly ? 'Yearly price' : 'Monthly price'}</span><strong>{unit != null ? formatUsd(unit * seats) : '—'}</strong></div>
              <div className={x.fact}><span>{svc.cancelAtPeriodEnd ? 'Ends' : 'Renews'}</span><strong>{formatDate(svc.currentPeriodEnd)}</strong></div>
            </div>
          </div>
          <div className={x.overviewActions}>
            <a href={`/webmail?domain=${encodeURIComponent(domain)}`} target="_blank" rel="noopener" className="btn btn--dark btn--sm">Open webmail</a>
            {canManage && <Link href={`/panel/email/${domain}/mailboxes`} className="btn btn--light btn--sm">Manage mailboxes</Link>}
            {canBill && <a href="#plan" className="btn btn--light btn--sm">Add mailbox</a>}
          </div>
        </div>
      </section>

      {!canManage && <Notice tone="info">You have view access. Owners and developers can change DNS and manage mailboxes.</Notice>}
      <Suspense fallback={<SetupSkeleton />}>
        <SetupSections domain={domain} provisioned={provisioned} canManage={canManage} checkedAt={svc.emailSetup?.checkedAt ?? null} />
      </Suspense>

      {/* ---------- Mailboxes ---------- */}
      <div id="plan" />
      <Section title="Mailboxes" delay={140}>
        <SeatsControl domain={domain} seats={seats} min={plan?.minMailboxes ?? 1} used={mailboxes ? mailboxes.length : null} unit={unit} period={yearly ? 'year' : 'month'} canChange={canBill} />
        {mailboxes ? (
          <Mailboxes domain={domain} mailboxes={mailboxes} seats={seats} canManage={canManage} />
        ) : (
          <div style={{ padding: '0 20px 20px', display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 560 }}>Create addresses (like you@ or sales@), reset passwords and remove mailboxes in Manage mailboxes. Your plan includes {seats} mailbox{seats > 1 ? 'es' : ''}.</span>
            {canManage && <Link href={`/panel/email/${domain}/mailboxes`} className="btn btn--dark btn--sm">Manage mailboxes</Link>}
          </div>
        )}
      </Section>

      {/* ---------- Settings ---------- */}
      <Section title="Email settings" delay={180}>
        <div className={x.settings}>
          <div className={x.setCard}>
            <h4>Incoming mail (IMAP)</h4>
            <div className={x.setRow}><span>Server</span><code>imap.titan.email</code></div>
            <div className={x.setRow}><span>Port</span><code>993</code></div>
            <div className={x.setRow}><span>Security</span><code>SSL/TLS</code></div>
            <div className={x.setRow}><span>Username</span><span>your full email address</span></div>
          </div>
          <div className={x.setCard}>
            <h4>Outgoing mail (SMTP)</h4>
            <div className={x.setRow}><span>Server</span><code>smtp.titan.email</code></div>
            <div className={x.setRow}><span>Port</span><code>465</code> <span>(or 587 STARTTLS)</span></div>
            <div className={x.setRow}><span>Security</span><code>SSL/TLS</code></div>
            <div className={x.setRow}><span>Authentication</span><span>same email and password</span></div>
          </div>
          <div className={x.setCard}>
            <h4>Phone</h4>
            <ol><li>Install the free “Titan Mail” app (iPhone or Android), or use your phone’s Mail app with the settings here.</li><li>Sign in with your full email address and mailbox password.</li></ol>
          </div>
          <div className={x.setCard}>
            <h4>Outlook</h4>
            <ol><li>File → Add account → enter your email address.</li><li>Choose “Advanced” → IMAP, then use the servers and ports shown here.</li></ol>
          </div>
          <div className={x.setCard}>
            <h4>Apple Mail</h4>
            <ol><li>Mail → Add Account → Other Mail Account.</li><li>Enter your email and password; if asked, use the IMAP and SMTP servers above.</li></ol>
          </div>
          <div className={x.setCard}>
            <h4>Need a hand?</h4>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>We’ll set it up with you.</span>
            <Link href={`/panel/support/new?service=${svc.id}`} className="btn btn--light btn--sm" style={{ alignSelf: 'flex-start' }}>Get help</Link>
          </div>
        </div>
      </Section>
    </>
  );
}

/** DNS detection + verification (streams in; uses the saved result when there is one). */
async function SetupSections({ domain, provisioned, canManage, checkedAt }: { domain: string; provisioned: boolean; canManage: boolean; checkedAt: string | null }) {
  const setup = await loadEmailSetup(domain);
  const ready = setup.stage === 'ready';
  const known = PROVIDERS.find((p) => p.key === setup.detection.provider?.key);
  const guide = known?.guide ?? GENERIC_GUIDE;
  return (
    <>
      {!ready && (
        <div className={`enter ${x.hero}`} style={{ ['--delay' as string]: '40ms' }}>
          <h2>Let’s connect your email domain</h2>
          <p>{provisioned ? 'Your mailbox is ready. Complete your DNS configuration to start receiving and sending emails.' : 'We’re creating your mailbox now — this usually takes a minute or two.'}</p>
        </div>
      )}

      {/* ---------- Setup progress ---------- */}
      <Section title="Email setup" delay={60}>
        <SetupTracker provisioned={provisioned} detected={setup.detection.nameservers.length > 0 || setup.detection.hosting !== 'unknown'} stage={setup.stage} />
      </Section>

      {/* ---------- DNS ---------- */}
      <Section title="DNS for email" delay={100}>
        <DnsSetupPanel
          domain={domain}
          detection={setup.detection}
          checks={setup.result?.checks ?? []}
          otherMx={setup.result?.otherMx ?? []}
          checkedAt={checkedAt ?? setup.result?.checkedAt}
          canManage={canManage}
          guide={guide}
          error={setup.error}
        />
      </Section>

    </>
  );
}

function SetupSkeleton() {
  return (
    <Section title="Email setup">
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Skel w="40%" h={18} />
        <Skel h={60} r={14} />
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>Checking your domain’s DNS…</span>
      </div>
    </Section>
  );
}
