import { describe, expect, it } from 'vitest';
import {
  SESSION_MAX_AGE_SECONDS,
  SESSION_TTL_SECONDS,
  cappedSessionExpiry,
} from './session-policy.js';

const DAY_MS = 86_400_000;

describe('session lifetime (task 2.7, owner decision 2026-12-03)', () => {
  it('slides 30 days and ends at most 180 days after sign-in', () => {
    expect(SESSION_TTL_SECONDS).toBe(30 * 86_400);
    expect(SESSION_MAX_AGE_SECONDS).toBe(180 * 86_400);
  });

  it('keeps an expiry within the maximum', () => {
    const createdAt = new Date(0);
    const expiresAt = new Date(100 * DAY_MS);
    expect(cappedSessionExpiry(expiresAt, createdAt)).toBe(expiresAt);
  });

  it('keeps an expiry exactly at the maximum', () => {
    const createdAt = new Date(0);
    const expiresAt = new Date(180 * DAY_MS);
    expect(cappedSessionExpiry(expiresAt, createdAt).getTime()).toBe(180 * DAY_MS);
  });

  it('caps an expiry past the maximum to 180 days after creation', () => {
    const createdAt = new Date(5 * DAY_MS);
    expect(cappedSessionExpiry(new Date(200 * DAY_MS), createdAt).getTime()).toBe(185 * DAY_MS);
  });
});
