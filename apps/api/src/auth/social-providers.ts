import type { BetterAuthOptions, BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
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
      // Only the redirect flow (state + PKCE, session in an HttpOnly cookie). The direct
      // ID-token sign-in would answer with the session token in JSON and accept any recent
      // Google ID token; nothing uses it (security review 2.4).
      disableIdTokenSignIn: true,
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

type ProviderTokenField = (typeof PROVIDER_TOKEN_FIELDS)[number];

/**
 * Drops every OAuth token from an `Account` write (owner decision 2026-12-03: no ID or access
 * tokens are kept; the ID token holds the provider's name, photo and email). On create all token
 * columns are set to null; on update only the ones being written. The password hash and the
 * other fields pass unchanged. (Task 2.5 keeps Apple's refresh token, encrypted.)
 */
export function withoutProviderTokens<T extends Record<string, unknown>>(
  account: T,
  mode: 'create' | 'update',
): Omit<T, ProviderTokenField> & Partial<Record<ProviderTokenField, null>> {
  const data: Record<string, unknown> = { ...account };
  for (const field of PROVIDER_TOKEN_FIELDS) {
    if (mode === 'create' || field in data) {
      data[field] = null;
    }
  }
  return data as Omit<T, ProviderTokenField> & Partial<Record<ProviderTokenField, null>>;
}

/** Body fields of `/sign-in/social` a client may not set (data minimisation). */
export const SOCIAL_SIGN_IN_FIELDS_NOT_ALLOWED = [
  'scopes',
  'additionalData',
  'additionalParams',
  'loginHint',
  'requestSignUp',
] as const;

/**
 * Refuses `/sign-in/social` requests that try to widen what the provider shares (e.g.
 * `scopes: ['profile']` for name and photo) or pass extra provider parameters (security review
 * 2.4). Always installed by createAuth.
 */
export function socialSignInPolicyPlugin() {
  return {
    id: 'guesshive-social-sign-in-policy',
    hooks: {
      before: [
        {
          matcher: (ctx: { path?: string }) => ctx.path === '/sign-in/social',
          handler: createAuthMiddleware((ctx) => {
            const body: unknown = ctx.body;
            const record =
              typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
            if (SOCIAL_SIGN_IN_FIELDS_NOT_ALLOWED.some((field) => record[field] !== undefined)) {
              throw new APIError('BAD_REQUEST', {
                code: 'SOCIAL_SIGN_IN_FIELD_NOT_ALLOWED',
                message: 'Unsupported field',
              });
            }
            return Promise.resolve();
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
