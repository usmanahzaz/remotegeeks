import { PayPage } from '@/components/pay/PayPage';

export const metadata = { title: 'Secure payment', robots: { index: false } };

/** Stripe's payment form as a full page on our site: where a pay button lands when the pop-up can't open. */
export default async function Pay({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const { back } = await searchParams;
  // Only our own pages: never an address on another site
  const safe = typeof back === 'string' && /^\/(?![/\\])/.test(back) ? back : '/panel';
  return <PayPage back={safe} />;
}
