# 内容包格式

复习应用使用两种内容包格式：

- **创作格式**：给人写的目录，包含 `manifest.json`、Markdown 古诗文和 CSV 词表。用 `npm run convert`（或核心库的 `convertAuthoringPack`）转换成运行时 JSON。
- **运行时 JSON**：客户端导入的唯一格式，schema 为 `study-app/pack@1`。这是第三方客户端的公开接入接口，由 `importContentPack` 校验后解析为 `ContentPack`。

内容包只读、整体替换，不进入代码仓库（ADR-0002）。错字由学习者的复习行为派生，属于学习状态，不在内容包中。

## 1. 运行时 JSON（`study-app/pack@1`）

### 1.1 顶层结构

```json
{
  "schema": "study-app/pack@1",
  "id": "gaokao-2026",
  "name": "高考复习包",
  "version": "2026.1",
  "license": "CC0-1.0",
  "books": {
    "bx1": { "subject": "chinese", "name": "统编版必修上册" },
    "yybx1": { "subject": "english", "name": "人教版必修一" }
  },
  "units": {
    "bx1/u1": { "name": "第一单元" },
    "yybx1/u1": { "name": "Unit 1" }
  },
  "migrations": [],
  "works": []
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `schema` | 是 | 固定为 `study-app/pack@1`。 |
| `id` | 是 | 内容包标识，非空字符串。 |
| `name` | 是 | 内容包显示名，非空字符串。 |
| `version` | 是 | 内容包版本，非空字符串。 |
| `license` | 是 | 内容包许可，非空字符串。 |
| `books` | 是 | 教材代号表。键是稳定教材代号，值包含 `subject`（`chinese` 或 `english`）与中文显示名 `name`。 |
| `units` | 是 | 单元表。键是 `<教材代号>/<单元代号>`，值包含显示名 `name`；键里的教材代号必须在 `books` 中存在。 |
| `works` | 是 | 作品数组，见下文。 |
| `migrations` | 否 | 旧复习单元 id 的迁移映射，缺省为 `[]`，见第 2 节。 |

### 1.2 作品（works）

每个作品对象有共同字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | **作品代号（slug）**。中文作品只用小写字母、数字和连字符（如 `shu-dao-nan`）；英语作品固定为 `words` 或 `phrases`。解析后完整作品 id 为 `<subject>/<book>/<unit>/<slug>`。 |
| `subject` | 是 | `chinese` 或 `english`，必须与所引用教材的 `subject` 一致。 |
| `book` | 是 | 教材代号，必须在 `books` 中存在。 |
| `unit` | 是 | 单元代号；`<book>/<unit>` 必须在 `units` 中存在。 |
| `title` | 是 | 作品标题，非空字符串。 |
| `author` | 是 | 作者（英语词表作品用教材显示名），非空字符串。 |
| `kind` | 中文可省 / 英语必填 | 中文作品为 `poem` 或 `prose`，省略或为空字符串时默认 `poem`；英语词表作品必须为 `word-list` 或 `phrase-list`。 |
| `sentences` | 是/可省 | 中文作品必须是非空数组；英语词表作品可省略或为 `[]`。 |
| `vocabulary` | 英语必填 | 仅英语词表作品，非空数组。 |

#### 中文作品

`sentences` 每项形如：

```json
{
  "anchor": "s1",
  "text": "噫吁嚱，危乎高哉！",
  "annotations": [
    { "anchor": "s1.a1", "term": "噫吁嚱", "text": "惊叹声。" }
  ],
  "translation": "啊呀呀，多么高峻！"
}
```

- `anchor`：句子锚点，只含小写字母和数字，作品内唯一。
- `text`：句子原文，非空字符串。
- `annotations`：可选数组。每项包含非空 `anchor`、`term`（被注释字词）、`text`（释义）。注释锚点形如 `<句子锚点>.<注释代号>`（如 `s1.a1`），只含小写字母和数字及一个点；**前缀必须与所在句子的锚点一致**，且注释锚点在作品内唯一。注释锚点不能是 `<句子锚点>.t`（例如 `s1.t`）：`.t` 是翻译单元的保留后缀，与翻译单元 id 冲突，导入时会拒绝并给出中文原因。
- `translation`：可选白话译文，若出现必须是非空字符串。
- `prompt`：可选保留字段（情境默写式提示，当前只预留、不参与复习展示），若出现必须是非空字符串。

#### 英语词表作品

```json
{
  "id": "words",
  "subject": "english",
  "book": "yybx1",
  "unit": "u1",
  "title": "Unit 1 单词",
  "author": "人教版必修一",
  "kind": "word-list",
  "sentences": [],
  "vocabulary": [
    {
      "anchor": "w001",
      "term": "abandon",
      "meaning": "放弃；抛弃",
      "phonetic": "/əˈbændən/",
      "pos": "v."
    }
  ]
}
```

- `kind` 为 `word-list` 时 `id` 必须是 `words`，为 `phrase-list` 时 `id` 必须是 `phrases`。
- `vocabulary` 非空。每项：
  - `anchor`：`word-list` 必须以 `w` 开头，`phrase-list` 必须以 `p` 开头；只含小写字母和数字；作品内唯一。
  - `term`：单词或短语原文，非空。
  - `meaning`：中文释义，非空。
  - `phonetic`、`pos`：可选；为空或缺失时省略。

### 1.3 复习单元 id

复习单元 id 由内容包派生，不在 JSON 里重复存储：

| 单元类型 | id 规则 | 示例 |
| --- | --- | --- |
| 中文句子 | `<subject>/<book>/<unit>/<slug>/<句子锚点>` | `chinese/bx1/u1/jing-ye-si/s1` |
| 注释 | `<subject>/<book>/<unit>/<slug>/<注释锚点>` | `chinese/bx1/u1/shu-dao-nan/s1.a1` |
| 翻译 | `<subject>/<book>/<unit>/<slug>/<句子锚点>.t` | `chinese/bx1/u1/shu-dao-nan/s1.t` |
| 英语单词/短语 | `english/<book>/<unit>/<锚点>`（英语没有作品层） | `english/yybx1/u1/w001` |
| 错字（学习状态派生） | `<句子单元 id>.e<charIndex>` | `chinese/bx1/u1/jing-ye-si/s1.e3` |

解析后的 `Work.id` 是完整作品 id（如上例 `chinese/bx1/u1/shu-dao-nan`）。API 提供：

- `unitIdFor(work, anchor)`：按上表生成单元 id；英语自动省略作品层。
- `resolveUnit(pack, unitId)`：解析为 `ResolvedUnit`（`kind` 为 `sentence` / `annotation` / `translation` / `word` / `phrase`）；翻译单元的 `anchor` 是 `<句子锚点>.t`。不存在返回 `undefined`。
- `listUnits(pack)`：确定性顺序——按 `works` 顺序；中文每句依次输出句子、该句的注释（声明顺序）、翻译（若有）；英语按 `vocabulary` 顺序输出单词/短语。
- `listWorks(pack)` / `summarizeWork(pack, work)`：`WorkSummary` 包含 `id, title, author, subject, book, unit, bookName, unitName, kind, sentences, annotationCount, translationCount`，英语词表作品还有 `vocabulary`。`annotationCount` 是作品注释总数，`translationCount` 是带译文的句子数。
- `isVocabularyWork(work)`：判断作品是否为英语词表（`word-list` / `phrase-list`）。

### 1.4 完整示例

```json
{
  "schema": "study-app/pack@1",
  "id": "gaokao-2026",
  "name": "高考复习包",
  "version": "2026.1",
  "license": "CC0-1.0",
  "books": {
    "bx1": { "subject": "chinese", "name": "统编版必修上册" },
    "yybx1": { "subject": "english", "name": "人教版必修一" }
  },
  "units": {
    "bx1/u1": { "name": "第一单元" },
    "yybx1/u1": { "name": "Unit 1" }
  },
  "migrations": [],
  "works": [
    {
      "id": "shu-dao-nan",
      "subject": "chinese",
      "book": "bx1",
      "unit": "u1",
      "title": "蜀道难",
      "author": "李白",
      "kind": "poem",
      "sentences": [
        {
          "anchor": "s1",
          "text": "噫吁嚱，危乎高哉！",
          "annotations": [
            { "anchor": "s1.a1", "term": "噫吁嚱", "text": "惊叹声。" }
          ],
          "translation": "啊呀呀，多么高峻！"
        }
      ]
    },
    {
      "id": "words",
      "subject": "english",
      "book": "yybx1",
      "unit": "u1",
      "title": "Unit 1 单词",
      "author": "人教版必修一",
      "kind": "word-list",
      "sentences": [],
      "vocabulary": [
        {
          "anchor": "w001",
          "term": "abandon",
          "phonetic": "/əˈbændən/",
          "pos": "v.",
          "meaning": "放弃；抛弃"
        }
      ]
    }
  ]
}
```

最小旧格式内容包（没有 `annotations`、`translation`、`vocabulary`、`migrations`）仍然可以导入，`migrations` 按 `[]` 处理。

### 1.5 到期队列与每日上限

`buildReviewQueue(pack, state, { dailyCap, scope, examDate, now })` 的到期模式语义：

- **每日上限按 UTC 日计算**：统计 `scope` 范围内、`reviewedAt` 落在 `now` 的 UTC 日期（`YYYY-MM-DD`）的复习记录，按不同 `unitId` 去重计数；剩余额度 = `max(0, dailyCap - 今日已复习的不同单元数)`。
- 今日已复习过的单元不再进入队列，避免同日学习步让同一单元无限补位；返回条目按剩余额度截取。
- `backlog` 是范围内已复习且已到期的单元数（含今日已复习的到期单元，不含新单元）；`pausedNew` 在 `backlog > dailyCap` 时为 `true`，此时只排到期旧单元、暂停引入新单元。
- `dailyCap` 缺省为 100，向下取整且不小于 0；UTC 次日额度自然恢复。
- 调度用 FSRS 重放每条复习记录：`remember` 映射 `Good`，`forgot` 与 `wrong` 映射 `Again`。未设 `examDate` 时目标留存率为 0.9；设了考试日期且距考试 0..30 天时线性上调到 0.97，考试结束后回落到 0.9。
- 逐篇推进模式（`{ workId }`）按作品单元顺序返回全部单元，不受每日上限截断。

## 2. 迁移表与学习状态对齐

内容包更新可能让复习单元 id 发生变化（例如教材代号调整）。`migrations` 是可选的数组，每项为 `{ "from": "...", "to": "..." }`，两个字段都必须是非空字符串，`from` 不得重复。

匹配规则：

- **精确匹配**：`from === unitId` 时替换为 `to`。
- **前缀匹配**：仅当 `from` 以 `/` 结尾且 `unitId` 以 `from` 开头时，替换为 `to + unitId.slice(from.length)`。不以 `/` 结尾的 `from` 不按前缀匹配。
- 按 `migrations` 声明顺序匹配第一条命中的规则；若替换后的 id 还能命中后续规则，会继续迁移直到稳定（例如 `a/ → b/` 与 `b/ → c/` 连续应用）。循环迁移会报错。

迁移示例：

```json
"migrations": [
  { "from": "chinese/bx0/", "to": "chinese/bx1/" }
]
```

导入内容包时若已有学习状态，必须先调用：

```ts
const { state, migrated } = reconcileLearningState(pack, learningState);
```

行为：

1. 按迁移表迁移所有 `reviews[].unitId` 和 `characterErrors[].sentenceUnitId`，保留记录顺序、时间、评分、`charIndex`、`char`、`markedAt` 等字段；不修改传入的旧状态。
2. 迁移后确认所有复习记录 id 都能在新内容包中解析。错字单元复习记录（`<句子单元 id>.e<下标>`）可以解析，但必须能由迁移后的 `characterErrors` 派生。
3. 迁移后仍无法解析的 id 会抛出 `PackMigrationError`（`ContentPackError` 的子类），错误信息列出全部无法解析的 id。**不静默丢弃学习状态。**
4. `characterErrors` 的句子必须仍在内容包中且是句子单元；`charIndex` 必须落在句子 `Array.from(text)` 的下标范围内，且该位置的字符与记录的 `char` 一致；否则同样抛出 `PackMigrationError`。
5. 返回 `migrated` 表示本次调用是否改动了 id。该函数是幂等的：对已迁移的状态再次调用不会改变状态，`migrated` 为 `false`。

## 3. 创作格式

创作格式目录示例：

```
pack/
  manifest.json
  chinese/
    蜀道难.md
    赤壁赋.md
  english/
    yybx1-words.csv
    yybx1-phrases.csv
  unresolved.md
```

转换函数 `convertAuthoringPack(files)` 接收 `Record<相对路径, 文件内容>`，是纯函数：同样输入必得同样输出（按路径排序处理文件，输出对象键顺序确定）。转换失败抛 `AuthoringPackError`。`unresolved.md` 等无关文件会被忽略。

### 3.1 `manifest.json`

与运行时顶层结构一致，包含 `schema`、`id`、`name`、`version`、`license`、`books`、`units`，以及可选的 `migrations`。创作格式额外要求：

- `books` 的教材代号、`units` 的键中各段只能包含小写字母和数字；`books[].subject` 只能是 `chinese` 或 `english`；展示名非空。
- 所有作品和词条 id 引用的教材、单元都必须在清单中存在，且科目一致。
- 代号一经发布不再修改；改名只改展示名。需要改代号时在 `migrations` 中补映射。

### 3.2 古诗文 Markdown（`chinese/*.md`）

每个作品一个文件，包含 frontmatter 和三个可选/必选小节：

```markdown
---
id: shu-dao-nan
subject: chinese
book: bx1
unit: u1
title: 蜀道难
author: 李白
dynasty: 唐
kind: poem
tags: [必背]
source: 公有领域
---

## 原文

[s1] 噫吁嚱，危乎高哉！
[s2] 蜀道之难，难于上青天。

## 注释

[s1.a1] 噫吁嚱：惊叹声。
[s2.a1] 难于：比……还难。

## 翻译

[s1] 啊呀呀，多么高峻！
[s2] 蜀道难行，比登上青天还难。
```

- frontmatter 必填：`id`（作品代号，小写字母、数字、连字符）、`subject`（必须是 `chinese`）、`book`、`unit`、`title`、`author`、`kind`（`poem` 或 `prose`）、`source`（来源与许可）。`dynasty`、`tags` 可选，不进入运行时 JSON。
- `## 原文` 必填且非空；每行恰好一句，格式 `[锚点] 原文一句`；锚点只用小写字母和数字，作品内唯一，不允许跨行句子。
- `## 注释` 可选；每行格式 `[句子锚点.注释锚点] 被注释的字词：释义`（支持中文或英文冒号）。句子锚点必须存在于原文，注释锚点在作品内唯一，同一句可多条注释。
- `## 翻译` 可选；每行格式 `[句子锚点] 译文`；句子锚点必须存在，同一句不重复。
- 不支持的小节会报错；注释和翻译会自动挂到对应句子下。
- 每个作品的 `source` 都必须写清来源与许可；来源不明或受版权限制的注释/翻译不要抄入，写进 `unresolved.md` 等人确认。

### 3.3 英语词表 CSV（`english/<教材代号>-words.csv` 与 `<教材代号>-phrases.csv`）

单词表表头：

```csv
id,word,phonetic,pos,meaning
english/yybx1/u1/w001,abandon,/əˈbændən/,v.,放弃；抛弃
english/yybx1/u1/w002,ability,,n.,能力；才能
```

短语表表头：

```csv
id,phrase,meaning
english/yybx1/u1/p001,take off,起飞；脱下
```

- 文件为 RFC 4180 风格 CSV：支持双引号包裹字段、`""` 转义引号和引号内换行；每行字段数必须与表头一致。
- 行 id 格式为 `english/<教材代号>/<单元代号>/<锚点>`，其中教材代号必须与文件名一致且存在于清单、单元必须存在于清单。
- 单词锚点以 `w` 开头，短语锚点以 `p` 开头，只含小写字母和数字，全局唯一。
- `word` / `phrase` 与 `meaning` 必填非空；`phonetic`、`pos` 缺失或留空时省略。
- 条目按 CSV 顺序保留，并按 `(<教材>, <单元>)` 分组为 `words` / `phrases` 作品：
  - id：`english/<教材>/<单元>/words` 或 `/phrases`
  - title：`<单元显示名> 单词` / `<单元显示名> 短语`
  - author：教材显示名
  - kind：`word-list` / `phrase-list`
  - sentences：`[]`

### 3.4 转换器自检

转换器会拒绝不满足以下条件的输入：

- 每个 id 全局唯一（作品 id、词条 id、锚点等）。
- id 中的教材代号和单元代号都在 manifest 中存在，科目一致。
- 注释和翻译锚点都指向原文存在的句子；注释锚点前缀与句子锚点一致且不重复。
- 原文每一行恰好一句，没有跨行句子；句子锚点在作品内唯一。
- CSV 每行字段数一致；英语锚点前缀是 `w`（单词）或 `p`（短语）。
- 每个古诗文作品的 `source` 写清来源与许可。
- 注释与翻译来源不明时写入 `unresolved.md`，不要写入内容包。

### 3.5 命令行转换

在仓库根目录运行：

```bash
npm run convert -- <输入目录> [输出文件]
```

- 省略输出文件时，把运行时 JSON 打到标准输出。需要纯净的 stdout（例如重定向到文件）时用 `npm run --silent convert -- <输入目录>`，避免 npm 在标准输出打印脚本横幅。
- 指定输出文件时写入该文件（UTF-8，带缩进的确定性 JSON 键顺序）。
- 输入目录包含 `manifest.json`、`chinese/*.md`、`english/*.csv`；输出文件可直接在应用中导入。
- 转换失败时向标准错误输出中文原因并以非零状态码退出，不写出半成品。
