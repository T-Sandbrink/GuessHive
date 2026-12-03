import type { BetterAuthOptions, BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import type { ApiEnv } from '../env.js';

/**
 * The social sign-in methods that are configured (task 2.4: Google; task 2.5: Apple). A provider
 * without credentials stays off. Profile name and photo are never stored (the user hooks in
 * auth.config.ts), and no provider token is kept except Apple's refresh token, encrypted
 * (`withoutProviderTokens`).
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
  if (env.APPLE_CLIENT_ID !== undefined && env.APPLE_CLIENT_SECRET !== undefined) {
    providers.apple = {
      clientId: env.APPLE_CLIENT_ID,
      clientSecret: env.APPLE_CLIENT_SECRET,
      // Only the address (and whether Apple verified it, in the ID token); Better Auth's default
      // "name" scope stays out, since the name is never used.
      disableDefaultScope: true,
      scope: ['email'],
      // Only the redirect flow, as for Google (security review 2.4).
      disableIdTokenSignIn: true,
    };
  }
  return providers;
}

/** The provider whose refresh token is kept (encrypted), to revoke it on account deletion. */
export const REFRESH_TOKEN_KEPT_FOR = 'apple';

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
 * Drops OAuth tokens from an `Account` write (owner decision 2026-12-03: no ID or access tokens
 * are kept; the ID token holds the provider's name, photo and email). On create all token
 * columns are set to null; on update only the ones being written. The one exception is Apple's
 * refresh token, which is kept so the link can be revoked with Apple when the account is
 * deleted (task 11.2); Better Auth has already encrypted it (`encryptOAuthTokens`). It is only
 * kept when the write names Apple as its provider: an update without `providerId` drops it.
 * The password hash and the other fields pass unchanged.
 */
export function withoutProviderTokens<T extends Record<string, unknown>>(
  account: T,
  mode: 'create' | 'update',
): Omit<T, ProviderTokenField> & Partial<Record<ProviderTokenField, null>> {
  const data: Record<string, unknown> = { ...account };
  const keepRefreshToken = data['providerId'] === REFRESH_TOKEN_KEPT_FOR;
  for (const field of PROVIDER_TOKEN_FIELDS) {
    if (field === 'refreshToken' && keepRefreshToken) {
      // Absent on create means no token: store null rather than leave it unset.
      if (mode === 'create' && data[field] === undefined) {
        data[field] = null;
      }
      continue;
    }
    if (mode === 'create' || field in data) {
      data[field] = null;
    }
  }
  return data as Omit<T, ProviderTokenField> & Partial<Record<ProviderTokenField, null>>;
}

/**
 * Drops the `user` field from an OAuth callback (task 2.5). Apple posts it on the first sign-in
 * with the user's name and email, and Better Auth would copy it into the query string of its
 * redirect to the GET callback, so it would end up in browser history and request logs. Nothing
 * reads it: the address comes from the ID token and names are never stored. The hook mutates
 * the parsed body and query in place, because Better Auth merges a hook's returned context
 * into the request and cannot remove a key that way.
 */
export function oauthCallbackUserDropPlugin() {
  return {
    id: 'guesshive-oauth-callback-user-drop',
    hooks: {
      before: [
        {
          matcher: (ctx: { path?: string }) => ctx.path === '/callback/:id',
          handler: createAuthMiddleware((ctx) => {
            for (const part of [ctx.body as unknown, ctx.query as unknown]) {
              if (typeof part === 'object' && part !== null && 'user' in part) {
                delete (part as Record<string, unknown>)['user'];
              }
            }
            return Promise.resolve();
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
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
