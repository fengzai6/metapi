import { describe, expect, it, vi } from 'vitest';

const estimateProxyCostMock = vi.fn();
const buildProxyBillingDetailsMock = vi.fn();

vi.mock('./modelPricingService.js', () => ({
  estimateProxyCost: (...args: unknown[]) => estimateProxyCostMock(...args),
  buildProxyBillingDetails: (...args: unknown[]) => buildProxyBillingDetailsMock(...args),
}));

import { resolveProxyLogBilling, resolveProxyLogTotalTokens } from './proxyBilling.js';

describe('resolveProxyLogBilling', () => {
  it('adds cache tokens when upstream reports new prompt tokens and cache tokens separately', () => {
    expect(resolveProxyLogTotalTokens({
      fallbackTotalTokens: 150,
      billingDetails: {
        usage: {
          promptTokens: 120,
          billablePromptTokens: 120,
          cacheReadTokens: 1000,
          cacheCreationTokens: 40,
          completionTokens: 30,
          totalTokens: 150,
          promptTokensIncludeCache: false,
        },
      },
    })).toBe(1190);
  });

  it('does not double-count cache when upstream total already includes cache tokens', () => {
    expect(resolveProxyLogTotalTokens({
      fallbackTotalTokens: 1050,
      billingDetails: {
        usage: {
          promptTokens: 1000,
          billablePromptTokens: 1000,
          cacheReadTokens: 800,
          cacheCreationTokens: 0,
          completionTokens: 50,
          totalTokens: 1050,
          promptTokensIncludeCache: false,
        },
      },
    })).toBe(1050);
  });

  it('keeps stripped billable + cache total when prompt already includes cache', () => {
    expect(resolveProxyLogTotalTokens({
      fallbackTotalTokens: 146810,
      billingDetails: {
        usage: {
          promptTokens: 146638,
          billablePromptTokens: 1,
          cacheReadTokens: 145692,
          cacheCreationTokens: 945,
          completionTokens: 172,
          totalTokens: 146810,
          promptTokensIncludeCache: true,
        },
      },
    })).toBe(146810);
  });

  it('falls back to resolved total tokens when billing details are missing', () => {
    expect(resolveProxyLogTotalTokens({
      fallbackTotalTokens: 150,
      billingDetails: null,
    })).toBe(150);
  });

  it('uses self-log billing metadata for detail breakdown while preserving quota-derived total cost', async () => {
    estimateProxyCostMock.mockResolvedValue(0.010001);
    buildProxyBillingDetailsMock.mockResolvedValue({
      usage: {
        cacheReadTokens: 145692,
        cacheCreationTokens: 945,
        billablePromptTokens: 1,
      },
      pricing: {
        modelRatio: 2.5,
        completionRatio: 5,
        cacheRatio: 0.1,
        cacheCreationRatio: 1.25,
        groupRatio: 1,
      },
      breakdown: {
        inputPerMillion: 5,
        outputPerMillion: 25,
        cacheReadPerMillion: 0.5,
        cacheCreationPerMillion: 6.25,
        totalCost: 0.083057,
      },
    });

    const result = await resolveProxyLogBilling({
      site: {
        id: 1,
        url: 'https://anyrouter.top',
        platform: 'anyrouter',
      },
      account: {
        id: 2,
      },
      modelName: 'claude-haiku-4-5-20251001',
      parsedUsage: {
        promptTokens: 146638,
        completionTokens: 172,
        totalTokens: 146810,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        promptTokensIncludeCache: null,
      },
      resolvedUsage: {
        promptTokens: 146638,
        completionTokens: 172,
        totalTokens: 146810,
        recoveredFromSelfLog: true,
        estimatedCostFromQuota: 0.083056,
        selfLogBillingMeta: {
          modelRatio: 2.5,
          completionRatio: 5,
          cacheRatio: 0.1,
          cacheCreationRatio: 1.25,
          groupRatio: 1,
          cacheReadTokens: 145692,
          cacheCreationTokens: 945,
          promptTokensIncludeCache: true,
        },
      },
    });

    expect(estimateProxyCostMock).toHaveBeenCalledWith(expect.objectContaining({
      cacheReadTokens: 145692,
      cacheCreationTokens: 945,
      promptTokensIncludeCache: true,
      billingPricingOverride: {
        modelRatio: 2.5,
        completionRatio: 5,
        cacheRatio: 0.1,
        cacheCreationRatio: 1.25,
        groupRatio: 1,
      },
    }));
    expect(result.estimatedCost).toBe(0.083056);
    expect(result.billingDetails).toMatchObject({
      usage: {
        cacheReadTokens: 145692,
        cacheCreationTokens: 945,
        billablePromptTokens: 1,
      },
      pricing: {
        modelRatio: 2.5,
        completionRatio: 5,
        cacheRatio: 0.1,
        cacheCreationRatio: 1.25,
        groupRatio: 1,
      },
      breakdown: {
        inputPerMillion: 5,
        outputPerMillion: 25,
        cacheReadPerMillion: 0.5,
        cacheCreationPerMillion: 6.25,
        totalCost: 0.083057,
      },
    });
  });
});
