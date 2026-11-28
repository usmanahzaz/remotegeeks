import crypto from 'crypto';
import { SupplierError, type Contact } from '../suppliers/types';

/** Helpers shared by the domain and email checkouts (server side). */
export const CONTACT_FIELDS = ['name', 'email', 'company', 'address1', 'city', 'state', 'country', 'zipcode', 'phoneCc', 'phone'] as const;

export function readContact(fd: FormData): { contact?: Contact; errors: Record<string, string> } {
  const v = Object.fromEntries(CONTACT_FIELDS.map((k) => [k, String(fd.get(k) ?? '').trim()])) as Record<(typeof CONTACT_FIELDS)[number], string>;
  const errors: Record<string, string> = {};
  if (v.name.length < 2) errors.name = 'Enter the owner’s full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.email = 'Enter a valid email';
  if (v.address1.length < 3) errors.address1 = 'Enter a street address';
  if (!v.city) errors.city = 'Enter a city';
  if (!/^[A-Za-z]{2}$/.test(v.country)) errors.country = 'Pick a country';
  if (!v.zipcode) errors.zipcode = 'Enter a postal code';
  if (!/^\d{1,4}$/.test(v.phoneCc.replace(/\D/g, ''))) errors.phoneCc = 'e.g. 92';
  if (v.phone.replace(/\D/g, '').length < 6) errors.phone = 'Enter a phone number';
  // ResellerClub's own limits, checked here so an order can't fail at the supplier after payment
  if (v.name.length > 60) errors.name = 'Keep the name under 60 characters';
  if (v.company.length > 60) errors.company = 'Keep the company name under 60 characters';
  if (v.address1.length > 64) errors.address1 = 'Keep the address under 64 characters';
  if (v.city.length > 64) errors.city = 'Keep the city under 64 characters';
  if (v.state.length > 64) errors.state = 'Keep the region under 64 characters';
  if (v.zipcode && !/^[A-Za-z0-9 -]{2,10}$/.test(v.zipcode)) errors.zipcode = 'Enter a valid postal code';
  if (v.phoneCc.replace(/\D/g, '').length > 3) errors.phoneCc = 'e.g. 44';
  if (v.phone.replace(/\D/g, '').length > 12) errors.phone = 'Enter the number without the country code';
  if (/[^\x20-\x7E\u00C0-\u017F]/.test(v.name + v.address1 + v.city + v.state + v.company)) errors.address1 ??= 'Please use Latin letters for the address';
  return Object.keys(errors).length ? { errors } : { contact: { ...v, country: v.country.toUpperCase(), phoneCc: v.phoneCc.replace(/\D/g, ''), phone: v.phone.replace(/\D/g, '') }, errors };
}


export const reference = () => `RG-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 7)}`;

export const friendly = (err: unknown) =>
  err instanceof SupplierError
    ? err.kind === 'fatal' ? err.message : 'Our domain provider didn’t respond. Please try again in a minute.'
    : 'Something went wrong. Please try again.';
