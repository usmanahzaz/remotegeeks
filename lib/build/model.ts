import Anthropic from '@anthropic-ai/sdk';

/**
 * The AI behind Build. Two engines with the same shape:
 * - "claude": the Claude API (Sonnet for building, Haiku for plans and small questions). Used only when
 *   BUILD_AI=claude and ANTHROPIC_API_KEY are both set, so development and staging never spend by accident.
 * - "standin": a built-in stand-in that writes a real, working site from the plan without calling any AI. It lets the
 *   whole builder (chat, preview, versions, credits, deploy) be developed and tested for free.
 */

export const MODELS = { build: 'claude-sonnet-5-5', light: 'claude-haiku-5-5' } as const;
export type ModelRole = keyof typeof MODELS;

/** US$ per million tokens (input, output, cache read, 5-minute cache write). Haiku's rate is for prompts up to 100K. */
const PRICES: Record<string, { in: number; out: number; read: number; write: number }> = {
  'claude-sonnet-5-5': { in: 2, out: 10, read: 0.1, write: 2.5 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, read: 0.01, write: 0.125 },
  'claude-opus-5-5': { in: 4, out: 20, read: 0.2, write: 5 },
};

export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };
export const NO_USAGE: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
export const addUsage = (a: Usage, b: Usage): Usage => ({ input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite });

/** Cost in millionths of a dollar. */
export function costMicros(model: string, u: Usage): number {
  const p = PRICES[model];
  if (!p) return 0;
  return Math.round(u.input * p.in + u.output * p.out + u.cacheRead * p.read + u.cacheWrite * p.write);
}

export const engineName = () => (process.env.BUILD_AI === 'claude' && process.env.ANTHROPIC_API_KEY ? 'claude' : 'standin');

export type ToolDef = { name: string; description: string; input_schema: Record<string, unknown> };
export type ToolCall = { id: string; name: string; input: Record<string, unknown> };
export type Step = { content: Anthropic.ContentBlock[]; text: string; calls: ToolCall[]; stop: string; usage: Usage; model: string };

let client: Anthropic | null = null;

/** One request to Claude. The system prompt and tools are cached, and so is the conversation up to its last turn. */
export async function claudeStep(a: { role: ModelRole; system: string; tools: ToolDef[]; messages: Anthropic.MessageParam[]; maxTokens: number }): Promise<Step> {
  // Overloaded or rate-limited moments are retried (with back-off) rather than failing the customer's message
  client ??= new Anthropic({ maxRetries: 5 });
  const messages = markLastForCache(a.messages);
  const stream = client.messages.stream({
    model: MODELS[a.role],
    max_tokens: a.maxTokens,
    output_config: { effort: a.role === 'build' ? 'medium' : 'low' },
    system: [{ type: 'text', text: a.system, cache_control: { type: 'ephemeral' } }],
    tools: a.tools.map((t, i) => ({ ...t, ...(i === a.tools.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}) })) as unknown as Anthropic.Tool[],
    messages,
  });
  const msg = await stream.finalMessage();
  const u = msg.usage;
  const calls: ToolCall[] = [];
  let text = '';
  for (const b of msg.content) {
    if (b.type === 'text') text += b.text;
    if (b.type === 'tool_use') calls.push({ id: b.id, name: b.name, input: typeof b.input === 'object' && b.input ? (b.input as Record<string, unknown>) : {} });
  }
  return {
    content: msg.content,
    text,
    calls,
    stop: msg.stop_reason ?? 'end_turn',
    model: msg.model,
    usage: { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 },
  };
}

/** Puts a cache breakpoint on the newest message, so each step of a tool loop re-reads the earlier steps cheaply. */
function markLastForCache(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  if (!messages.length) return messages;
  const out = messages.slice(0, -1);
  const last = messages[messages.length - 1];
  const blocks = typeof last.content === 'string' ? [{ type: 'text' as const, text: last.content }] : [...last.content];
  const end = blocks[blocks.length - 1];
  if (end && end.type !== 'thinking' && end.type !== 'redacted_thinking') blocks[blocks.length - 1] = { ...end, cache_control: { type: 'ephemeral' } } as typeof end;
  out.push({ ...last, content: blocks } as Anthropic.MessageParam);
  return out;
}
