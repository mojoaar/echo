import { countCountries, countLookups, countSince, topCountryCodes } from './db';
import type { FeedRanges } from '@/components/ui/FeedStats';

export interface FeedStats {
  total: number;
  ranges: FeedRanges;
}

const FEED_STATS_CACHE_MS = 30_000;
const DAY_MS = 86_400_000;
let cachedFeedStats: { expiresAt: number; value: FeedStats } | null = null;

export function getFeedStats(now = Date.now()): FeedStats {
  if (cachedFeedStats && cachedFeedStats.expiresAt > now) return cachedFeedStats.value;
  const total = countLookups();
  const value: FeedStats = {
    total,
    ranges: {
      '24h': {
        count: countSince(now - DAY_MS),
        countries: countCountries(now - DAY_MS),
        topCountries: topCountryCodes(12, now - DAY_MS),
      },
      '7d': {
        count: countSince(now - 7 * DAY_MS),
        countries: countCountries(now - 7 * DAY_MS),
        topCountries: topCountryCodes(12, now - 7 * DAY_MS),
      },
      '30d': {
        count: countSince(now - 30 * DAY_MS),
        countries: countCountries(now - 30 * DAY_MS),
        topCountries: topCountryCodes(12, now - 30 * DAY_MS),
      },
      all: {
        count: total,
        countries: countCountries(),
        topCountries: topCountryCodes(12),
      },
    },
  };
  cachedFeedStats = { expiresAt: now + FEED_STATS_CACHE_MS, value };
  return value;
}

export function emptyFeedStats(): FeedStats {
  const emptyRange = () => ({ count: 0, countries: 0, topCountries: [] });
  return {
    total: 0,
    ranges: { '24h': emptyRange(), '7d': emptyRange(), '30d': emptyRange(), all: emptyRange() },
  };
}

export function resetFeedStatsCache(): void {
  cachedFeedStats = null;
}
