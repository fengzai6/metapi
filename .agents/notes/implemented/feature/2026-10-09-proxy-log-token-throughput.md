# Agent Note: 使用日志展示流式输出速率

Status: implemented

## Problem

使用日志展示的是首字延迟、总用时与输出 token 数，读者无法直接判断模型的生成速度。要比较同一路由下不同通道或模型的实际吐字快慢，需要手工用输出 token 数与生成时长换算，容易漏算首字等待。

## Decision

使用日志在读取时派生输出速率，不新增数据库列，也不改动接口返回结构。

口径固定为：

- 仅对 `isStream === true` 的日志计算速率，非流式展示 `--`。
- 分子取 `completionTokens`，只统计输出 token。
- 分母取 `latencyMs - firstByteLatencyMs`，即从首字节到响应结束的生成时长；生成时长不足 1s 时按 1s 计，避免用极短时长放大出数千 `tok/s`。
- `firstByteLatencyMs` 缺失、非有限值、为负，或 `completionTokens` 非正时展示 `--`。

展示位置为使用日志列表新增“速率”列，桌面表格与移动端摘要卡片同时显示，单位 `tok/s`，保留一位小数。字段来源是 `src/server/db/schema.ts` 中已有的 `proxy_logs.is_stream`、`first_byte_latency_ms`、`latency_ms`、`completion_tokens`，读取侧无需新增查询字段。

## Alternatives considered

- **新增 `tokens_per_second` 落库列** — 优点是能直接排序、筛选和参与聚合统计；代价是要同步 Drizzle schema、SQLite 迁移历史与 MySQL/Postgres 跨库 bootstrap 及生成产物，改动面远超展示需求。当前仅需只读展示，故不落库。

- **以“首个可见内容 token”作为起点** — 优点是更贴近人工感知的吐字起点；代价是要改各协议的流式解析并在解析层新增计时，误差来源更多。当前以“首字节到结束”为口径，等后续确实需要精确 TTFT 再单独立项。

- **以总用时 `latencyMs` 作为分母** — 优点是口径简单、所有请求都有值；代价是把首字等待摊进速率，慢首字的模型被系统性压低，与“从首字算到结束”的诉求不符。

## Consequences

- **收益**：日志列表直接给出可比较的流式输出速率，且零数据库改动、零接口契约改动；非流式与数据缺失场景稳定展示 `--`，不会产生误导数值。
- **代价与已知上限**：速率为读取时派生，无法用于服务端排序、筛选或历史聚合；起点是首字节而非首个内容 token，服务端发送空帧或多帧握手时会略微高估速率。生成时长不足 1s 的请求按 1s 计，速率退化为输出 token 数，属于刻意的下限保护而非精确测量。若后续需要按速率检索或统计，需重新评估落库方案。

## Verification

- `npx vitest run --root . src/web/pages/ProxyLogs.server-driven.test.tsx` 覆盖列渲染与数值。
- `npm run typecheck:web` 通过。
