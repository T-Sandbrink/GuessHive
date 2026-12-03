import { describe, expect, it } from 'vitest';
import type { ApiEnv } from '../env.js';
import {
  oauthCallbackUserDropPlugin,
  PROVIDER_TOKEN_FIELDS,
  socialProviders,
  withoutProviderTokens,
} from './social-providers.js';

const base = {
  NODE_ENV: 'development',
  BETTER_AUTH_SECRET: 'development-only-better-auth-secret-not-for-production',
  BETTER_AUTH_URL: 'http://localhost:5173',
} as ApiEnv;
const ID = '1234567890-abc.apps.googleusercontent.com';
const SECRET = 'GOCSPX-a-google-client-secret';

describe('socialProviders (task 2.4)', () => {
  it('configures no provider without Google credentials', () => {
    expect(socialProviders(base)).toEqual({});
  });

  it.each([
    ['only the id', { GOOGLE_CLIENT_ID: ID }],
    ['only the secret', { GOOGLE_CLIENT_SECRET: SECRET }],
  ])('configures no provider with %s (loadEnv refuses this; defence in depth)', (_l, half) => {
    expect(socialProviders({ ...base, ...half })).toEqual({});
  });

  it('switches Google on with both credentials, asking only for openid and email', () => {
    const providers = socialProviders({
      ...base,
      GOOGLE_CLIENT_ID: ID,
      GOOGLE_CLIENT_SECRET: SECRET,
    });
    expect(Object.keys(providers)).toEqual(['google']);
    expect(providers.google).toEqual({
      clientId: ID,
      clientSecret: SECRET,
      disableDefaultScope: true,
      scope: ['openid', 'email'],
      disableIdTokenSignIn: true,
    });
  });

  it('never asks for the profile scope (no name or photo)', () => {
    const google = socialProviders({ ...base, GOOGLE_CLIENT_ID: ID, GOOGLE_CLIENT_SECRET: SECRET })
      .google as { scope?: string[]; disableDefaultScope?: boolean } | undefined;
    expect(google?.scope).not.toContain('profile');
    // Without disableDefaultScope Better Auth would add "email profile openid" on its own.
    expect(google?.disableDefaultScope).toBe(true);
  });

  it('switches Apple on with both credentials, asking only for email (task 2.5)', () => {
    const providers = socialProviders({
      ...base,
      APPLE_CLIENT_ID: 'com.guesshive.web',
      APPLE_CLIENT_SECRET: 'h.p.s',
    });
    expect(Object.keys(providers)).toEqual(['apple']);
    expect(providers.apple).toEqual({
      clientId: 'com.guesshive.web',
      clientSecret: 'h.p.s',
      disableDefaultScope: true,
      scope: ['email'],
      disableIdTokenSignIn: true,
    });
  });

  it('configures Google and Apple side by side', () => {
    const providers = socialProviders({
      ...base,
      GOOGLE_CLIENT_ID: ID,
      GOOGLE_CLIENT_SECRET: SECRET,
      APPLE_CLIENT_ID: 'com.guesshive.web',
      APPLE_CLIENT_SECRET: 'h.p.s',
    });
    expect(Object.keys(providers).sort()).toEqual(['apple', 'google']);
  });

  it.each([
    ['only the Apple id', { APPLE_CLIENT_ID: 'com.guesshive.web' }],
    ['only the Apple secret', { APPLE_CLIENT_SECRET: 'h.p.s' }],
  ])('configures no provider with %s (loadEnv refuses this)', (_l, half) => {
    expect(socialProviders({ ...base, ...half })).toEqual({});
  });

  it('returns a fresh object on every call', () => {
    const env = { ...base, GOOGLE_CLIENT_ID: ID, GOOGLE_CLIENT_SECRET: SECRET };
    expect(socialProviders(env)).not.toBe(socialProviders(env));
  });
});

describe('withoutProviderTokens (task 2.4)', () => {
  const tokens = {
    accessToken: 'ya29.access',
    refreshToken: '1//refresh',
    idToken: 'eyJ.id.token',
    accessTokenExpiresAt: new Date('2026-12-03T12:00:00Z'),
    refreshTokenExpiresAt: new Date('2027-06-03T12:00:00Z'),
  };

  it('lists exactly the five token columns of Account', () => {
    expect([...PROVIDER_TOKEN_FIELDS].sort()).toEqual(
      [
        'accessToken',
        'accessTokenExpiresAt',
        'idToken',
        'refreshToken',
        'refreshTokenExpiresAt',
      ].sort(),
    );
  });

  it('nulls every token on create and keeps the other fields', () => {
    const account = {
      providerId: 'google',
      accountId: '1098765',
      userId: 'u1',
      scope: 'openid,email',
      ...tokens,
    };
    expect(withoutProviderTokens(account, 'create')).toEqual({
      providerId: 'google',
      accountId: '1098765',
      userId: 'u1',
      scope: 'openid,email',
      accessToken: null,
      refreshToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    });
  });

  it('sets every token column to null on create, also when the input has none', () => {
    const result = withoutProviderTokens({ providerId: 'google', accountId: '1' }, 'create');
    for (const field of PROVIDER_TOKEN_FIELDS) {
      expect(result).toHaveProperty(field, null);
    }
  });

  it('nulls only the token columns being written on update', () => {
    const result = withoutProviderTokens(
      { providerId: 'google', idToken: tokens.idToken, accessToken: tokens.accessToken },
      'update',
    );
    expect(result).toEqual({ providerId: 'google', idToken: null, accessToken: null });
    expect(result).not.toHaveProperty('refreshToken');
    expect(result).not.toHaveProperty('accessTokenExpiresAt');
    expect(result).not.toHaveProperty('refreshTokenExpiresAt');
  });

  it('nulls a token key that is present but undefined on update', () => {
    expect(withoutProviderTokens({ refreshToken: undefined }, 'update')).toEqual({
      refreshToken: null,
    });
  });

  it('adds nothing to an update without token columns (e.g. a password change)', () => {
    expect(withoutProviderTokens({ password: 'scrypt-hash' }, 'update')).toEqual({
      password: 'scrypt-hash',
    });
    expect(withoutProviderTokens({}, 'update')).toEqual({});
  });

  it('leaves the password hash of a credential account untouched', () => {
    const credential = {
      providerId: 'credential',
      accountId: 'u1',
      userId: 'u1',
      password: 'salt:hash',
    };
    expect(withoutProviderTokens(credential, 'create')).toMatchObject({
      password: 'salt:hash',
      providerId: 'credential',
    });
    expect(withoutProviderTokens({ password: 'salt:new' }, 'update')).toEqual({
      password: 'salt:new',
    });
  });

  it('keeps the Apple refresh token on create and nulls the other tokens (task 2.5)', () => {
    expect(
      withoutProviderTokens({ providerId: 'apple', accountId: 's', ...tokens }, 'create'),
    ).toEqual({
      providerId: 'apple',
      accountId: 's',
      accessToken: null,
      refreshToken: tokens.refreshToken,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    });
  });

  it('stores null for an Apple account created without a refresh token', () => {
    expect(withoutProviderTokens({ providerId: 'apple' }, 'create')).toHaveProperty(
      'refreshToken',
      null,
    );
  });

  it('keeps the Apple refresh token on an update that names Apple', () => {
    expect(
      withoutProviderTokens(
        { providerId: 'apple', refreshToken: tokens.refreshToken, idToken: tokens.idToken },
        'update',
      ),
    ).toEqual({ providerId: 'apple', refreshToken: tokens.refreshToken, idToken: null });
  });

  it('drops a refresh token on an update without providerId, and for any other provider', () => {
    expect(withoutProviderTokens({ refreshToken: tokens.refreshToken }, 'update')).toEqual({
      refreshToken: null,
    });
    for (const providerId of ['google', 'credential', 'Apple', 'apple ']) {
      expect(
        withoutProviderTokens({ providerId, refreshToken: tokens.refreshToken }, 'create'),
      ).toHaveProperty('refreshToken', null);
    }
  });

  it('does not mutate its input', () => {
    const account = { providerId: 'google', ...tokens };
    const snapshot = { ...account };
    withoutProviderTokens(account, 'create');
    withoutProviderTokens(account, 'update');
    expect(account).toEqual(snapshot);
  });
});

describe('oauthCallbackUserDropPlugin (task 2.5)', () => {
  const plugin = oauthCallbackUserDropPlugin();
  const hook = plugin.hooks.before[0];

  it('matches only the OAuth callback route', () => {
    expect(hook?.matcher({ path: '/callback/:id' })).toBe(true);
    expect(hook?.matcher({ path: '/sign-in/social' })).toBe(false);
    expect(hook?.matcher({})).toBe(false);
  });

  /** Runs the hook's handler the way Better Auth would, on a minimal endpoint context. */
  async function run(body: unknown, query: unknown) {
    const ctx = { body, query, path: '/callback/:id', context: {}, headers: new Headers() };
    await (hook?.handler as unknown as (c: typeof ctx) => Promise<unknown>)(ctx);
    return ctx;
  }

  it('removes user from body and query and leaves the other keys alone', async () => {
    const body = { code: 'c', state: 's', user: '{"name":{}}' };
    const query = { code: 'c', user: 'x', iss: 'https://appleid.apple.com' };
    await run(body, query);
    expect(body).toEqual({ code: 'c', state: 's' });
    expect(query).toEqual({ code: 'c', iss: 'https://appleid.apple.com' });
  });

  it.each([
    ['no body or query', undefined, undefined],
    ['null parts', null, null],
    ['a string body', 'code=c&user=x', {}],
  ])('does not throw with %s', async (_label, body, query) => {
    await expect(run(body, query)).resolves.toBeDefined();
  });
});
