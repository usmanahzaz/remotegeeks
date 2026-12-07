/**
 * Transactional email templates. Plain, readable HTML that works in every client.
 * Links point at the customer panel (NEXT_PUBLIC_SERVER_URL).
 */
const base = () => process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function layout(title: string, body: string, cta?: { label: string; href: string }) {
  return `<!doctype html><html><body style="margin:0;background:#faf9f5;font-family:-apple-system,Segoe UI,sans-serif;color:#141413">
<div style="max-width:520px;margin:0 auto;padding:40px 24px">
  <p style="font-weight:700;font-size:18px;margin:0 0 32px">RemoteGeeks</p>
  <h1 style="font-size:24px;font-weight:600;margin:0 0 16px">${esc(title)}</h1>
  <div style="font-size:15px;line-height:1.6;color:#3d3d3a">${body}</div>
  ${cta ? `<p style="margin:28px 0"><a href="${cta.href}" style="display:inline-block;background:#141413;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">${esc(cta.label)}</a></p>
  <p style="font-size:13px;color:#5e5d59">Or paste this link into your browser:<br><span style="word-break:break-all">${cta.href}</span></p>` : ''}
  <p style="font-size:13px;color:#87867f;margin-top:40px">If you didn't expect this email, you can ignore it.</p>
</div></body></html>`;
}

/**
 * `origin`: the address the customer signed up on (their browser's cookies live there); `next`: where they were heading
 * (e.g. the Launchpad plan they picked), so the link continues their order on any device.
 */
export const verifyEmailHtml = (token: string, name?: string, opts: { origin?: string; next?: string } = {}) =>
  layout(
    'Confirm your email',
    `<p>Hi${name ? ` ${esc(name)}` : ''}, welcome to RemoteGeeks. Confirm your email address to finish setting up your account${opts.next ? ' and carry on where you left off' : ''}.</p>`,
    { label: opts.next ? 'Confirm email and continue' : 'Confirm email', href: `${opts.origin || base()}/panel/verify?token=${encodeURIComponent(token)}${opts.next ? `&next=${encodeURIComponent(opts.next)}` : ''}` },
  );

export const resetPasswordHtml = (token: string) =>
  layout(
    'Reset your password',
    '<p>Someone asked to reset the password for your RemoteGeeks account. The link works for one hour.</p>',
    { label: 'Choose a new password', href: `${base()}/panel/reset-password?token=${encodeURIComponent(token)}` },
  );

/* ---------------- billing & renewals ---------------- */

const panel = (path: string) => `${base()}/panel${path}`;
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'soon');
const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

export const renewedHtml = (what: string, until?: string | null, amount?: number) =>
  layout(`${what} renewed`, `<p><strong>${esc(what)}</strong> has been renewed${until ? ` until <strong>${day(until)}</strong>` : ''}.${amount ? ` We charged ${usd(amount)} to your saved card.` : ''}</p><p>Nothing else to do — thanks for staying with us.</p>`, { label: 'View in your dashboard', href: panel('/billing') });

export const renewalFailedHtml = (what: string, expires: string | null | undefined, reason: string, orderRef: string) =>
  layout(`We couldn’t renew ${what}`, `<p>We tried to renew <strong>${esc(what)}</strong>${expires ? `, which expires on <strong>${day(expires)}</strong>` : ''}, but the payment didn’t go through (${esc(reason)}).</p><p>Pay now to keep it — it only takes a minute.</p>`, { label: 'Pay and renew', href: panel(`/orders/${orderRef}`) });

export const expiryReminderHtml = (domain: string, expires: string | null | undefined, autoRenew: boolean) =>
  layout(`${domain} expires ${day(expires)}`, autoRenew
    ? `<p><strong>${esc(domain)}</strong> renews automatically on ${day(expires)} using your saved card. Make sure your card is up to date.</p>`
    : `<p>Auto-renew is off for <strong>${esc(domain)}</strong>, so it will expire on <strong>${day(expires)}</strong>. After that, someone else could register it.</p><p>Renew now or turn auto-renew on to keep it.</p>`,
    { label: autoRenew ? 'Check payment details' : 'Renew now', href: autoRenew ? panel('/billing') : panel(`/domains/${domain}`) });

export const expiredHtml = (domain: string) =>
  layout(`${domain} has expired`, `<p><strong>${esc(domain)}</strong> has expired and your website and email on it may stop working.</p><p>It can usually still be restored for a short time. Contact us and we’ll help you get it back.</p>`, { label: 'Open your domain', href: panel(`/domains/${domain}`) });

export const paymentFailedHtml = (what: string, payUrl?: string | null) =>
  layout('Payment failed', `<p>We couldn’t take the payment for <strong>${esc(what)}</strong>. Your bank declined it or the card has expired.</p><p>Please update your card to avoid any interruption. We’ll try again automatically.</p>`, { label: payUrl ? 'Pay invoice' : 'Update payment details', href: payUrl || panel('/billing') });

export const orderFailedHtml = (what: string, orderRef: string) =>
  layout(`We couldn’t set up ${what}`, `<p>Your payment went through, but we couldn’t finish setting up <strong>${esc(what)}</strong>. Our team has been told and will either complete it or refund you in full. You won’t be charged again for it in the meantime.</p><p>You don’t need to do anything; reply to this email if you have questions.</p>`, { label: 'View the order', href: panel(`/orders/${orderRef}`) });

export const refundHtml = (what: string, amount: number) =>
  layout('Refund issued', `<p>We’ve refunded <strong>${usd(amount)}</strong> for <strong>${esc(what)}</strong>. It usually appears on your statement within 5–10 business days.</p>`, { label: 'View billing', href: panel('/billing') });

/* ---------------- support ---------------- */

const quote = (body: string) => `<div style="margin:16px 0;padding:14px 16px;border-left:3px solid #d1cfc5;background:#fff;border-radius:6px;white-space:pre-wrap">${esc(body.length > 4000 ? `${body.slice(0, 4000)}…` : body)}</div>`;

export const ticketOpenedHtml = (ref: string, subject: string) =>
  layout(`We’ve got your request`, `<p>Thanks — ticket <strong>${esc(ref)}</strong> (“${esc(subject)}”) is with our team. We’ll email you as soon as we reply.</p>`, { label: 'View ticket', href: panel(`/support/${ref}`) });

export const ticketReplyHtml = (ref: string, subject: string, from: string, body: string) =>
  layout(`New reply on ${ref}`, `<p><strong>${esc(from)}</strong> replied to “${esc(subject)}”:</p>${quote(body)}<p>Reply from your dashboard so everything stays in one place.</p>`, { label: 'Reply', href: panel(`/support/${ref}`) });

export const staffTicketHtml = (ref: string, subject: string, org: string, body: string, isNew: boolean, adminUrl: string) =>
  layout(isNew ? `New ticket ${ref}` : `Customer replied on ${ref}`, `<p><strong>${esc(org)}</strong> ${isNew ? 'opened' : 'replied to'} “${esc(subject)}”:</p>${quote(body)}`, { label: 'Open in admin', href: adminUrl });
