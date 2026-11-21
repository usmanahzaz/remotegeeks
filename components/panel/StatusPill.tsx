import s from './panel.module.css';

const TONES: Record<string, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'ok' },
  provisioning: { label: 'Setting up', cls: 'info' },
  pending_payment: { label: 'Awaiting payment', cls: 'warn' },
  past_due: { label: 'Payment overdue', cls: 'warn' },
  suspended: { label: 'Suspended', cls: 'bad' },
  cancelled: { label: 'Cancelled', cls: 'muted' },
  failed: { label: 'Setup failed', cls: 'bad' },
  paid: { label: 'Paid', cls: 'ok' },
  open: { label: 'Due', cls: 'warn' },
  draft: { label: 'Draft', cls: 'muted' },
  void: { label: 'Void', cls: 'muted' },
  uncollectible: { label: 'Uncollectible', cls: 'bad' },
};

export function StatusPill({ status }: { status: string }) {
  const t = TONES[status] ?? { label: status, cls: 'muted' };
  return <span className={`${s.pill} ${s[`pill_${t.cls}`]}`}>{t.label}</span>;
}
