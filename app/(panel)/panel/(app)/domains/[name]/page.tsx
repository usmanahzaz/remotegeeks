import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { AuthCode, DnsRecords, NameserversForm, SettingSwitch } from '@/components/domains/manage';
import { CloudflarePanel } from '@/components/domains/cloudflare';
import { Notice } from '@/components/panel/forms';
import { RenewNow } from '@/components/panel/PayButtons';
import { tldOf } from '@/lib/domains/names';
import { StatusPill } from '@/components/panel/StatusPill';
import { PageHead, Section, formatDate, relativeDays } from '@/components/panel/ui';
import { listDnsRecords } from '@/lib/domains/actions';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import s from '@/components/domains/domains.module.css';

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }) {
  return { title: decodeURIComponent((await params).name) };
}

export default async function DomainPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name).toLowerCase();
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: name }, organisation: { equals: organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const d = docs[0];
  if (!d) notFound();

  const settings = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
  const hasDefaultDns = (settings.defaultNameservers ?? []).length >= 2;
  const manageable = d.status === 'active' && !!d.supplierOrderId;
  const canManage = role === 'owner' || role === 'developer';
  const canBill = role === 'owner' || role === 'billing';
  const dns = manageable && (d.dnsMode === 'supplier' || d.dnsMode === 'cloudflare') ? await listDnsRecords(name) : null;
  const { docs: cfConnections } = await payload.find({ collection: 'cloudflare-connections', where: { organisation: { equals: organisation.id } }, limit: 20, depth: 0, overrideAccess: true });
  const ns = (d.nameservers ?? []).map((n) => n.host);
  const { docs: tldDocs } = await payload.find({ collection: 'tlds', where: { extension: { equals: tldOf(name) } }, limit: 1, depth: 0, overrideAccess: true });
  const renewPrice = tldDocs[0]?.priceRenew ?? null;
  const { docs: mail } = await payload.find({ collection: 'services', where: { product: { equals: 'email' }, domain: { equals: name }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 0, overrideAccess: true });

  return (
    <>
      <div className="enter"><Link href="/panel/domains" className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← All domains</Link></div>
      <PageHead title={d.name} action={<span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><StatusPill status={d.status} />{d.service && <Link href={`/panel/support/new?service=${typeof d.service === 'object' ? d.service.id : d.service}`} className="btn btn--light btn--sm">Get help</Link>}</span>} />
      {d.status === 'pending_transfer' && <Notice tone="info">The transfer is in progress. If the registry emails you to approve it, please do — most transfers finish within 5–7 days.</Notice>}
      {d.status === 'expired' && <Notice tone="error">This domain has expired. Contact support to restore it before it’s released.</Notice>}
      {!canManage && <Notice tone="info">You have view access. Owners and developers can change settings.</Notice>}

      <div className={`reveal-stagger is-visible ${s.facts}`}>
        <div className={`card ${s.fact}`}><span>{d.autoRenew ? 'Renews' : 'Expires'}</span><strong>{d.expiresAt ? formatDate(d.expiresAt) : 'Pending'}</strong>{d.expiresAt && <span>{relativeDays(d.expiresAt)}</span>}</div>
        <div className={`card ${s.fact}`}><span>DNS</span><strong>{d.dnsMode === 'supplier' ? 'RemoteGeeks DNS' : d.dnsMode === 'cloudflare' ? 'Cloudflare' : 'Custom nameservers'}</strong><span>{ns.slice(0, 2).join(', ') || '—'}</span></div>
        <div className={`card ${s.fact}`}><span>Protection</span><strong>{d.locked ? 'Locked' : 'Unlocked'}</strong><span>{d.privacy ? 'WHOIS privacy on' : 'WHOIS privacy off'}</span></div>
      </div>

      <Section title="Settings" delay={90}>
        <SettingSwitch domain={name} setting="autoRenew" title="Auto-renew" text="Renew automatically each year with your saved card so you never lose the domain." value={!!d.autoRenew} disabled={!canBill} />
        <SettingSwitch domain={name} setting="locked" title="Transfer lock" text="Stops anyone moving the domain to another registrar. Keep it on unless you’re transferring away." value={!!d.locked} disabled={!canManage || !manageable} />
        <SettingSwitch domain={name} setting="privacy" title="WHOIS privacy" text="Hides your name, email and address from public WHOIS lookups." value={!!d.privacy} disabled={!canManage || !manageable} />
      </Section>

      {canBill && renewPrice != null && (d.status === 'active' || d.status === 'expired') && (
        <Section title="Renew" delay={120}>
          <RenewNow domain={name} renewPrice={renewPrice} maxYears={tldDocs[0]?.maxYears ?? 10} />
        </Section>
      )}

      <Section title="Nameservers" delay={140}>
        {manageable ? <NameserversForm domain={name} current={ns} mode={d.dnsMode ?? 'custom'} hasDefaultDns={hasDefaultDns} disabled={!canManage} /> : <div style={{ padding: 20, fontSize: 14, color: 'var(--muted)' }}>Available once the domain is active.</div>}
      </Section>

      {manageable && (
        <Section title="Cloudflare" delay={160}>
          <CloudflarePanel domain={name} dnsMode={d.dnsMode ?? 'custom'} status={d.cloudflare?.status} nameservers={(d.cloudflare?.nameservers as string[] | null) ?? ns} connections={cfConnections.map((c) => ({ id: c.id, name: c.accountName }))} canManage={canManage} />
        </Section>
      )}

      {dns && (
        <Section title={d.dnsMode === 'cloudflare' ? 'DNS records (Cloudflare)' : 'DNS records'} delay={180}>
          {dns.error ? <div style={{ padding: 20, fontSize: 14, color: 'var(--muted)' }}><Icon name="shield" size={14} /> {dns.error}</div> : <DnsRecords domain={name} records={dns.records ?? []} disabled={!canManage} cloudflare={dns.where === 'cloudflare'} />}
        </Section>
      )}

      {manageable && (
        <Section title="Email" delay={200}>
          <div style={{ padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, color: 'var(--muted)' }}>{mail[0] ? `Premium Email is active with ${mail[0].quantity ?? 1} mailbox${(mail[0].quantity ?? 1) > 1 ? 'es' : ''}.` : `Get professional addresses like you@${name}.`}</span>
            <Link href={mail[0] ? `/panel/email/${name}` : `/panel/email/new?domain=${name}`} className="btn btn--light btn--sm">{mail[0] ? 'Manage email' : 'Add Premium Email'}</Link>
          </div>
        </Section>
      )}

      {manageable && (
        <Section title="Transfer away" delay={220}>
          <AuthCode domain={name} disabled={role !== 'owner'} />
        </Section>
      )}
    </>
  );
}
