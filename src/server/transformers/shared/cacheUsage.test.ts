import { describe, expect, it } from 'vitest';

import { isCacheUsageIncludedInInput } from './cacheUsage.js';

describe('isCacheUsageIncludedInInput', () => {
  it('allows callers to mark cache-inclusive input when total is absent', () => {
    expect(isCacheUsageIncludedInInput({
      promptTokens: 175358,
      completionTokens: 56,
      totalTokens: 0,
      cacheReadTokens: 153216,
      cacheCreationTokens: 0,
      cacheInclusiveWithoutTotal: true,
    })).toBe(true);
  });

  it('does not require prompt to cover only cache-read when cache creation is present', () => {
    expect(isCacheUsageIncludedInInput({
      promptTokens: 1516,
      completionTokens: 56,
      totalTokens: 0,
      cacheReadTokens: 153216,
      cacheCreationTokens: 8,
      cacheInclusiveWithoutTotal: true,
    })).toBe(false);
  });

  it('uses a consistent total to confirm cache-inclusive input', () => {
    expect(isCacheUsageIncludedInInput({
      promptTokens: 1000,
      completionTokens: 50,
      totalTokens: 1050,
      cacheReadTokens: 800,
      cacheCreationTokens: 0,
    })).toBe(true);
  });

  it('keeps input exclusive by default when total is absent', () => {
    expect(isCacheUsageIncludedInInput({
      promptTokens: 175358,
      completionTokens: 56,
      totalTokens: 0,
      cacheReadTokens: 153216,
      cacheCreationTokens: 0,
    })).toBe(false);
  });
});
