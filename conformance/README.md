# 第三方客户端一致性测试套件

本目录随仓库公开，帮助第三方客户端验证自己的实现与参考实现（`packages/core`）行为一致。套件由两部分组成：

- `conformance/vectors/*.json`：语言中立的 JSON 测试向量，包含输入与期望结果。任何语言的客户端都可以直接读取这些文件，按下面的「向量语义」实现自己的运行器。
- `conformance/run.mjs` + `conformance/runner.mjs`：基于 Node.js 的可执行运行器，默认加载参考实现 `packages/core` 跑完全部向量，也可以通过 `--adapter` 加载第三方适配模块。

当前套件版本：**1.2.0**（向量 schema：`study-app/conformance@1`）。对应格式版本：内容包 `study-app/pack@1`、学习状态文件 `study-app/learning-state@1`、内部学习状态 `study-app/state@1`。1.2.0 起学习状态向量覆盖设置里的复习计划（`settings.plan`）。

## 可选能力（`requires`）

向量可以带一个 `requires` 数组，声明它需要客户端支持哪些可选能力。目前只有一个能力名：

| 能力 | 含义 | 不支持的客户端 |
| --- | --- | --- |
| `settings.plan` | 学习状态设置里的复习计划（范围 + 期限，格式见 `docs/formats/learning-state.md`） | 跳过带该能力的向量，并在自己的测试输出里说明跳过原因 |

参考实现（`packages/core`）支持全部能力，运行器不因 `requires` 改变行为。旧端（legacy）不实现 `settings.plan`：它解析时忽略该字段、写回时丢弃，因此那些向量对它是跳过项。加新能力时，先在这里登记，再给向量打标记。

## 如何运行

需要 Node.js 22 或更新版本（参考实现是 TypeScript，运行器直接使用 Node 22 的原生 TypeScript 支持加载；第三方用其他语言或自己的运行器时只需要读取 JSON 向量）。

```bash
# 在仓库根目录运行，使用参考实现
npm run conformance
# 等价于
node conformance/run.mjs

# 用第三方适配模块运行
node conformance/run.mjs --adapter ./path/to/my-adapter.mjs
```

- 默认模式调用 `packages/core/src/index.ts`，逐条打印 `PASS` / `FAIL`，最后打印通过数与失败数；有失败时退出码为 1。
- `--adapter` 的路径相对当前工作目录解析，也可以是绝对路径。适配模块由 Node 动态 `import()` 加载，支持 `.mjs` / `.js`（若你的 Node 支持类型剥离，也可以加载 `.ts`）。
- 仓库内的 `npm test` 也通过 `packages/core/test/conformance.test.ts` 直接复用同一套 JSON 向量验证参考实现，向量文件只有一份。

## 如何写适配器

适配模块需要导出与 `@study-app/core` **同名同语义**的函数。运行器不关心错误类名称或错误文案：对期望拒绝的输入，只要调用抛出错误即视为拒绝成功。

必需导出（共 11 个）：

| 导出函数 | 语义 |
| --- | --- |
| `importContentPack(jsonText)` | 解析并严格校验运行时 JSON 内容包（`study-app/pack@1`）；非法输入抛错。`migrations` 缺省为 `[]`，中文作品 `kind` 缺省为 `poem`。返回的 pack 可传给本适配器的其他函数。 |
| `listUnits(pack)` | 按确定性顺序返回单元数组：中文按作品顺序，每句依次为句子、其注释（声明顺序）、翻译；英语按词表顺序。每项至少包含 `unitId` 与 `kind`（`sentence` / `annotation` / `translation` / `word` / `phrase`）。 |
| `listWorks(pack)` | 返回作品摘要数组。每项至少包含 `id`（完整作品 id）、`kind`、`sentences`（句子文本数组）与可选的 `vocabulary` 数组。 |
| `createEmptyState()` | 返回空学习状态 `{ schema: "study-app/state@1", reviews: [] }`。 |
| `recordReview(pack, state, unitId, rating, reviewedAt)` | 校验单元、评分枚举（`remember` / `forgot` / `wrong`）与时间；返回**新状态**，不修改传入状态；追加一条记录，`reviewedAt` 规范化为 UTC ISO 8601（`YYYY-MM-DDTHH:mm:ss.sssZ`）。 |
| `getUnitSchedule(pack, state, unitId, options?)` | `options` 可含 `now`、`examDate`。未知单元返回 `undefined`；未复习新单元返回 `{ isNew: true, reviewCount: 0, lastReviewedAt: null, dueAt: now }`；已复习单元按记录重放调度得到 `isNew: false` 与下次到期 `dueAt`。 |
| `buildReviewQueue(pack, state, request?)` | 默认进入到期复习。请求 `{ now, dailyCap?, scope? }`；返回 `{ mode: "due", items, backlog, pausedNew, ... }`。新单元视为到期，已复习单元仅在到期时入队；到期已复习单元按 `lastReviewedAt` 升序（最久没复习在前，并列按 `unitId` 升序），新单元按 `listUnits` 顺序排在后面。 |
| `serializeLearningState(state, pack, options?)` | 生成学习状态文件 JSON 文本。`options` 可含 `exportedAt`（`string | Date`）与 `settings`。时间规范化到 UTC；`settings` 补全默认值（`examDate: null`、`dailyCap: 100`、`errorMarkingEnabled: true`）；输入状态没有 `characterErrors` 时省略该字段，没有 `walkPositions` 时省略该字段，没有提供 `settings` 时省略该字段；非法输入抛错。 |
| `parseLearningState(jsonText)` | 严格解析学习状态文件，返回 `{ pack: { id, version }, exportedAt, state, settings? }`。时间规范化为 UTC；设置补全默认值；输入没有 `walkPositions` 时解析结果不含该字段；输入没有 `settings` 时返回值不含该字段；非法输入抛错。 |
| `mergeLearningStates(a, b)` | 合并两台设备的学习状态，不修改输入。复习记录按 `(unitId, reviewedAt)` 升序；同一单元同一 UTC 日期（`reviewedAt` 前 10 位）只保留时间最晚的一条，时间相同保留第二个参数 `b` 的记录；`characterErrors` 按派生单元 id（`<sentenceUnitId>.e<charIndex>`）去重，保留 `markedAt` 最早的一条；`walkPositions` 按 `workId` 去重，同一作品取 `updatedAt` 最新的一条，时间相同保留第二个参数 `b` 的位置，结果按 `workId` 升序排列；两边都没有位置时结果不含该字段。 |
| `checkClockSkew(reviews, now?, options?)` | 以 `now` 为基准，任一 `reviewedAt` 比 `now` 超前**超过** `toleranceMs`（默认 5 分钟）即 `skewed: true`。返回 `{ skewed, maxFutureSkewMs, futureRecordCount, message }`；未偏离时 `maxFutureSkewMs: 0`、`futureRecordCount: 0`、`message: null`；偏离时 `message` 为非空提示文案。 |

适配器示例（只示意形状，函数体由你的实现提供）：

```js
// my-client/conformance-adapter.mjs
export function importContentPack(jsonText) { /* ... */ }
export function listUnits(pack) { /* ... */ }
export function listWorks(pack) { /* ... */ }
export function createEmptyState() { /* ... */ }
export function recordReview(pack, state, unitId, rating, reviewedAt) { /* ... */ }
export function getUnitSchedule(pack, state, unitId, options) { /* ... */ }
export function buildReviewQueue(pack, state, request) { /* ... */ }
export function serializeLearningState(state, pack, options) { /* ... */ }
export function parseLearningState(jsonText) { /* ... */ }
export function mergeLearningStates(a, b) { /* ... */ }
export function checkClockSkew(reviews, now, options) { /* ... */ }
```

运行：`node conformance/run.mjs --adapter ./my-client/conformance-adapter.mjs`。

## 向量格式与语义

`conformance/vectors/` 下每个 `.json` 文件结构相同：

```json
{
  "schema": "study-app/conformance@1",
  "suite": "content-pack",
  "version": "1.2.0",
  "cases": [
    {
      "id": "content-pack/valid/legacy-minimal",
      "kind": "content-pack-valid",
      "description": "……",
      "input": { "pack": {} },
      "expect": {}
    }
  ]
}
```

每条用例由 `kind` 决定执行方式。运行器会把结果投影为下面约定的形状再与 `expect` 做深比较（对象键顺序无关，数组顺序有关）。编写其他语言的运行器时，按同一投影比较即可：

- **状态归一化**：向量结果中的 `LearningState` 统一投影为 `{ schema, reviews, characterErrors }`；缺失或省略的 `characterErrors` 按 `[]` 处理。每条复习记录投影为 `{ unitId, reviewedAt, rating }`，每条错字记录投影为 `{ sentenceUnitId, charIndex, char, markedAt }`。状态带可选的 `walkPositions` 时投影中额外包含 `walkPositions` 数组（每项 `{ workId, unitId, updatedAt }`），状态没有该字段时投影中不包含该键。
- **拒绝语义**：所有 `*-invalid` 类型的用例，期望调用抛出错误；抛出时投影为 `{ "error": true }` 并与 `expect` 比较。未抛错则投影为 `{ "error": false }`，测试失败。
- **时间比较**：`unit-schedule` 的 `dueAtRelationToNow` 比较 `Date.parse(dueAt)` 与 `Date.parse(options.now)`，取 `"before" | "same" | "after"`。
- **时钟提示**：`clock-skew` 的 `message` 投影为 `"null"`（`message === null`）或 `"text"`（非空字符串）；其他值投影为 `"invalid"`。

各 `kind` 的输入与结果投影：

| `kind` | 输入 `input` | 结果投影 |
| --- | --- | --- |
| `content-pack-valid` | `{ pack }` 或 `{ jsonText }` | `{ id, name, version, license, migrations, works: [{ id, kind, sentenceCount, vocabularyCount }], units: [{ unitId, kind }] }` |
| `content-pack-invalid` | 同上 | 统一 `{ error }` |
| `learning-state-parse` | `{ file }` 或 `{ jsonText }` | `{ pack: { id, version }, exportedAt, state, settings }`；没有 `settings` 时投影为 `null` |
| `learning-state-invalid` | 同上 | 统一 `{ error }` |
| `learning-state-serialize` | `{ state, pack: { id, version }, options? }` | 把序列化返回的 JSON 文本 `JSON.parse` 后的对象，与 `expect` 直接比较 |
| `learning-state-serialize-invalid` | 同上 | 统一 `{ error }` |
| `record-review` | `{ pack, state?, unitId, rating, reviewedAt }`（`state` 缺省用 `createEmptyState()`） | `{ state, inputUnchanged }`；`inputUnchanged` 表示传入状态调用前后 JSON 序列化不变 |
| `record-review-invalid` | 同上 | 统一 `{ error }` |
| `rating-due-relations` | `{ pack, unitId, reviewedAt, now, examDate? }` | `{ rememberLaterThanForgot, rememberLaterThanWrong, forgotEqualsWrong, rememberAfterReviewedAt, forgotAfterReviewedAt }` |
| `unit-schedule` | `{ pack, state?, unitId, options: { now } }` | 单元不存在：`{ exists: false }`；存在：`{ exists: true, isNew, reviewCount, lastReviewedAt, dueAtRelationToNow }` |
| `due-queue` | `{ pack, state?, request }` | `{ mode, itemUnitIds, backlog, pausedNew }` |
| `merge-states` | `{ a, b }`（均为 `LearningState`） | `{ state, inputsUnchanged }`；`inputsUnchanged` 表示两个入参调用前后 JSON 序列化不变 |
| `clock-skew` | `{ reviews, now, toleranceMs? }` | `{ skewed, maxFutureSkewMs, futureRecordCount, message }` |

## 覆盖范围

当前向量按 `suite` 分为五个文件：

- **`content-pack`**：运行时内容包 JSON 的合法样例（最小旧格式、含注释/翻译/英语词表/迁移表的扩展包）与非法样例（非 JSON、schema/必填字段/教材单元引用/科目一致/句子与注释锚点/翻译/英语词表/迁移表等校验）。
- **`learning-state`**：学习状态导出文件的解析与序列化、复习记录格式（`unitId` / `reviewedAt` / `rating`）、评分枚举（`remember` / `forgot` / `wrong`）、带时区 ISO 时间规范化、错字记录、推进位置（`walkPositions` 的 `workId` / `unitId` / `updatedAt`）、设置默认值、未知字段忽略与各类非法文件拒绝；以及 `recordReview` 的追加、时间规范化、保留已有数据（含推进位置）与不修改输入。
- **`scheduling-due`**：评分映射的可观察行为（`remember` 下次到期晚于 `forgot` / `wrong`，`forgot` 与 `wrong` 等价）、新单元视为现在到期、到期判断语义（到期已复习单元入队、未到期不入队、新单元视为到期、最久没复习在前、并列按 `unitId`、新单元排在到期已复习单元之后）。**不测 FSRS 数学细节与具体间隔数值。**
- **`merge`**：两台设备复习记录与错字记录的合并、排序、同一 UTC 日期去重保留最晚、同时间保留第二参数、跨 UTC 日期保留、错字去重保留最早，以及推进位置按作品取 `updatedAt` 最新、同时间保留第二参数、按 `workId` 排序、不修改输入。
- **`clock-skew`**：默认 5 分钟与自定义容差、边界值（严格大于才报偏离）、未来记录计数与最大超前时间、提示文案存在性。

不在本套件范围内：FSRS 参数优化与精确间隔计算、创作格式转换、内容包迁移对齐（`reconcileLearningState`）与推进位置的迁移对齐/回退、推进位置到逐篇推进顺序队列下标的解析（`resolveWalkPositionIndex`）、界面行为与部署。如后续增加向量，请同步更新 `CONFORMANCE_VERSION` 与 `conformance/vectors/*.json` 中的 `version` 字段，并运行 `npm test` 与 `npm run conformance`。
