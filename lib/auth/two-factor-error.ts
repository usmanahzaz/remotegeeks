import { APIError } from 'payload';

/**
 * Thrown by the customers' beforeLogin hook when the password was right but the account has two-step sign-in on.
 * Payload then revokes the session it just created and issues no token, so a password alone (portal form, REST
 * /api/customers/login, a password-reset link) never signs anyone in. The portal's sign-in action catches it and
 * asks for the code; code paths that already passed the second step say so with `context.twoFactorDone`.
 */
export class TwoFactorRequired extends APIError {
  constructor() {
    super('Two-step sign-in is on for this account. Sign in on the RemoteGeeks portal.', 401, undefined, true);
    this.name = 'TwoFactorRequired';
  }
}

export const isTwoFactorRequired = (err: unknown) => err instanceof TwoFactorRequired || (err as { name?: string } | null)?.name === 'TwoFactorRequired';
