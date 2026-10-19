# Agent Note: 兼容上游的缓存包含式输入用量

Status: implemented

## Problem

部分 Anthropic Messages 兼容上游在流式响应中同时返回 `input_tokens` 与 `cache_read_input_tokens`，其中 `input_tokens` 已包含缓存命中量，且不返回 `total_tokens`。全局 usage 解析器按 Anthropic 原生语义将其视为缓存排他，随后合成下游 OpenAI usage 时再加一次缓存，使 Codex 收到 328,574 的输入用量而不是 175,358，并因接近 380,000 上下文窗口而提前压缩。实际计费已按缓存拆分，不应随显示用量翻倍。

## Decision

缓存包含关系由 `src/server/transformers/shared/cacheUsage.ts` 统一判定，供全局 proxy usage、OpenAI chat 流转换和 Anthropic usage 汇总共同使用。

- `input_tokens` 或 `prompt_tokens` 大于 `cache_read_input_tokens`、没有 cache creation 且 `total_tokens` 缺失时，按缓存已包含处理。
- 输入不大于缓存命中量，或存在 cache creation 时，按 Anthropic 原生缓存排他处理，`promptTokensIncludingCache = input + cacheRead + cacheCreation`。
- 显式 `total_tokens` 存在时，只有输入覆盖全部缓存且 `total <= input + completion` 才确认缓存已包含。
- 下游 OpenAI usage 中，`prompt_tokens` 是包含缓存的总输入，`prompt_tokens_details.cached_tokens` 是其中的缓存子集，`total_tokens = prompt_tokens + completion_tokens`。
- 计费继续将缓存作为输入的拆分项：事故请求的 `billablePromptTokens = 175358 - 153216 = 22142`，缓存命中量仍为 153,216。

## Alternatives considered

- **缺失 total 时一律按 Anthropic 缓存排他处理** — 优点是完全遵循 Anthropic 官方字段语义；代价是无法兼容事故中的上游，Codex 会继续收到约两倍输入并提前压缩。当前只对无 cache creation 的输入大于缓存 READ 场景做兼容判断。
- **缺失 total 时一律按缓存包含处理** — 优点是可修复该兼容上游；代价是破坏原生 Anthropic 的常规响应，例如 `input=1516`、`cache=153216` 时会被错误截成负的新输入。当前保留原生路径。
- **只在 OpenAI chat 序列化处减去缓存** — 优点是最小范围改动；代价是日志、计费与 Codex 其它流式路径仍可能保留错误语义，无法形成统一契约。

## Consequences

- **收益**：同一 usage 快照在日志、计费和下游协议转换中使用一致的包含关系；事故请求的 Codex 输入恢复到 175,358，缓存仍作为 153,216 的子集展示，实际费用口径保持 22,142 + 153,216 + 56。
- **代价与已知上限**：兼容判断依赖上游未省略 `input_tokens`、未返回 cache creation，且缓存 READ 小于输入总量；若上游既不提供 total 又让输入与缓存量关系产生歧义，仍需增加显式包含标记。该规则同时覆盖流式与非流式解析路径。

## Verification

- `npx vitest run --root . src/server/routes/proxy/chat.stream.test.ts` 覆盖事故形态的端到端 SSE 输出。
- `npx vitest run --root . src/server/services/proxyUsageParser.test.ts src/server/transformers/anthropic/messages/usage.test.ts src/server/transformers/openai/chat/index.test.ts src/server/services/modelPricingService.test.ts` 覆盖兼容、原生排他与计费口径。
