/** Early-access sign-up shape and validation, shared by the coming soon form and its API route. */
export const INTERESTS = [
  { value: 'web', label: 'Web hosting (cPanel, WordPress, email)' },
  { value: 'cloud', label: 'Cloud hosting (apps, containers, databases)' },
  { value: 'both', label: 'Both' },
  { value: 'agency', label: 'Agency or reseller hosting' },
  { value: 'unsure', label: 'Not sure yet' },
] as const;
export type Interest = (typeof INTERESTS)[number]['value'];

export type EarlyAccessPayload = { name: string; email: string; company: string; interest: Interest; message: string };
export type EarlyAccessErrors = Partial<Record<keyof EarlyAccessPayload, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEarlyAccess(d: Record<string, unknown>): EarlyAccessErrors {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const e: EarlyAccessErrors = {};
  if (!str(d.name)) e.name = 'Please enter your name.';
  if (!str(d.email)) e.email = 'Please enter your email.';
  else if (!EMAIL_RE.test(str(d.email))) e.email = 'Please enter a valid email address.';
  if (!INTERESTS.some((i) => i.value === d.interest)) e.interest = 'Please choose an option.';
  for (const k of ['name', 'email', 'company', 'message'] as const) {
    if (d[k] !== undefined && typeof d[k] !== 'string') e[k] = 'Invalid value.';
    else if (str(d[k]).length > (k === 'message' ? 3000 : 200)) e[k] = 'That’s too long.';
  }
  return e;
}
