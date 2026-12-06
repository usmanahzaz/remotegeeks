import { notFound } from 'next/navigation';

/**
 * Any address the site doesn't have. The app has several root layouts, so Next.js can't show a branded page for
 * unknown addresses by itself: this catches them inside the website's layout and shows ../not-found.tsx (status 404).
 * Every real route, the portal, the admin and the API are more specific and always win over this one.
 */
export default function Missing() {
  notFound();
}
