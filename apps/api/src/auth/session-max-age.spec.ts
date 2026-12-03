import { describe, expect, it } from 'vitest';
import {
  getSessionMayRefresh,
  refreshWouldOnlyRepeatCap,
  sessionMaxAgePlugin,
} from './session-max-age.js';

const DAY_MS = 86_400_000;
const createdAt = new Date(0);
const cap = new Date(180 * DAY_MS);

describe('refreshWouldOnlyRepeatCap (task 2.7)', () => {
  it('skips a refresh of a session already at its cap', () => {
    expect(refreshWouldOnlyRepeatCap({ createdAt, expiresAt: cap })).toBe(true);
  });

  it('refreshes a session below its cap', () => {
    expect(refreshWouldOnlyRepeatCap({ createdAt, expiresAt: new Date(cap.getTime() - 1) })).toBe(
      false,
    );
  });

  it('refreshes a session past its cap, so the refresh caps it down', () => {
    expect(refreshWouldOnlyRepeatCap({ createdAt, expiresAt: new Date(cap.getTime() + 1) })).toBe(
      false,
    );
  });

  it('only runs on get-session', () => {
    const [hook] = sessionMaxAgePlugin().hooks.before;
    expect(hook?.matcher({ path: '/get-session' })).toBe(true);
    expect(hook?.matcher({ path: '/sign-out' })).toBe(false);
    expect(hook?.matcher({})).toBe(false);
  });

  it('spends no lookup on get-session calls that cannot refresh (SessionMiddleware)', () => {
    expect(getSessionMayRefresh({ path: '/get-session', query: { disableRefresh: true } })).toBe(
      false,
    );
    expect(getSessionMayRefresh({ path: '/get-session', query: { disableRefresh: 'true' } })).toBe(
      false,
    );
    expect(getSessionMayRefresh({ path: '/get-session', query: {} })).toBe(true);
    expect(getSessionMayRefresh({ path: '/get-session' })).toBe(true);
  });
});
