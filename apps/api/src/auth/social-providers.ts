import type { BetterAuthOptions } from 'better-auth';
import type { ApiEnv } from '../env.js';

/**
 * The social sign-in methods that are configured (task 2.4: Google; 2.5 adds Apple). A provider
 * without credentials stays off. Profile name and photo are never stored (the user hooks in
 * auth.config.ts), and no provider token is kept (`withoutProviderTokens`).
 */
export function socialProviders(env: ApiEnv): NonNullable<BetterAuthOptions['socialProviders']> {
  const providers: NonNullable<BetterAuthOptions['socialProviders']> = {};
  if (env.GOOGLE_CLIENT_ID !== undefined && env.GOOGLE_CLIENT_SECRET !== undefined) {
    providers.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      // Only what sign-in needs: the address and whether Google verified it (openid, email);
      // "profile" stays out, since name and photo are never used.
      disableDefaultScope: true,
      scope: ['openid', 'email'],
    };
  }
  return providers;
}

/** The token columns of `Account`. */
export const PROVIDER_TOKEN_FIELDS = [
  'accessToken',
  'refreshToken',
  'idToken',
  'accessTokenExpiresAt',
  'refreshTokenExpiresAt',
] as const;

/**
 * Drops every OAuth token from an `Account` write (owner decision 2026-12-03: no ID or access
 * tokens are kept; the ID token holds the provider's name, photo and email). On create all token
 * columns are set to null; on update only the ones being written. The password hash and the
 * other fields pass unchanged. (Task 2.5 keeps Apple's refresh token, encrypted.)
 */
export function withoutProviderTokens<T extends Record<string, unknown>>(
  account: T,
  mode: 'create' | 'update',
): T {
  const data: Record<string, unknown> = { ...account };
  for (const field of PROVIDER_TOKEN_FIELDS) {
    if (mode === 'create' || field in data) {
      data[field] = null;
    }
  }
  return data as T;
}
