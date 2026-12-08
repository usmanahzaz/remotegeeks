import { refusedIdea } from './plan';
import type { Files } from './template';

/**
 * Checks a Build site before it goes online (lib/build/live.ts): browser crypto miners, look-alike sign-in pages for
 * well-known companies, pages asking for wallet recovery phrases, and projects asked for something we refuse.
 * Launchpad's own abuse list runs as well. A first line of defence; staff can always suspend a site.
 */

const MINERS = /\b(coinhive|coin-hive|cryptoloot|crypto-loot|webminepool|coinimp|jsecoin|deepminer|cryptonight|webmine|minero\.cc|monerominer)\b/i;
const PASSWORD_FIELD = /type\s*[=:]\s*\{?\s*["'`]password["'`]/i;
const BRANDS = /\b(paypal|apple ?id|icloud|microsoft|outlook|office ?365|gmail|google account|facebook|instagram|netflix|amazon|coinbase|binance|metamask|trust ?wallet|chase|wells fargo|bank of america|hsbc|barclays|santander|lloyds|natwest)\b/i;
const SECRET_PHRASE = /\b(seed|recovery|secret|wallet)\s+phrase\b|\bprivate key\b/i;
const INPUT = /<(input|textarea)\b/i;

/** Customer-safe reason the site can't go online, or null. Pure (for tests). */
export function siteProblem(files: Files, said: string[] = []): string | null {
  const code = Object.values(files).join('\n');
  if (MINERS.test(code)) return 'it appears to include crypto-mining code';
  if (PASSWORD_FIELD.test(code) && BRANDS.test(code)) return 'it looks like a sign-in page for another company';
  if (SECRET_PHRASE.test(code) && INPUT.test(code)) return 'it asks visitors for a wallet recovery phrase or private key';
  if (said.some((t) => refusedIdea(t))) return 'it was asked for something our terms don’t allow';
  return null;
}
