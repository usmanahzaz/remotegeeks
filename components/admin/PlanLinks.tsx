/**
 * Admin sidebar shortcuts: Titan Email and Google Workspace plans are edited in the same Pricing collection
 * (one price, cost and history system), shown here as two filtered lists. For a new plan, pick its
 * product in the "Family" field.
 */
const linkStyle = { display: 'block', padding: '6px 0', fontSize: 14, color: 'var(--theme-elevation-800)', textDecoration: 'none' } as const;

export function PlanLinks() {
  return (
    <div style={{ margin: '4px 0 18px' }}>
      <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--theme-elevation-500)', padding: '6px 0' }}>Plans by product</div>
      <a href="/admin/collections/email-plans?where[family][equals]=titan&limit=50" style={linkStyle}>Titan Email plans</a>
      <a href="/admin/collections/email-plans?where[family][equals]=google&limit=50" style={linkStyle}>Google Workspace plans</a>
    </div>
  );
}
