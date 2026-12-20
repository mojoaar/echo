import { describe, expect, it } from 'vitest';
import { rateLimitMessage } from './http-messages';

describe('rateLimitMessage', () => {
  it('uses Retry-After seconds when available', () => {
    expect(rateLimitMessage('12')).toBe('Rate limited. Try again in 12s.');
    expect(rateLimitMessage('1.2')).toBe('Rate limited. Try again in 2s.');
  });

  it('falls back when the header is missing or invalid', () => {
    expect(rateLimitMessage(null)).toBe('Rate limited. Try again shortly.');
    expect(rateLimitMessage('0')).toBe('Rate limited. Try again shortly.');
    expect(rateLimitMessage('soon')).toBe('Rate limited. Try again shortly.');
  });
});
