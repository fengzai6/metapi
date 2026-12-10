function toPositiveInt(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.round(n));
}

export function resolveProxyLogTotalTokens(input: {
  billingDetails?: unknown;
  fallbackTotalTokens?: number | null;
}): number | null {
  const fallback = typeof input.fallbackTotalTokens === 'number'
    && Number.isFinite(input.fallbackTotalTokens)
    ? Math.max(0, Math.round(input.fallbackTotalTokens))
    : null;
  const detail = input.billingDetails;
  if (!detail || typeof detail !== 'object') return fallback;

  const usage = (detail as { usage?: unknown }).usage;
  if (!usage || typeof usage !== 'object') return fallback;

  const usageRecord = usage as Record<string, unknown>;
  const billablePromptTokens = toPositiveInt(usageRecord.billablePromptTokens);
  const cacheReadTokens = toPositiveInt(usageRecord.cacheReadTokens);
  const cacheCreationTokens = toPositiveInt(usageRecord.cacheCreationTokens);
  const completionTokens = toPositiveInt(usageRecord.completionTokens);
  const promptTokens = toPositiveInt(usageRecord.promptTokens);
  const reportedTotalTokens = toPositiveInt(usageRecord.totalTokens);
  const partsTotal = billablePromptTokens
    + cacheReadTokens
    + cacheCreationTokens
    + completionTokens;

  if (partsTotal <= 0) return fallback;

  // Defense: exclusive flag but numbers already look cache-inclusive (prompt covers cache,
  // reported total is just prompt+completion). Don't double-add cache on top.
  if (
    usageRecord.promptTokensIncludeCache === false
    && (cacheReadTokens > 0 || cacheCreationTokens > 0)
    && promptTokens > 0
    && promptTokens >= cacheReadTokens
    && reportedTotalTokens > 0
    && reportedTotalTokens <= promptTokens + completionTokens
    && partsTotal > reportedTotalTokens
  ) {
    return reportedTotalTokens;
  }

  return partsTotal;
}
