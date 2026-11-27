import { OrganisationForm, PasswordForm, ProfileForm } from '@/components/panel/forms';
import { requirePanel } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Account Settings' };

export default async function SettingsPage() {
  const { customer, organisation, role } = await requirePanel();
  const a = organisation.billingAddress ?? {};
  return (
    <>
      <div className={`enter ${s.pageHead}`}>
        <div>
          <h1 className={s.pageTitle}>Account Settings</h1>
          <p className={s.pageLead}>Your profile, password and organisation details.</p>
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
      </div>
    </>
  );
}
