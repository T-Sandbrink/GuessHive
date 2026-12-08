import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from '../env.js';
import { hashIp } from '../rate-limit/ip-hash.js';
import {
  RateLimitStorageUnavailableError,
  type RedisThrottlerStorage,
} from '../rate-limit/redis-throttler.storage.js';
import { AUTH_RATE_LIMITS, hashEmail } from './auth-rate-limit.js';
import { AUTH_THROTTLER, AuthRateLimiter } from './auth-rate-limiter.service.js';

const SECRET = 'test-only-ip-hash-secret-0123456789abcdef';
const env = { IP_HASH_SECRET: SECRET } as ApiEnv;
const LIMIT = AUTH_RATE_LIMITS['/sign-in/email'].client;

type Increment = RedisThrottlerStorage['increment'];

function setup(increment: Increment) {
  const fn = vi.fn<Increment>(increment);
  const limiter = new AuthRateLimiter({ increment: fn } as unknown as RedisThrottlerStorage, env);
  return { limiter, increment: fn };
}

const record = (isBlocked: boolean, timeToBlockExpire = 0) =>
  Promise.resolve({ totalHits: 1, timeToExpire: 900, isBlocked, timeToBlockExpire });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AuthRateLimiter (task 2.10)', () => {
  it('tracks every request by IP hash only, even with a user on it', () => {
    const { limiter } = setup(() => record(false));
    const expected = `ip:${hashIp(SECRET, '203.0.113.7')}`;
    expect(limiter.contextFor({ ip: '203.0.113.7' }).ipTracker).toBe(expected);
    const withUser = { ip: '203.0.113.7', user: { id: 'u-1' } };
    expect(limiter.contextFor(withUser).ipTracker).toBe(expected);
    expect(limiter.contextFor({}).ipTracker).toBe(`ip:${hashIp(SECRET, 'unknown')}`);
  });

  it('hashes emails with IP_HASH_SECRET, per address or per mailbox', () => {
    const { limiter } = setup(() => record(false));
    const context = limiter.contextFor({});
    expect(context.hashEmail('Jan+x@GuessHive.test', false)).toBe(
      hashEmail(SECRET, 'jan+x@guesshive.test'),
    );
    expect(context.hashEmail('Jan+x@GuessHive.test', true)).toBe(
      hashEmail(SECRET, 'jan@guesshive.test', true),
    );
  });

  it('counts on the storage under the auth throttler with the limit values', async () => {
    const { limiter, increment } = setup(() => record(false));
    await expect(limiter.contextFor({}).count('sign-in-email:ip:abc', LIMIT)).resolves.toEqual({
      allowed: true,
    });
    expect(increment).toHaveBeenCalledExactlyOnceWith(
      'sign-in-email:ip:abc',
      LIMIT.ttlMs,
      LIMIT.limit,
      LIMIT.blockMs,
      AUTH_THROTTLER,
    );
    expect(AUTH_THROTTLER).toBe('auth');
  });

  it('reports a block with the seconds left on it', async () => {
    const { limiter } = setup(() => record(true, 731));
    await expect(limiter.contextFor({}).count('k', LIMIT)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 731,
    });
  });

  it('reports unavailable storage, and warns once per interval without the key', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { limiter } = setup(() =>
      Promise.reject(new RateLimitStorageUnavailableError('ECONNREFUSED')),
    );
    const context = limiter.contextFor({});
    await expect(context.count('mail:email:secret-key', LIMIT)).resolves.toEqual({
      unavailable: true,
    });
    await expect(context.count('mail:email:secret-key', LIMIT)).resolves.toEqual({
      unavailable: true,
    });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      'Rate-limit storage unavailable (ECONNREFUSED); refusing auth requests',
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-key');
  });

  it('rethrows any other storage error', async () => {
    const boom = new Error('boom');
    const { limiter } = setup(() => Promise.reject(boom));
    await expect(limiter.contextFor({}).count('k', LIMIT)).rejects.toBe(boom);
  });
});
