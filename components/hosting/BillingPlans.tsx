'use client';

import { useState } from 'react';
import { Segmented, PlanGrid, type Plan } from '@/components/interactive';

type Billing<T extends string> = { value: T; label: string; unit: string };

/** Plan grid with a Yearly / Monthly toggle that swaps the price unit. */
export function BillingPlans<T extends string>({
  plans,
  billing,
  defaultValue,
  label,
}: {
  plans: Plan[];
  billing: Billing<T>[];
  defaultValue: T;
  label: string;
}) {
  const [value, setValue] = useState<T>(defaultValue);
  const unit = billing.find((b) => b.value === value)?.unit;
  return (
    <>
      <Segmented label={label} options={billing.map(({ value: v, label: l }) => ({ value: v, label: l }))} value={value} onChange={setValue} />
      <PlanGrid plans={plans.map((p) => ({ ...p, unit: unit ?? p.unit }))} animateKey={value} />
    </>
  );
}
