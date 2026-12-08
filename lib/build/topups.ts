/**
 * RemoteGeeks Build top-ups: extra messages bought once, on top of the plan (docs/build-plan.md 4.1). They're kept
 * from month to month while the plan lasts (plan messages are used first), and each one raises the account's hidden
 * AI ceiling by its share, so a top-up can never cost more than it earns.
 */
export type TopUp = { messages: number; priceCents: number; /** Hidden AI ceiling it adds, in millionths of a dollar */ shareMicros: number };

const BASIC: TopUp = { messages: 15, priceCents: 499, shareMicros: 2_750_000 };
const BIGGER: TopUp = { messages: 30, priceCents: 1000, shareMicros: 4_500_000 };

export const topUpFor = (planSlug: string | null | undefined): TopUp => (planSlug === 'build-basic' ? BASIC : BIGGER);
export const shareMicrosPerMessage = (planSlug: string | null | undefined) => {
  const t = topUpFor(planSlug);
  return t.shareMicros / t.messages;
};
export const topUpPrice = (t: TopUp) => (t.priceCents % 100 ? `$${(t.priceCents / 100).toFixed(2)}` : `$${t.priceCents / 100}`);
