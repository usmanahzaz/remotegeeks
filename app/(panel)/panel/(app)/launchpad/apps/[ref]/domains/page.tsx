import { Section } from '@/components/panel/ui';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { DomainsPanel, type DomainView } from '@/components/launchpad/DomainsPanel';
import { ago } from '@/components/launchpad/bits';
import { getPayloadClient } from '@/lib/panel/session';
import { loadApp } from '@/lib/launchpad/load';
import { canAutoConfigure, checkAppDomain, instructionsFor } from '@/lib/launchpad/domains';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { providerName } from '@/lib/launchpad/provider';

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export default async function AppDomains({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, customer, canManage, organisation } = await loadApp(ref);
  const payload = await getPayloadClient();
  const appDoc = await payload.findByID({ collection: 'launchpad-apps', id: app.id, depth: 0, overrideAccess: true });
  const { docs } = await payload.find({ collection: 'launchpad-app-domains', where: { app: { equals: app.id } }, sort: 'createdAt', limit: 20, depth: 1, user: customer, overrideAccess: false });
  // Refresh anything still waiting (cheap DNS-over-HTTPS lookups), so the page shows the latest state
  const fresh = await Promise.all(docs.map(async (d) => (d.dnsStatus !== 'ok' || d.sslStatus === 'pending') && (!d.lastCheckedAt || Date.now() - new Date(d.lastCheckedAt).getTime() > 15_000)
    ? checkAppDomain({ ...d, domain: d.domain ? idOf(d.domain) : null }, appDoc).catch(() => d) : d));
  const ent = await getEntitlements(organisation.id);
  const views: DomainView[] = await Promise.all(fresh.map(async (d) => {
    const zone = typeof d.domain === 'object' && d.domain ? d.domain.name : null;
    return {
      id: d.id,
      hostname: d.hostname,
      dnsStatus: d.dnsStatus ?? 'pending',
      sslStatus: d.sslStatus ?? 'pending',
      verified: !!d.verifiedAt,
      checkedAgo: ago(d.lastCheckedAt),
      instructions: instructionsFor(d, app, zone),
      canAuto: await canAutoConfigure({ ...d, domain: d.domain ? idOf(d.domain) : null }),
      disabledReason: d.disabledReason,
      lastCheck: (d.lastCheck as DomainView['lastCheck']) ?? null,
    };
  }));
  return (
    <Section title="Domains">
      <AutoRefresh active={views.some((v) => !v.verified || v.sslStatus === 'pending')} every={8000} />
      <DomainsPanel
        appRef={ref}
        defaultHost={app.network?.defaultHost ?? ''}
        domains={views}
        canManage={canManage}
        allowed={ent.customDomains}
        providerNote={providerName() === 'mock' ? 'Preview mode: DNS checks are simulated (a new domain “connects” after about 20 seconds) and no real DNS records are changed.' : undefined}
      />
    </Section>
  );
}
