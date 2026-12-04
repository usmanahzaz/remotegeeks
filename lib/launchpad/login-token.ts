import crypto from 'crypto';

/**
 * A one-time sign-in link's token for a ready-made app: when it stops working, a random value (each is accepted once),
 * and a signature with the app's own key. Checked inside the app by WORDPRESS_LOGIN (templates.ts).
 */
export function loginToken(key: string, now = Date.now(), ttlSeconds = 120): string {
  const exp = String(Math.floor(now / 1000) + ttlSeconds);
  const nonce = crypto.randomBytes(18).toString('base64url');
  return `${exp}.${nonce}.${crypto.createHmac('sha256', key).update(`${exp}.${nonce}`).digest('base64url')}`;
}
