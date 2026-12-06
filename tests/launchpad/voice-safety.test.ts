import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { APPLYABLE_TOOLS, applyRefusal, isPaymentTool, markSpoken, needsConfirmStep, NO_PAYMENTS_RULE, withSpokenNote } from '../../lib/launchpad/ai/confirm-policy';
import { AI_TOOLS, toProposal, type Proposal } from '../../lib/launchpad/ai/tools';
import { ACCOUNT_TOOLS, isLookup, toAccountProposal } from '../../lib/launchpad/ai/account-tools';
import { joinTranscript, speechErrorMessage } from '../../lib/launchpad/voice';

const src = (p: string) => readFileSync(p, 'utf8');
/** The body of one exported function in a source file (up to the next export). */
const fnBody = (file: string, name: string) => {
  const s = src(file);
  const at = s.indexOf(`export async function ${name}(`);
  assert.ok(at >= 0, `${name} not found in ${file}`);
  const next = s.indexOf('\nexport ', at + 10);
  return s.slice(at, next < 0 ? undefined : next);
};

const SAMPLE: Record<string, Record<string, unknown>> = {
  set_port: { port: 3000, reason: 'x' },
  set_health_check_path: { path: '/health', reason: 'x' },
  set_build_commands: { install_command: null, build_command: 'npm run build', start_command: null, reason: 'x' },
  set_env_var: { key: 'NODE_ENV', value: 'production', reason: 'x' },
  delete_env_var: { key: 'OLD_KEY', reason: 'x' },
  redeploy: { reason: 'x' },
  restart: { reason: 'x' },
  rollback: { deployment_id: 12, reason: 'x' },
  stop_app: { reason: 'x' },
};

/* ---------------- payments: no assistant can buy or pay ---------------- */

test('no tool either assistant can call buys, orders, renews or pays', () => {
  // Lookups only read (seeing the plan and usage is fine); everything else is a suggestion and none may pay
  for (const t of [...AI_TOOLS, ...ACCOUNT_TOOLS].filter((x) => !isLookup(x.name))) {
    assert.ok(!isPaymentTool(t.name), `${t.name} looks like a payment tool`);
    assert.ok(!/\b(buy|purchase|checkout|pay(ment)?|renew|upgrade|credit card|invoice)\b/i.test(t.description), `${t.name}: ${t.description}`);
  }
  for (const name of APPLYABLE_TOOLS) assert.ok(!isPaymentTool(name), `${name} can be applied and looks like a payment`);
});

test('a stored card for a payment (or anything unknown) is refused, even "confirmed"', () => {
  for (const tool of ['checkout', 'buy_domain', 'renew_domain', 'change_plan', 'upgrade_plan', 'pay_invoice', 'update_card', 'place_order', 'register_domain', 'delete_app']) {
    const p = { id: 'x', tool, input: {}, summary: tool, destructive: false, status: 'proposed' } as unknown as Proposal;
    assert.match(applyRefusal(p, { confirmed: true }) ?? '', /can’t do this/, tool);
  }
});

test('every suggestion a model can make is something a card is allowed to apply, and nothing else is', () => {
  const suggestions = [...AI_TOOLS.map((t) => t.name), ...ACCOUNT_TOOLS.map((t) => t.name).filter((n) => !isLookup(n))];
  for (const n of suggestions) assert.ok((APPLYABLE_TOOLS as readonly string[]).includes(n), `${n} can be suggested but not applied`);
  assert.deepEqual([...APPLYABLE_TOOLS].sort(), [...new Set(suggestions)].sort());
});

test('both assistants are told they can’t pay and that “yes” in the chat confirms nothing', () => {
  assert.match(NO_PAYMENTS_RULE, /can't buy, order, renew, upgrade or pay/);
  assert.match(NO_PAYMENTS_RULE, /only the buttons on the card/);
  for (const f of ['lib/launchpad/ai/assistant.ts', 'lib/launchpad/ai/account-assistant.ts']) assert.ok(src(f).includes('${NO_PAYMENTS_RULE}'), f);
});

/* ---------------- voice can't confirm ---------------- */

test('a question (typed or spoken) only ever creates suggestions: no tool applies, confirms or approves', async () => {
  for (const t of [...AI_TOOLS, ...ACCOUNT_TOOLS]) assert.ok(!/apply|confirm|approve|execute|accept/i.test(t.name), t.name);
  for (const [name, input] of Object.entries(SAMPLE)) assert.equal(toProposal(name, input)?.status, 'proposed', name);
  const auth = { organisationId: 1, scopes: ['read'], tokenId: 0, customerId: 1, name: 'test' } as never;
  assert.equal((await toAccountProposal(auth, 'deploy_template', { template: 'n8n', reason: 'x' }))?.status, 'proposed');
  // The ask actions store suggestions and never run them: only the card's apply action does
  for (const [file, ask] of [['lib/launchpad/account-ai-actions.ts', 'askAccountAI'], ['lib/launchpad/ai-actions.ts', 'askAI']]) {
    const body = fnBody(file, ask);
    assert.ok(!/applyProposal|deployTemplate|status\s*=\s*'applied'|'applied'/.test(body), `${ask} can apply something`);
    assert.match(body, /markSpoken\(answer\.proposals, opts\.spoken === true\)/, `${ask} doesn't mark spoken suggestions`);
  }
});

test('spoken suggestions always need the second confirmation, enforced on the server', () => {
  for (const [name, input] of Object.entries(SAMPLE)) {
    const [p] = markSpoken([toProposal(name, input)!], true);
    assert.equal(p.spoken, true);
    assert.equal(p.status, 'proposed', 'marking never changes the status');
    assert.ok(needsConfirmStep(p), `${name} by voice skips the confirmation`);
    assert.equal(applyRefusal(p, {}), 'Please confirm this change first.', name);
    assert.equal(applyRefusal(p, { confirmed: 'yes' as unknown as boolean }), 'Please confirm this change first.', `${name}: only a real confirmation counts`);
    assert.equal(applyRefusal(p, { confirmed: true }), null, name);
  }
  // Typed suggestions keep working as before: one click for safe ones, two for risky ones
  assert.equal(applyRefusal(toProposal('restart', { reason: 'x' })!, {}), null);
  assert.equal(applyRefusal(toProposal('stop_app', { reason: 'x' })!, {}), 'Please confirm this change first.');
  assert.deepEqual(markSpoken([toProposal('restart', { reason: 'x' })!], false)[0].spoken, undefined);
});

test('applying checks the shared rules on the server in both assistants', () => {
  for (const [file, apply] of [['lib/launchpad/account-ai-actions.ts', 'applyAccountAI'], ['lib/launchpad/ai-actions.ts', 'applyAI']]) {
    const body = fnBody(file, apply);
    const check = body.indexOf('applyRefusal(p, opts)');
    assert.ok(check > 0, `${apply} doesn't check applyRefusal`);
    for (const run of ['applyProposal(', 'deployTemplate(']) {
      const at = body.indexOf(run);
      if (at >= 0) assert.ok(at > check, `${apply} runs ${run} before checking`);
    }
  }
});

test('already applied or dismissed cards can’t be applied again', () => {
  const p = toProposal('restart', { reason: 'x' })!;
  assert.equal(applyRefusal({ ...p, status: 'applied' }, { confirmed: true }), 'Already applied.');
  assert.equal(applyRefusal({ ...p, status: 'dismissed' }, { confirmed: true }), 'This suggestion was dismissed.');
});

/* ---------------- the microphone in the browser ---------------- */

test('what is heard only fills the question box: it is never sent, applied or confirmed by itself', () => {
  const composer = src('components/launchpad/AssistantComposer.tsx');
  const heard = composer.slice(composer.indexOf('useDictation((text) =>'), composer.indexOf('const send = async'));
  assert.match(heard, /setQ\(/);
  assert.ok(!/onSend|send\(|apply|confirm/i.test(heard), 'speech does more than fill the box');
  assert.match(composer, /disabled=\{pending \|\| voice\.listening \|\| !q\.trim\(\)\}/, 'Send must wait until listening stops');
  assert.match(composer, /if \(!t \|\| pending \|\| voice\.listening\) return;/);
  // The microphone is asked for only from the button's tap
  assert.equal((composer.match(/voice\.start\(\)/g) ?? []).length, 1);
  assert.match(composer, /const toggleMic = \(\) => \{\s*if \(voice\.listening\)[^}]*\} else voice\.start\(\);/);
  assert.ok(!/getUserMedia/.test(composer));
  // Cards apply only on a real click or key press, and spoken ones always ask first
  const card = src('components/launchpad/AssistantPanel.tsx');
  assert.match(card, /onClick=\{\(e\) => \{ if \(e\.isTrusted\) apply\(\); \}\}/);
  assert.match(card, /if \(needsConfirmStep\(p\) && !confirming\) return setConfirming\(true\);/);
});

test('transcripts join cleanly and speech errors read plainly', () => {
  assert.equal(joinTranscript('', '  restart my   store app '), 'Restart my store app');
  assert.equal(joinTranscript('Why did', 'my deploy fail'), 'Why did my deploy fail');
  assert.equal(joinTranscript('Keep this', '   '), 'Keep this');
  assert.equal(speechErrorMessage('aborted'), null);
  assert.match(speechErrorMessage('not-allowed') ?? '', /blocked/);
  assert.match(speechErrorMessage('something-new') ?? '', /type instead/);
  assert.match(withSpokenNote('restart it'), /^restart it\n\n\(Spoken/);
});
