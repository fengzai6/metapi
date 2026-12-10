import '../test-fixtures/isolatedDb.js';
import { parseTokenRouteRegexPattern } from '../../shared/tokenRoutePatterns.js';
import { describe, expect, it } from 'vitest';
import { filterRecentlyFailedCandidates, isChannelRecentlyFailed, matchesModelPattern } from './tokenRouter.js';

type Candidate = {
  channel: {
    failCount?: number | null;
    lastFailAt?: string | null;
  };
  id: string;
};

describe('filterRecentlyFailedCandidates', () => {
  it('rejects unsafe nested-quantifier regex route patterns', () => {
    expect(parseTokenRouteRegexPattern('re:(?=claude)').regex).toBeNull();
    expect(matchesModelPattern('claude-sonnet-4-6', 're:(?=claude)')).toBe(false);
  });

  it('keeps recent ordinary failures eligible', () => {
    const nowMs = Date.now();
    expect(isChannelRecentlyFailed({
      failCount: 1,
      lastFailAt: new Date(nowMs - 20 * 1000).toISOString(),
    }, nowMs)).toBe(false);
  });

  it('does not avoid failures by fibonacci-style backoff', () => {
    const nowMs = Date.now();
    expect(isChannelRecentlyFailed({
      failCount: 4,
      lastFailAt: new Date(nowMs - 40 * 1000).toISOString(),
    }, nowMs)).toBe(false);
    expect(isChannelRecentlyFailed({
      failCount: 4,
      lastFailAt: new Date(nowMs - 50 * 1000).toISOString(),
    }, nowMs)).toBe(false);
  });

  it('keeps all ordinary failure candidates eligible', () => {
    const nowMs = Date.now();
    const candidates: Candidate[] = [
      {
        id: 'failed',
        channel: {
          failCount: 2,
          lastFailAt: new Date(nowMs - 30 * 1000).toISOString(),
        },
      },
      {
        id: 'healthy',
        channel: {
          failCount: 0,
          lastFailAt: null,
        },
      },
    ];

    const result = filterRecentlyFailedCandidates(candidates, nowMs, 600);
    expect(result.map((c) => c.id).sort()).toEqual(['failed', 'healthy']);
  });

  it('keeps all channels when all channels failed recently', () => {
    const nowMs = Date.now();
    const candidates: Candidate[] = [
      {
        id: 'a',
        channel: {
          failCount: 1,
          lastFailAt: new Date(nowMs - 20 * 1000).toISOString(),
        },
      },
      {
        id: 'b',
        channel: {
          failCount: 3,
          lastFailAt: new Date(nowMs - 40 * 1000).toISOString(),
        },
      },
    ];

    const result = filterRecentlyFailedCandidates(candidates, nowMs, 600);
    expect(result.map((c) => c.id).sort()).toEqual(['a', 'b']);
  });

  it('keeps all candidates eligible when avoidSec is omitted', () => {
    const nowMs = Date.now();
    const candidates: Candidate[] = [
      {
        id: 'recent-failure',
        channel: {
          failCount: 3,
          lastFailAt: new Date(nowMs - 5 * 1000).toISOString(),
        },
      },
      {
        id: 'healthy',
        channel: {
          failCount: 0,
          lastFailAt: null,
        },
      },
    ];

    const result = filterRecentlyFailedCandidates(candidates, nowMs);
    expect(result.map((candidate) => candidate.id).sort()).toEqual(['healthy', 'recent-failure']);
  });

  it('does not penalize stale failures outside the avoidance window', () => {
    const nowMs = Date.now();
    const candidates: Candidate[] = [
      {
        id: 'stale-failure',
        channel: {
          failCount: 5,
          lastFailAt: new Date(nowMs - 20 * 60 * 1000).toISOString(),
        },
      },
      {
        id: 'healthy',
        channel: {
          failCount: 0,
          lastFailAt: null,
        },
      },
    ];

    const result = filterRecentlyFailedCandidates(candidates, nowMs, 600);
    expect(result.map((c) => c.id).sort()).toEqual(['healthy', 'stale-failure']);
  });
});
