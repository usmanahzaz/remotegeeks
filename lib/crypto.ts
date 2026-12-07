import crypto from 'crypto';

/**
 * Encrypt secrets at rest (WHM tokens, environment variables, database passwords).
 * AES-256-GCM with a random IV per value. Format: "v1:<iv>:<tag>:<ciphertext>" (base64url parts).
 * The key comes from ENCRYPTION_KEY (32 bytes, base64). Never change it once data exists.
 */
const PREFIX = 'v1';

function key(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error('ENCRYPTION_KEY is not set');
  const buf = Buffer.from(raw, 'base64');
  if (buf.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes (base64-encoded)');
  return buf;
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv, tag, data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join(':');
}

export function decrypt(payload: string): string {
  const [version, iv, tag, data] = payload.split(':');
  if (version !== PREFIX || !iv || !tag || data === undefined) throw new Error('Unrecognised encrypted value');
  const tagBytes = Buffer.from(tag, 'base64url');
  if (tagBytes.length !== 16) throw new Error('Unrecognised encrypted value'); // full-length tags only (no shortened forgeries)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
  decipher.setAuthTag(tagBytes);
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

export const isEncrypted = (v: unknown): v is string => typeof v === 'string' && v.startsWith(`${PREFIX}:`);

/** Show only the last few characters of a secret in the UI. */
export const mask = (secret: string, visible = 4) =>
  secret.length <= visible ? '•'.repeat(secret.length) : `${'•'.repeat(8)}${secret.slice(-visible)}`;
