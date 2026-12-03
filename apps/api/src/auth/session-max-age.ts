import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware, setShouldSkipSessionRefresh } from 'better-auth/api';
import { SESSION_MAX_AGE_SECONDS } from './session-policy.js';

/** The session fields the refresh decision reads. */
export interface SessionTimes {
  createdAt: Date;
  expiresAt: Date;
}

/**
 * True when a get-session refresh would change nothing: the session already expires exactly at
 * its 180-day maximum, so the capped refresh would write the same expiry again. Better Auth
 * would otherwise refresh on every call in the last 29 days (its rule compares the expiry with
 * the sliding 30 days), one write per page view instead of at most one per day.
 */
export function refreshWouldOnlyRepeatCap(session: SessionTimes): boolean {
  const max = session.createdAt.getTime() + SESSION_MAX_AGE_SECONDS * 1000;
  return session.expiresAt.getTime() === max;
}

/**
 * Whether a get-session call can refresh at all. `disableRefresh` (SessionMiddleware sets it on
 * every api request) never refreshes, so the hook must not spend a lookup there.
 */
export function getSessionMayRefresh(ctx: { path?: string; query?: unknown }): boolean {
  if (ctx.path !== '/get-session') {
    return false;
  }
  const query = ctx.query as { disableRefresh?: unknown } | undefined;
  return !query?.disableRefresh;
}

/**
 * Keeps the "at most one write per day" promise for sessions at their 180-day maximum (task
 * 2.7): on `/get-session` it looks the session up and, when a refresh would only repeat the cap,
 * tells Better Auth to skip it. The cap itself lives in the session update hook.
 */
export function sessionMaxAgePlugin() {
  return {
    id: 'guesshive-session-max-age',
    hooks: {
      before: [
        {
          matcher: getSessionMayRefresh,
          handler: createAuthMiddleware(async (ctx) => {
            const token = await ctx.getSignedCookie(
              ctx.context.authCookies.sessionToken.name,
              ctx.context.secret,
            );
            if (!token) {
              return;
            }
            // "Don't remember me" sessions are never refreshed either.
            const dontRemember = await ctx.getSignedCookie(
              ctx.context.authCookies.dontRememberToken.name,
              ctx.context.secret,
            );
            if (dontRemember) {
              return;
            }
            const found = await ctx.context.internalAdapter.findSession(token);
            if (found && refreshWouldOnlyRepeatCap(found.session)) {
              await setShouldSkipSessionRefresh(true);
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
