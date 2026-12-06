import { OrganisationForm, PasswordForm, ProfileForm } from '@/components/panel/forms';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { CloudflareConnections, CloudflareTokenForm } from '@/components/domains/cloudflare';
import { SecuritySettings } from '@/components/panel/TwoFactor';
import { loadTwoFactor } from '@/lib/auth/two-factor-server';
import { listPasskeys } from '@/lib/auth/passkeys';
import { PasskeySettings } from '@/components/panel/Passkeys';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Account Settings' };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function SettingsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  const a = organisation.billingAddress ?? {};
  const payload = await getPayloadClient();
  const { docs: cf } = await payload.find({ collection: 'cloudflare-connections', where: { organisation: { equals: organisation.id } }, limit: 20, depth: 0, overrideAccess: true });
  const cfUsage = await Promise.all(cf.map((c) => payload.count({ collection: 'domains', where: { 'cloudflare.connection': { equals: c.id }, dnsMode: { equals: 'cloudflare' } }, overrideAccess: true }).then((r) => r.totalDocs)));
  const canConnect = role === 'owner' || role === 'developer';
  const twoStep = await loadTwoFactor(payload, customer.id);
  const recoveryLeft = twoStep?.state.recovery?.length ?? 0;
  const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : undefined);
  const passkeys = (await listPasskeys(payload, customer.id)).map((p) => ({ id: p.id, name: p.name, added: day(p.createdAt) ?? '', lastUsed: day(p.lastUsedAt), synced: !!p.synced }));
  return (
    <>
      <div className={`enter ${s.pageHead}`}>
        <div>
          <h1 className={s.pageTitle}>Account Settings</h1>
          <p className={s.pageLead}>Your profile, password, two-step sign-in, passkeys, organisation and connected accounts.</p>
        </div>
      </div>

      <div>
        <section className={`enter ${s.settingsGrid}`} style={{ ['--delay' as string]: '60ms' }}>
          <div className={s.settingsIntro}><h2>Profile</h2><p>How you appear to your team and to our support staff.</p></div>
          <div className={`card ${s.settingsCard}`}><ProfileForm name={customer.name} email={customer.email} /></div>
        </section>
        <section className={`enter ${s.settingsGrid}`} style={{ ['--delay' as string]: '120ms' }}>
          <div className={s.settingsIntro}><h2>Password</h2><p>Use at least 10 characters. Changing it keeps you signed in here.</p></div>
          <div className={`card ${s.settingsCard}`}><PasswordForm /></div>
        </section>
        <section id="security" className={`enter ${s.settingsGrid}`} style={{ ['--delay' as string]: '150ms' }}>
          <div className={s.settingsIntro}><h2>Two-step sign-in</h2><p>Ask for a code as well as your password when you sign in. Recommended for every account.</p></div>
          <div className={`card ${s.settingsCard}`}>
            <SecuritySettings
              method={twoStep?.method ?? 'off'}
              recoveryLeft={recoveryLeft}
              enabledOn={twoStep?.state.enabledAt ? new Date(twoStep.state.enabledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : undefined}
              notice={sp['recovery-used'] && twoStep?.method !== 'off' ? `You signed in with a recovery code. ${recoveryLeft} left${recoveryLeft <= 3 ? ', so create new codes soon' : ''}.` : undefined}
            />
          </div>
        </section>
        <section id="passkeys" className={`enter ${s.settingsGrid}`} style={{ ['--delay' as string]: '165ms' }}>
          <div className={s.settingsIntro}><h2>Passkeys</h2><p>The quickest and safest way to sign in: no password or code to type, and nothing a fake site can steal.</p></div>
          <div className={`card ${s.settingsCard}`}><PasskeySettings passkeys={passkeys} /></div>
        </section>
        <section id="organisation" className={`enter ${s.settingsGrid}`} style={{ ['--delay' as string]: '180ms' }}>
          <div className={s.settingsIntro}><h2>Organisation</h2><p>Billing name and address shown on invoices.</p></div>
          <div className={`card ${s.settingsCard}`}>
            <OrganisationForm
              canEdit={role === 'owner' || role === 'billing'}
              values={{
                name: organisation.name, billingEmail: organisation.billingEmail ?? '', line1: a.line1 ?? '', line2: a.line2 ?? '',
                city: a.city ?? '', postalCode: a.postalCode ?? '', country: a.country ?? '', taxId: organisation.taxId ?? '',
              }}
            />
          </div>
        </section>
        <section id="cloudflare" className={`enter ${s.settingsGrid}`} style={{ ['--delay' as string]: '240ms' }}>
          <div className={s.settingsIntro}><h2>Cloudflare</h2><p>Connect your Cloudflare account to move domains onto Cloudflare DNS with one click.</p></div>
          <div className={`card ${s.panelCard}`}>
            {cf.length > 0 && <CloudflareConnections isOwner={role === 'owner'} connections={cf.map((c, i) => ({ id: c.id, name: c.accountName, last4: c.tokenLast4 ?? null, usedBy: cfUsage[i] }))} />}
            {canConnect ? <CloudflareTokenForm returnTo="/panel/settings" /> : <div style={{ padding: 20, fontSize: 14, color: 'var(--muted)' }}>Owners and developers can connect Cloudflare.</div>}
          </div>
        </section>
      </div>
    </>
  );
}
