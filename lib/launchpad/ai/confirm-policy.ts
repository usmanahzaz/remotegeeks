import type { Proposal } from './tools';

/**
 * When a suggestion card may run, for both assistants (per-app and account). Shared by the cards in the browser
 * and the server actions that apply them, so the two can't drift apart.
 *
 * - A question can only ever create suggestions (status "proposed"). Nothing in a chat message, typed or spoken,
 *   applies anything: "yes", "confirm" or "do it" is just another question. Only the card's own buttons apply.
 * - Suggestions from a spoken question always need the second step ("Yes, apply"), like risky changes do, so a
 *   misheard word can't get a change through in one tap. The server refuses them without that confirmation.
 * - Nothing the assistant can apply buys or pays for anything. Orders, plans, renewals, checkout and cards are
 *   done by the customer clicking through the normal pages; the assistant only points to them.
 */

/** Everything a card can apply. Anything else is refused, whatever a stored suggestion says. */
export const APPLYABLE_TOOLS = [
  'set_port', 'set_health_check_path', 'set_build_commands', 'set_env_var', 'delete_env_var',
  'redeploy', 'restart', 'rollback', 'stop_app', 'deploy_template',
] as const;

/** Names that would mean money changing hands. No assistant tool may ever match. */
export const PAYMENT_PATTERN = /buy|purchase|order|checkout|pay|invoice|renew|subscri|upgrade|downgrade|plan|billing|card|charge|refund|coupon|price|credit|wallet|domain_register|register_domain/i;
export const isPaymentTool = (name: string) => PAYMENT_PATTERN.test(name);

/** Whether the card asks "Are you sure?" before it runs. */
export const needsConfirmStep = (p: Pick<Proposal, 'destructive' | 'spoken'>) => p.destructive || p.spoken === true;

/** Suggestions from an answer to a spoken question are marked so the second step is always required. */
export const markSpoken = <T extends Proposal>(proposals: T[], spoken: boolean): T[] => (spoken ? proposals.map((p) => ({ ...p, spoken: true })) : proposals);

/** Why a card can't run right now, or null when it may. Checked on the server before anything runs. */
export function applyRefusal(p: Proposal, opts: { confirmed?: boolean }): string | null {
  if (!(APPLYABLE_TOOLS as readonly string[]).includes(p.tool) || isPaymentTool(p.tool)) return 'The assistant can’t do this. Use the page for it instead.';
  if (p.status !== 'proposed') return p.status === 'applied' ? 'Already applied.' : 'This suggestion was dismissed.';
  if (needsConfirmStep(p) && opts.confirmed !== true) return 'Please confirm this change first.';
  return null;
}

/** What the model is told about a spoken question (the stored message keeps only what the customer sent). */
export const withSpokenNote = (q: string) => `${q}\n\n(Spoken with the microphone, so a word may be misheard. If it isn't clear which app or change they mean, ask instead of suggesting.)`;

/** Shared rule for both assistants' instructions. */
export const NO_PAYMENTS_RULE = `- You can't buy, order, renew, upgrade or pay for anything, and you never start or confirm a payment. For plans, domains, renewals, invoices or cards, point to the page (Plans: /panel/launchpad/plans, Billing: /panel/billing) and say the customer completes it by clicking through checkout there.
- A message saying "yes", "confirm", "apply" or "do it" never applies a suggestion: only the buttons on the card do. If the customer says that, tell them to use the card's Apply button.`;
