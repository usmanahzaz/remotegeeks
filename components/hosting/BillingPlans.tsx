'use client';

import { useState } from 'react';
import { Segmented, PlanGrid, type Plan } from '@/components/interactive';

type Billing<T extends string> = { value: T; label: string; unit: string };

/** Plan grid with a Yearly / Monthly toggle. Each interval has its own prices and checkout links. */
export function BillingPlans<T extends string>({
  plansByInterval,
  billing,
  defaultValue,
  label,
}: {
  plansByInterval: Record<T, Plan[]>;
  billing: Billing<T>[];
  defaultValue: T;
  label: string;
}) {
  const [value, setValue] = useState<T>(defaultValue);
  return (
    <>
      <Segmented label={label} options={billing.map(({ value: v, label: l }) => ({ value: v, label: l }))} value={value} onChange={setValue} />
      <PlanGrid plans={plansByInterval[value] ?? []} animateKey={value} />
    </>
  );
}
