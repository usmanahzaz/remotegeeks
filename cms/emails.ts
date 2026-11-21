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

export const verifyEmailHtml = (token: string, name?: string) =>
  layout(
    'Confirm your email',
    `<p>Hi${name ? ` ${esc(name)}` : ''}, welcome to RemoteGeeks. Confirm your email address to finish setting up your account.</p>`,
    { label: 'Confirm email', href: `${base()}/panel/verify?token=${encodeURIComponent(token)}` },
  );

export const resetPasswordHtml = (token: string) =>
  layout(
    'Reset your password',
    '<p>Someone asked to reset the password for your RemoteGeeks account. The link works for one hour.</p>',
    { label: 'Choose a new password', href: `${base()}/panel/reset-password?token=${encodeURIComponent(token)}` },
  );
