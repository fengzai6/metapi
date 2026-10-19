export function isCacheUsageIncludedInInput(input: {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  cacheInclusiveWithoutTotal?: boolean;
}): boolean {
  const cacheTokens = input.cacheReadTokens + input.cacheCreationTokens;
  if (
    cacheTokens <= 0
    || input.promptTokens <= 0
    || input.promptTokens < cacheTokens
  ) {
    return false;
  }

  if (input.totalTokens <= 0) {
    return input.cacheInclusiveWithoutTotal === true
      && input.cacheCreationTokens <= 0;
  }
  return input.totalTokens <= input.promptTokens + input.completionTokens;
}
