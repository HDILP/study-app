# 复习

本地优先的高中复习应用。把古诗文和英语词表拆成细粒度的复习单元，用间隔重复调度器安排复习。

截至 2026-12-31，v1 的 15 个工单已全部实现：到期 FSRS 复习、逐篇推进、错字标记、注释与翻译单元、英语词表、范围与题型筛选、考试日期与每日上限、学习状态导出/导入/合并与时钟校验、一致性套件、Tauri/Capacitor 打包壳，以及面向 Android 4.4 的 legacy 原生客户端。

v2 的界面重做（12 个工单）已完成：起始页两扇门（2027-01-01 起上门改为「今日」卡，见下文「复习计划」）、hash 路由、全局极光场景层（无 WebGL 时退化为 CSS 渐变）、搜索、推进位置随学习状态跨设备传递、legacy 端逐篇推进与主界面整理，以及文案与可读性收尾。

页面过渡（3 个工单，2027-01-01 完成并上线）：切页是一个连续动作——旧页淡出、新页淡入，整页沿镜头行进方向滑 28px，最快时带速度驱动的方向性动态模糊，场景镜头与页面共用同一条时间线（500ms、`cubic-bezier(0.33, 0, 0, 1)`）；每页一个滚动盒子，旧页冻结在原滚动位置退场、新页从顶部开始；浏览器后退 / 前进走同一套过渡。口径见 `docs/adr/0013-page-transition-owns-content-shift.md`。

网页版当前发布在 <https://study-review.space.mcode.cn>（2027-01-01 上线页面过渡版本，内容为 `v2` 提交 `183c4e2` 的构建产物；其后的复习计划改动尚未发布），更新方式见 `docs/deploy-web.md`。

## 能力

- **内容包**：导入运行时 JSON（`study-app/pack@1`），支持中文古诗文的句子、注释与翻译单元，以及英语单词/短语词表；创作格式（Markdown + CSV）用 `npm run convert` 转成运行时 JSON。已导入后仍可从起始页的「导入导出」重新导入内容包；新内容包更新了单元 id 时按 `migrations` 迁移并保存学习状态，无法对齐时拒绝导入并保留旧的 pack/state。
- **界面与路由**：深色极光场景层贯穿所有页面，切换页面时镜头推移；切页走一套连续过渡（旧页淡出、新页淡入，整页沿镜头方向滑 28px，最快时带方向性动态模糊，500ms 与镜头共用一条时间线），页内状态变化（揭示答案、下一句）不做过渡；每页一个滚动盒子，旧页冻结在原滚动位置退场、新页从顶部开始；浏览器后退 / 前进走同一套过渡。起始页上门是「今日」卡（今天到期几个、计划说该推进几个、计划还剩多少），点数字分别进到期复习与逐篇推进，卡角进计划页；下门是逐篇推进并挂上次推进到哪。错字、设置、导入导出与搜索是次级入口。全部走 hash 路由：`#/`、`#/due`、`#/works`、`#/walk/<workId>`、`#/search`、`#/typos`、`#/settings`、`#/plan`、`#/import`，空 hash 与未知路径回落起始页。没有 WebGL 时退化为 CSS 静态渐变，系统开启减少动态效果时画面静止。当前构建产物 JS 约 238 kB gzip（构建后 868 kB，其中 three.js 约 141 kB），CSS 约 6.9 kB gzip（构建后 33.1 kB）。
- **搜索**：从起始页与作品列表进入 `#/search`，搜作品标题、句子、注释、单词与短语（不搜译文与错字），结果按类型分组并可筛选教材；每条结果可「查看」定位到逐篇推进的复习单元，或「直接复习」单个单元（评分写学习状态，不写推进位置）。
- **到期复习**：按 FSRS 重放复习记录计算到期时间；每日上限按 UTC 日统计当前范围内今日已复习的不同单元数并扣减剩余额度，今日已复习的单元不再入队；范围与英语题型由计划页统一设置，这里只在页头显示一行可点的摘要；设置考试日期后按距考试天数上调目标留存率并暂停引入新单元。评分写为 `remember` / `forgot` / `wrong`，评分后显示「下次复习：<本地日期时间>」。
- **复习计划**：`#/plan` 设范围（教材/单元/英语题型）与期限，按「范围内还有多少单元没过过一遍、还剩几天」算出每天该过几个，并显示期限已过但仍有剩余时的实情；改动即时生效。计划只排覆盖的节奏，不改调度：不提前复习未到期的单元、不动推进位置，与到期复习各自显示自己的数字、互不自动让路。
- **逐篇推进**：按作品顺序逐句推进，首句提示标题与作者，其余句提示上一句原文；答案揭示期间固定展示评分时的提示快照，不随队列重算翻转。推进位置随学习状态传递：进入与翻到下一个单元时写入，评分不改变位置；作品列表标出上次推进到哪，「继续」从停下的复习单元原地开始。
- **错字标记**：答错时可点击答案中的字标记错字，错字单元参与复习与统计；可在设置中关闭错字标记。
- **注释/翻译单元**：句子下的注释与白话译文各自成为独立复习单元；注释锚点不能使用保留后缀 `.t`（与翻译单元 id 冲突）。
- **英语词表**：提示中文释义（可附音标/词性），回忆英文单词或短语；英语单元没有作品层。
- **学习状态**：导出与导入 `study-app/learning-state@1` 文本（含复习记录、错字记录、可选的 `walkPositions` 推进位置与设置；设置里含考试日期、每日上限、错字标记与复习计划），导入时先与当前内容包对齐（`reconcileLearningState`），再做时钟偏差校验（未来记录与 `exportedAt` 的过快/过慢时钟都覆盖）、确认合并并按 `reviewedAt` 等规则合并多设备记录。
- **一致性套件**：`conformance/` 中的跨实现向量（当前套件 1.2.0）覆盖内容包解析、学习状态解析/序列化（含设置里的复习计划，计划类向量带 `requires`，不实现该能力的客户端跳过）、合并调度与时钟校验，参考实现是 `packages/core`，legacy 端复用其中内容包/学习状态/JVM 侧向量。
- **现代端打包**：`apps/desktop` 是 Tauri v2 的 Windows 桌面壳，`apps/mobile` 是 Capacitor 8 的 Android 壳，都只加载 `apps/web` 的构建产物。
- **legacy 端**：`legacy-android/` 是 Android 4.4（API 19）原生客户端，不实现 FSRS，按固定 +4/+1 天规则推进，导入内容包与学习状态、导出真实复习记录交给现代端重放；主界面按今天 / 逐篇推进 / 内容与数据三层整理；逐篇推进按作品顺序推进复习单元，句子的复习记录数满 3 次后改用译文作提示，退出后从上次位置继续；推进位置用现有的 `meta` 键值表落库，导入时同一作品取时间戳最新的一条，导出时原样带回。旧端还不认复习计划：读时忽略、写回时丢弃该字段（数据形状已为它留位，等旧端补齐）。

## 目录

- `packages/core`：TypeScript 核心库（内容包解析、学习状态与迁移、推进位置、FSRS 调度、复习队列、复习计划与覆盖进度、时钟校验、创作格式转换），不含界面和存储。
- `apps/web`：React + Vite 的 Web UI：hash 路由、起始页、到期复习、复习计划、作品列表与逐篇推进、搜索、错字、设置与导入导出，以及全局 three.js 场景层；内容包、学习状态与设置保存在浏览器 localStorage，刷新页面不丢。
- `apps/desktop`：Tauri v2 的 Windows 桌面壳，只加载 `apps/web` 的构建产物。
- `apps/mobile`：Capacitor 8 的 Android 壳与 Android 工程，加载同一份 `apps/web` 构建产物。
- `legacy-android`：Android 4.4 原生客户端（手写界面与 SQLite，固定推进规则），有自己的测试与构建脚本。
- `conformance`：跨实现一致性套件与 JSON 向量。
- `scripts/`：创作格式转换脚本与 Web 冒烟脚本（`smoke.mjs`，CI 门禁；本地可先 `npm run build` 再手动跑）。
- `docs/`：ADR、Agent 约定、[网页版部署说明](docs/deploy-web.md)、打包说明（`docs/packaging.md`）与格式文档——[内容包格式](docs/formats/content-pack.md)、[学习状态文件格式](docs/formats/learning-state.md)。
- `.scratch/`：本地 markdown 任务与 spec；领域词汇表是仓库根目录的 `GLOSSARY.md`。

内容包不进代码仓库（ADR-0002），仓库只包含代码和格式定义。

## 开发

```bash
npm install
npm run dev          # 启动 Web 开发服务器
npm test             # 运行全部 Vitest 测试（packages/core 核心库 + apps/web Web 测试）
npm run typecheck    # 检查全部包的 TypeScript 类型
npm run build        # 构建 Web 静态站点
npm run conformance  # 运行一致性套件（conformance/run.mjs）
npm run convert -- <输入目录> [输出文件]  # 把创作格式转成运行时 JSON
```

现代端打包（Windows 用 Tauri、Android 用 Capacitor）共用 `apps/web`：

```bash
npm run package:desktop  # 打包 Windows 桌面安装包（需 Rust，在 Windows 上执行）
npm run dev:desktop      # 以 Tauri 桌面窗口调试（需 Rust）
npm run package:android  # 构建前端并同步到 Android 工程（APK 需 JDK 21 与 Android SDK 36）
```

前置依赖、产物位置与人工验收步骤见 `docs/packaging.md`；网页版部署见 `docs/deploy-web.md`。

大部分测试与编译已经放到 GitHub Actions（见 `.github/workflows/`）：

- `ci.yml`：推送 / PR 时运行核心与 Web 测试、类型检查、Web 构建、一致性套件、Web 冒烟（Playwright，对构建产物起静态服务遍历全部路由、检查无 WebGL 时的 CSS 渐变降级，以及切页过渡、每页滚动盒子、减少动态效果、后退 / 前进），以及 legacy Android 的 JVM 测试与 APK 构建（产物 `legacy-android-apk`）。
- `package.yml`：在推送到 `main` / `v1`、打 `v*` 标签或手动触发时构建并上传 `web-dist`、`legacy-android-apk`、`android-debug-apk` 与 `windows-desktop`（NSIS 安装包）。
- 配方要点见 `docs/packaging.md` 的「GitHub Actions CI」。

Playwright 冒烟只在 CI 里运行，不作为本地门禁：本地想跑可以先 `npm run build`，再在装有 Playwright 与 Chromium 的环境执行 `node scripts/smoke.mjs`。

Android 4.4 legacy 端独立测试与构建（需要 JDK 17、Android SDK `platforms;android-19` 与 `build-tools;34.0.0`，通过 `JAVA_HOME` / `ANDROID_HOME` 指定）：

```bash
bash legacy-android/test.sh   # 纯 Java JVM 测试 + SQLite 3.7.11 子集检查 + 现代端解析校验
bash legacy-android/build.sh  # aapt2 -> javac -> d8 -> zipalign -> apksigner（v1+v2）
```

## 运行时内容包 JSON

客户端只接受运行时 JSON（由创作格式经转换脚本生成，完整格式见 [docs/formats/content-pack.md](docs/formats/content-pack.md)）。最小结构如下：

```json
{
  "schema": "study-app/pack@1",
  "id": "minimal",
  "name": "最小内容包",
  "version": "1.0.0",
  "license": "CC0-1.0",
  "books": {
    "bx1": { "subject": "chinese", "name": "统编版必修上册" }
  },
  "units": {
    "bx1/u1": { "name": "第一单元" }
  },
  "works": [
    {
      "id": "jing-ye-si",
      "subject": "chinese",
      "book": "bx1",
      "unit": "u1",
      "title": "静夜思",
      "author": "李白",
      "kind": "poem",
      "sentences": [
        { "anchor": "s1", "text": "床前明月光，疑是地上霜。" },
        { "anchor": "s2", "text": "举头望明月，低头思故乡。" }
      ]
    }
  ]
}
```

- `books` 的键是稳定的教材代号，`units` 的键是 `<教材代号>/<单元代号>`；作品通过代号引用它们。
- `title` 与 `author` 必填；中文作品 `kind` 可省略，默认 `poem`；英语词表作品 `kind` 必填为 `word-list` 或 `phrase-list`。
- 句子可选 `annotations`、`translation` 与保留字段 `prompt`（预留的情境提示，出现时必须是非空字符串）；注释锚点形如 `<句子锚点>.<代号>`，不能使用保留后缀 `.t`。
- 句子锚点在作品内唯一。复习单元 id 由 `<科目>/<教材>/<单元>/<作品代号>/<锚点>` 派生，例如 `chinese/bx1/u1/jing-ye-si/s1`；英语词表单元为 `english/<教材>/<单元>/<锚点>`。
- 导入时校验 schema、必填字段、作品引用和锚点唯一性，校验失败会拒绝导入并给出原因。
- `migrations` 可选，用于内容包更新后把旧复习单元 id 对齐到新 id；迁移规则见 [docs/formats/content-pack.md](docs/formats/content-pack.md)。

## 核心库接缝

`@study-app/core` 的全部行为从同一条接缝进出：

```ts
const pack = importContentPack(jsonText);
const queue = buildReviewQueue(pack, state, { workId });
const nextState = recordReview(pack, state, unitId, "remember", new Date());
```

- 学习状态只保存复习记录、错字记录与可选的推进位置（`walkPositions`）；每条复习记录包含 `unitId`、ISO 8601 时间戳 `reviewedAt` 和评分 `rating`（`remember` / `forgot` / `wrong`）。
- 到期队列 `buildReviewQueue(pack, state, { dailyCap, scope, examDate, now })`：每日上限默认 100，按 UTC 日统计当前范围内今日已复习的不同单元数并扣减额度，今日已复习单元不再入队；范围可按教材、单元与单元类型（句子/注释/翻译/单词/短语/错字）筛选。
- 调度相关 API：`getUnitSchedule` / `listSchedules` / `daysUntilExam` / `desiredRetentionFor`；复习计划相关 API：`planProgress` / `planReviewScope`；学习状态文件相关 API：`parseLearningState` / `serializeLearningState` / `mergeLearningStates` / `checkClockSkew` / `reconcileLearningState`。
- 逐篇推进队列按作品句子顺序生成：首句提示为标题与作者，其余句提示为上一句原文；注释与翻译各有独立提示，英语提示中文释义、回忆英文词条。`resolveWalkPositionIndex(pack, state, workId)` 把推进位置解析成队列下标（位置失效时按回退规则处理）。
