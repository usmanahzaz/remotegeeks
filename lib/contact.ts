/** Shared contact-form shape and validation, used by the client form and the API route. */

export type ContactPayload = {
  topic: string;
  name: string;
  email: string;
  company: string;
  website: string;
  message: string;
};

export type ContactField = keyof ContactPayload;
export type ContactErrorCode = 'required' | 'invalid';
export type ContactErrors = Partial<Record<ContactField, ContactErrorCode>>;

/** 'web' is no longer offered on the form; kept so old links and saved submissions stay valid. */
export const CONTACT_TOPICS = ['launchpad', 'domains', 'cloud', 'sales', 'support', 'billing', 'web'] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LEN = 5000;

export function validateContact(data: Partial<Record<ContactField, unknown>>): ContactErrors {
  const errors: ContactErrors = {};
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  if (!(CONTACT_TOPICS as readonly string[]).includes(str(data.topic))) errors.topic = 'invalid';
  if (!str(data.name)) errors.name = 'required';
  if (!str(data.email)) errors.email = 'required';
  else if (!EMAIL_RE.test(str(data.email))) errors.email = 'invalid';
  if (!str(data.message)) errors.message = 'required';

  for (const key of ['name', 'email', 'company', 'website', 'message'] as const) {
    const v = data[key];
    if (v !== undefined && typeof v !== 'string') errors[key] = 'invalid';
    else if (typeof v === 'string' && v.length > MAX_LEN) errors[key] = 'invalid';
  }
  return errors;
}
