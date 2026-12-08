import { Inject, Injectable, Logger } from '@nestjs/common';
import { API_ENV } from '../config/config.module.js';
import type { ApiEnv } from '../env.js';
import { clientTracker } from '../rate-limit/client-tracker.js';
import {
  RateLimitStorageUnavailableError,
  RedisThrottlerStorage,
} from '../rate-limit/redis-throttler.storage.js';
import { throttled } from '../redis/redis-errors.js';
import {
  type AuthLimit,
  type AuthLimitOutcome,
  type AuthRequestContext,
  hashEmail,
} from './auth-rate-limit.js';

/** Throttler name of the auth limits in Redis keys (`gh:rl:{auth:<bucket>:<key>}`). */
export const AUTH_THROTTLER = 'auth';

/**
 * Builds the per-request context the auth rate-limit plugin reads (task 2.10): who the client is
 * and a counter on the shared Redis rate-limit storage.
 */
@Injectable()
export class AuthRateLimiter {
  private readonly warnUnavailable: (message: string) => void;

  constructor(
    private readonly storage: RedisThrottlerStorage,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {
    const logger = new Logger('AuthRateLimit');
    this.warnUnavailable = throttled((message) => {
      logger.warn(message);
    });
  }

  /** The context for one request (`req.user` and `req.ip` as SessionMiddleware left them). */
  contextFor(req: Record<string, unknown>): AuthRequestContext {
    const secret = this.env.IP_HASH_SECRET;
    return {
      tracker: clientTracker(req, secret),
      hashEmail: (email) => hashEmail(secret, email),
      count: (key, limit) => this.count(key, limit),
    };
  }

  private async count(key: string, limit: AuthLimit): Promise<AuthLimitOutcome> {
    try {
      const record = await this.storage.increment(
        key,
        limit.ttlMs,
        limit.limit,
        limit.blockMs,
        AUTH_THROTTLER,
      );
      return record.isBlocked
        ? { allowed: false, retryAfterSeconds: record.timeToBlockExpire }
        : { allowed: true };
    } catch (error) {
      if (!(error instanceof RateLimitStorageUnavailableError)) {
        throw error;
      }
      this.warnUnavailable(
        `Rate-limit storage unavailable (${error.code}); refusing auth requests`,
      );
      return { unavailable: true };
    }
  }
}
