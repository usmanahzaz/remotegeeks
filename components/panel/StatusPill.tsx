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
  pending: { label: 'Setting up', cls: 'info' },
  pending_transfer: { label: 'Transferring', cls: 'info' },
  expired: { label: 'Expired', cls: 'bad' },
  gone: { label: 'Gone', cls: 'muted' },
  waiting_funds: { label: 'Setting up', cls: 'info' },
  waiting_supplier: { label: 'Setting up', cls: 'info' },
  waiting_customer: { label: 'Waiting for registry', cls: 'warn' },
  completed: { label: 'Done', cls: 'ok' },
  awaiting_payment: { label: 'Awaiting payment', cls: 'warn' },
  processing: { label: 'Processing', cls: 'info' },
  attention: { label: 'Needs attention', cls: 'bad' },
  refunded: { label: 'Refunded', cls: 'muted' },
  ticket_open: { label: 'Waiting for us', cls: 'info' },
  ticket_waiting_customer: { label: 'Your reply needed', cls: 'warn' },
  ticket_on_hold: { label: 'On hold', cls: 'muted' },
  ticket_closed: { label: 'Solved', cls: 'ok' },
  open: { label: 'Due', cls: 'warn' },
  draft: { label: 'Draft', cls: 'muted' },
  void: { label: 'Void', cls: 'muted' },
  uncollectible: { label: 'Uncollectible', cls: 'bad' },
};

export function StatusPill({ status }: { status: string }) {
  const t = TONES[status] ?? { label: status, cls: 'muted' };
  return <span className={`${s.pill} ${s[`pill_${t.cls}`]}`}>{t.label}</span>;
}
