import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  countLookups: vi.fn(),
  countSince: vi.fn(),
  countCountries: vi.fn(),
  topCountryCodes: vi.fn(),
}));

vi.mock('./db', () => db);

import { getFeedStats, resetFeedStatsCache } from './feed-stats';

describe('getFeedStats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetFeedStatsCache();
    db.countLookups.mockReturnValue(10);
    db.countSince.mockReturnValue(2);
    db.countCountries.mockReturnValue(1);
    db.topCountryCodes.mockReturnValue([{ iso: 'US', count: 2 }]);
  });

  it('caches counts for 30 seconds and refreshes afterwards', () => {
    const first = getFeedStats(1_000);
    expect(first.total).toBe(10);
    expect(first.ranges['24h']).toEqual({
      count: 2,
      countries: 1,
      topCountries: [{ iso: 'US', count: 2 }],
    });
    expect(db.countLookups).toHaveBeenCalledTimes(1);

    db.countLookups.mockReturnValue(20);
    const cached = getFeedStats(1_000 + 29_999);
    expect(cached).toBe(first);
    expect(db.countLookups).toHaveBeenCalledTimes(1);

    const refreshed = getFeedStats(1_000 + 30_000);
    expect(refreshed.total).toBe(20);
    expect(db.countLookups).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failed database read', () => {
    db.countLookups.mockImplementationOnce(() => {
      throw new Error('db down');
    });

    expect(() => getFeedStats(1_000)).toThrow('db down');
    expect(getFeedStats(1_000).total).toBe(10);
  });
});
