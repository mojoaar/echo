import { describe, expect, it } from 'vitest';
import { seasonalEffectFor } from './seasonal';

describe('seasonalEffectFor', () => {
  it('returns snow for December days before the 31st', () => {
    expect(seasonalEffectFor(new Date(2026, 11, 1, 12))).toBe('snow');
    expect(seasonalEffectFor(new Date(2026, 11, 30, 23))).toBe('snow');
  });

  it('returns fireworks on December 31', () => {
    expect(seasonalEffectFor(new Date(2026, 11, 31, 0))).toBe('fireworks');
    expect(seasonalEffectFor(new Date(2026, 11, 31, 23))).toBe('fireworks');
  });

  it('returns null outside December', () => {
    expect(seasonalEffectFor(new Date(2026, 10, 30, 12))).toBeNull();
    expect(seasonalEffectFor(new Date(2027, 0, 1, 0))).toBeNull();
  });
});
