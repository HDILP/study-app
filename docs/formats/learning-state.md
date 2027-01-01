# 学习状态文件格式

本文件定义复习应用导出与导入的学习状态文件格式，schema 为 `study-app/learning-state@1`。它是手动机跨设备传递学习状态的载体（见 ADR-0008），也是第三方客户端接入的公开接口。

学习状态文件是一个 UTF-8 编码的 JSON 对象。复习记录是学习状态的唯一真相来源：文件不保存调度结果，客户端导入后应按复习记录重放调度器得到每个复习单元的到期时间。

## 顶层字段

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `schema` | string | 是 | 固定为 `study-app/learning-state@1`。不支持的值必须拒绝导入 |
| `exportedAt` | string | 是 | 文件导出时间，带时区的 ISO 8601 时间戳 |
| `pack` | object | 是 | 导出时对应的内容包标识，见下文 |
| `reviews` | array | 是 | 全部复习记录（`ReviewRecord`），可以为空数组 |
| `characterErrors` | array | 否 | 全部错字记录（`CharacterError`）。没有错字时省略该字段；允许为空数组 |
| `walkPositions` | array | 否 | 逐篇推进的推进位置（`WalkPosition`）。没有位置时省略该字段；允许为空数组 |
| `settings` | object | 否 | 学习者设置（`StudySettings`）。没有设置时省略该字段 |

`pack` 对象：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | string | 是 | 内容包 id，非空字符串 |
| `version` | string | 是 | 内容包版本，非空字符串 |

`pack` 记录这份学习状态是在哪个内容包（及版本）上产生的。学习状态里的复习单元 id 引用内容包中的单元；内容包更新后若复习单元 id 发生变化，应通过内容包的 id 迁移映射对齐，而不是丢弃复习记录（内容包格式由内容包任务另行定义，见 `docs/formats/content-pack.md`）。

## 复习记录

`reviews` 的每一项：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `unitId` | string | 是 | 复习单元 id，非空字符串，例如 `chinese/bx1/u1/jing-ye-si/s1` |
| `reviewedAt` | string | 是 | 复习发生时间，带时区的 ISO 8601 时间戳 |
| `rating` | string | 是 | 评分，取值见下表 |

评分（`rating`）枚举：

| 值 | 含义 | 调度器映射 |
| --- | --- | --- |
| `remember` | 记得 | FSRS `Good` |
| `forgot` | 不记得 | FSRS `Again` |
| `wrong` | 答错 | FSRS `Again` |

`wrong` 绝不能映射到 FSRS `Hard`：`Hard` 的语义是回忆正确。调度器从同一复习单元的 `reviews` 按 `reviewedAt` 升序（时间相同保持文件顺序）重放得到。

复习记录数组不做去重或重排；同一复习单元在同一天可能有多次评分。合并多台设备的记录属于客户端导入策略，不是文件格式约束。

## 错字记录

错字由复习行为派生，不属于内容包。`characterErrors` 的每一项：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `sentenceUnitId` | string | 是 | 所属句子的复习单元 id，非空字符串 |
| `charIndex` | number | 是 | 句子 `text` 按 Unicode 码点（`Array.from`）切分后的 0 基下标，非负整数 |
| `char` | string | 是 | 被标记的单个字符（一个 Unicode 码点） |
| `markedAt` | string | 是 | 标记时间，带时区的 ISO 8601 时间戳 |

错字自身的复习单元 id 按 `<sentenceUnitId>.e<charIndex>` 派生，例如 `chinese/bx1/u1/jing-ye-si/s1.e3`；它不在内容包中，也不在本文件里单独列出。

## 推进位置

`walkPositions` 记录逐篇推进在每篇作品上停下的复习单元与时间，随学习状态跨设备传递（见 ADR-0010）。每一项：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `workId` | string | 是 | 完整作品 id，非空字符串，例如 `chinese/bx1/u1/jing-ye-si` |
| `unitId` | string | 是 | 停下的复习单元 id，非空字符串，例如 `chinese/bx1/u1/jing-ye-si/s2` |
| `updatedAt` | string | 是 | 写入位置的时间，带时区的 ISO 8601 时间戳 |

位置记「当前展示的复习单元」，评分不改变位置；到期复习与搜索里的直接复习都不写位置。客户端写入时每篇作品最多一条。解析与合并按下面的规则处理：

- 合并两台设备时，同一作品取 `updatedAt` 最新的一条；时间相同取导入方的一条；合并结果按 `workId` 升序排列。
- 没有位置时省略 `walkPositions` 字段；允许为空数组。
- 内容包迁移时，位置的 `unitId` 跟着内容包的迁移表映射；作品不存在或映射不到时丢弃该条，不视为错误。
- 位置指向的复习单元在当前内容包里不存在时，退到该作品内仍存在且 `updatedAt` 最新的一条；都没有则从该作品的第一个单元开始。

## 学习者设置

`settings` 的所有字段均可省略。参考实现解析时会把缺省字段补为默认值：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `examDate` | string \| null | `null` | 考试日期，`YYYY-MM-DD`；`null` 表示未设置 |
| `dailyCap` | number | `100` | 每日复习上限，正整数 |
| `errorMarkingEnabled` | boolean | `true` | 是否开启错字标记 |
| `plan` | object | 省略 | 复习计划（范围与期限）。省略表示全部范围且无期限，见下文 |

整个 `settings` 字段缺失时，解析结果中不包含设置；消费方按上表默认值处理。若 `settings` 存在但只给出部分字段，解析结果会补全前三个字段；`plan` 缺失时不补，解析结果里也不含该字段。

`plan` 对象（复习计划）：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `units` | string[] | `[]` | 复习范围的单元键（`<book>/<unit>`）；空数组表示全部。不在当前内容包里的键在计算时忽略，不主动丢弃 |
| `unitKinds` | string[] | `[]` | 只算这些题型，取值 `sentence` / `annotation` / `translation` / `word` / `phrase`；空数组表示全部 |
| `deadline` | string \| null | `null` | 期限，`YYYY-MM-DD`；`null` 表示不设期限 |

旧端（legacy）还不认 `plan`：读时忽略、写回时丢弃，因此计划过旧端一圈会丢，但不会让导入失败；旧端待补齐。一致性向量里涉及计划的用例带 `requires: ["settings.plan"]`，旧端跳过这些用例（见 `conformance/README.md`）。

复习计划只排「覆盖」的节奏（范围内还有多少单元没复习过、按期限每天该过几个），**不改变调度结果**：它既不提前复习未到期的单元，也不改到期判定与目标留存率（见 ADR-0014）。`plan` 形状不对（`units` 不是非空字符串数组、`unitKinds` 含未知取值、`deadline` 不是合法日期）时，参考实现整体忽略 `plan`，按「全部范围 + 无期限」处理，不因此拒绝整份文件。

## 时间格式

所有时间字段（`exportedAt`、`reviewedAt`、`markedAt`、`updatedAt`）必须是带时区（`Z` 或 `±HH:MM`）的 ISO 8601 日期时间字符串，包含秒：

- 合法示例：`2026-12-20T03:00:00.000Z`、`2026-12-20T11:00:00+08:00`
- 非法示例：`2026-12-20`（只有日期）、`2026-12-20T03:00:00`（无时区）、`2026-02-30T00:00:00Z`（日期不存在）

导出与解析都会把时间规范化为 UTC 的 ISO 8601 字符串（`YYYY-MM-DDTHH:mm:ss.sssZ`）。例如 `2026-12-20T11:00:00+08:00` 规范化为 `2026-12-20T03:00:00.000Z`。

导入方应检查设备时钟偏差，避免把不同时钟的记录静默合并：

- 任一条 `reviewedAt` 比导入方当前时间超前超过容差（参考实现默认 5 分钟）；
- 提供了 `exportedAt` 且它与导入方当前时间的绝对差超过容差（同时覆盖本机时钟过慢与过快）。

任一情况都应视为时钟偏离，给出包含方向与大致分钟数的中文提示，并在合并前请使用者校正时钟或确认。参考实现为 `checkClockSkew(reviews, now, { toleranceMs, exportedAt })`，返回 `{ skewed, maxFutureSkewMs, futureRecordCount, message }`。

## 示例

```json
{
  "schema": "study-app/learning-state@1",
  "exportedAt": "2026-12-21T00:00:00.000Z",
  "pack": {
    "id": "gaokao-2026",
    "version": "2026.1"
  },
  "reviews": [
    {
      "unitId": "chinese/bx1/u1/jing-ye-si/s1",
      "reviewedAt": "2026-12-20T03:00:00.000Z",
      "rating": "remember"
    },
    {
      "unitId": "chinese/bx1/u1/jing-ye-si/s1",
      "reviewedAt": "2026-12-20T03:05:00.000Z",
      "rating": "wrong"
    }
  ],
  "characterErrors": [
    {
      "sentenceUnitId": "chinese/bx1/u1/jing-ye-si/s1",
      "charIndex": 3,
      "char": "月",
      "markedAt": "2026-12-20T03:05:00.000Z"
    }
  ],
  "walkPositions": [
    {
      "workId": "chinese/bx1/u1/jing-ye-si",
      "unitId": "chinese/bx1/u1/jing-ye-si/s2",
      "updatedAt": "2026-12-20T03:05:00.000Z"
    }
  ],
  "settings": {
    "examDate": "2026-06-07",
    "dailyCap": 50,
    "errorMarkingEnabled": true
  }
}
```

## 与内部学习状态的关系

学习状态文件（`study-app/learning-state@1`）是传输格式；应用内部的学习状态形状为：

```json
{
  "schema": "study-app/state@1",
  "reviews": [],
  "characterErrors": [],
  "walkPositions": []
}
```

其中 `characterErrors` 与 `walkPositions` 可省略。参考实现中：

- `serializeLearningState(state, pack, { exportedAt, settings })` 生成学习状态文件文本；输入状态带 `walkPositions` 时写入该字段并规范化时间。
- `parseLearningState(jsonText)` 返回 `{ pack, exportedAt, state, settings }`，其中 `state.schema` 为 `study-app/state@1`，时间已规范化；没有 `walkPositions` 时解析结果不含该字段；没有 `settings` 时返回值不含该字段。

## 校验规则

导入方必须严格校验，校验失败应拒绝导入并给出原因，不得静默丢弃数据。以下情况均应拒绝：

- 不是合法 JSON，或顶层不是对象；
- `schema` 不等于 `study-app/learning-state@1`；
- 缺少 `exportedAt`，或不是合法的带时区 ISO 8601 时间；
- 缺少 `pack`、`pack.id`、`pack.version`，或它们不是非空字符串；
- 缺少 `reviews`，或它不是数组；
- 任一复习记录不是对象、缺少 `unitId` / `reviewedAt` / `rating`，或字段类型错误；
- `rating` 不在 `remember` / `forgot` / `wrong` 枚举内；
- `characterErrors` 存在但不是数组，或任一项的 `sentenceUnitId` / `charIndex` / `char` / `markedAt` 缺失或类型错误（`charIndex` 必须为非负整数，`char` 必须为单个字符）；
- `walkPositions` 存在但不是数组，或任一项的 `workId` / `unitId` / `updatedAt` 缺失或类型错误（`workId` 与 `unitId` 必须为非空字符串，`updatedAt` 必须为带时区的 ISO 8601 时间）；
- `settings` 存在但不是对象，或其中字段类型/取值错误（`examDate` 必须为合法的 `YYYY-MM-DD` 或 `null`，`dailyCap` 必须为正整数，`errorMarkingEnabled` 必须为布尔值）。

参考实现遇到以上错误时抛出 `LearningStateFileError`（见 `packages/core/src/stateFile.ts`）。

## 版本与兼容

`schema` 字段标识文件结构版本。不兼容的结构变更会提升版本号（如 `study-app/learning-state@2`）；客户端遇到不认识的 schema 必须拒绝导入。参考实现忽略 schema 未定义的额外字段，但不会把它们写回导出文件。
