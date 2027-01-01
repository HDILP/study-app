# legacy 端（Android 4.4 / API 19）

手写的原生 Android 应用，目标 Android 4.4，只使用系统自带界面与存储组件（见 ADR-0007）。它不实现 FSRS 调度器，只用固定规则推进到期日；复习记录带真实时间戳和评分导出，由现代端导入后从复习记录重放调度器（见 ADR-0005）。

## 固定推进规则（LegacySchedule）

| 情况 | 下次到期日 |
| --- | --- |
| 新单元（没有任何复习记录） | 现在（立即可复习） |
| 最后一次评分 `remember`（记得） | 该次复习时间 + 4 天 |
| 最后一次评分 `forgot`（不记得）或 `wrong`（答错） | 该次复习时间 + 1 天 |

- 每个单元只取最后一次复习记录（按 `reviewedAt` 最大；时间相同取记录列表中靠后的一条），不实现 FSRS 或任何间隔算法。
- 今日队列：选出 `dueAt <= now` 的单元，按到期时间升序；并列先按 `units.sort_order`，再按 `unit_id` 稳定排序。已到期的旧单元排在新单元之前。
- 时间全部按毫秒计算，`LegacySchedule.selectDue(units, reviews, nowMillis)` 支持注入 `now` 便于测试；该函数只读，不修改复习记录。
- 每次评分写入一条真实复习记录（`reviews.unit_id, reviewed_at, rating`），`reviewed_at` 是点击评分时的 `System.currentTimeMillis()` 转 UTC ISO 8601（`ISO8601.toIso`），`rating` 只写 `remember` 或 `forgot`。

## 操作流程

主界面分三层：**今天**（到期复习）、**逐篇推进**（作品列表，每篇显示上次推进到哪）、**内容与数据**（导入导出等低频操作）。主入口用按钮，低频操作是文字行，层级由布局自己表达。没有内容包时只留一句实情与两个导入入口，其余不占位。空态只留一句必要的实情，不加指路。

1. 「导入内容包」（内容与数据里）：选择 `study-app/pack@1` JSON 文件，写入 `works`/`units` 等表。
2. 「导入学习状态」：选择 `study-app/learning-state@1` 文件，合并导入复习记录、错字、推进位置与学习者设置（已有的复习记录、错字、设置都会保留）。文件里没有推进位置时照常导入。
3. 「开始复习」（今天这层）：
   - 读 SQLite 的 `units` 与 `reviews`，用固定规则选出今日队列。
   - 逐条展示提示（句子用上一句或标题作者；注释用词与原句；翻译用原句；单词/短语用中文释义，可附音标与词性）和挖空答案（中文答案把非标点、非空白字符等长遮罩为全角 `＿` 并保留标点与空格；英语单词/短语回忆英文词条，保留空格、其余字符遮罩为半角 `_`）。
   - 学习者在脑中回忆后点击「记得」或「不记得」：立刻显示答案并写入一条带真实时间戳的复习记录，然后点「下一题」。
   - 队列完成显示「今日复习完成，本次复习 N 个单元。」。
   - 无内容包、内容包无单元或今日无到期时给出中文空态提示，不会写入任何记录。
4. 「逐篇推进」（逐篇推进这层）：主界面的作品列表里点「继续」直接进那篇。
   - 作品列表：每篇作品显示标题、作者与教材单元、卡片预览（中文前 3 句，英语前 5 个词条）、上次推进到哪（推进位置的复习单元内容）；有位置时入口是「继续」，没有位置时是「开始」。
   - 选一篇后按顺序推进：中文按句子，每句依次是句子、注释、翻译；英语按词条。提示与到期复习一致（句子用上一句或标题作者；注释用词与原句；翻译用原句；单词与短语用中文释义）。
   - 句子的复习记录数是 3 的倍数时，这一次改用译文作提示（与现代端一致，练由意及文）。
   - 评分只写「记得」与「不记得」，写入带真实时间戳的复习记录；不产生「答错」与错字。
   - 每次展示新单元时写入推进位置，评分不改变位置；退出后再次进入从上次停留的单元原地继续；本篇完成后回主界面。
5. 「导出学习状态」（内容与数据里）：导出文件（`study-app/learning-state@1`）包含 SQLite 中全部真实复习记录、`pack.id`/`pack.version`、`exportedAt`、导入并保留的 `characterErrors`、推进位置 `walkPositions` 与 `settings`。把文件交给现代端导入，现代端会从复习记录重放 FSRS；旧手机的 +4/+1 到期日不会进入现代端调度结果。

## 推进位置

推进位置记「逐篇推进停在哪个复习单元」，随学习状态跨设备传递（见 ADR-0010）。

- 落库用现有的 `meta` 键值表：每篇作品一行，键为 `walk.position.<作品 id>`，值为 `{"unitId":"…","updatedAt":"…"}`。不改 schema、不升数据库版本。
- 导入时同一作品的位置取 `updatedAt` 最新的一条，时间相同取导入方；已存位置更新则保留。
- 导出时原样写回 `walkPositions`；没有位置时省略该字段。
- 重新导入内容包会重建 `units`，位置可能失效；逐篇推进入口按回退规则处理（见工单 03）。
- 逐篇推进每次展示新单元时写入位置（同一作品一行），评分不改变位置；位置解析不到时退到该作品内仍存在且 `updatedAt` 最新的一条，都没有则从第一个单元开始。

内容包导入与同格式导出是工单 14 对 spec Out of Scope 的具体化：legacy 端需要读取内容包、把单元写入 SQLite 并在导出学习状态时带上 `pack.id`/`pack.version` 才能离线复习与交接，因此有意保留，不视为越界功能。

## 构建与测试

沙箱里的工具链在仓库外：JDK 17 在 `/workspace/.toolchain/jdk17`，Android SDK 在 `/workspace/.toolchain/android-sdk`（`platforms/android-19` + `build-tools/34.0.0`）。`build.sh` 把它们作为 `JAVA_HOME` / `ANDROID_HOME` 的默认值，可用环境变量覆盖。沙箱没有 Gradle、没有模拟器与 system image、没有 adb 设备，所以只走手工流水线（`aapt2 → javac → d8 → zipalign → apksigner`），不要下载 Gradle / AndroidX。

```bash
bash legacy-android/test.sh    # 纯 Java JVM 测试 + SQLite 3.7.11 子集/CRUD 冒烟 + 现代端解析导出验证
bash legacy-android/build.sh   # aapt2 -> javac -> d8 -> zipalign -> apksigner（v1+v2），输出 build/legacy-app.apk
```

构建产物（`build/`、`*.apk`、keystore）不入库。签名后的 APK 由构建脚本输出到 `legacy-android/build/legacy-app.apk`，最终副本放在仓库外的 `/workspace/artifacts/legacy-app.apk`。

## 已验证与未验证

已验证（沙箱内可自动复现）：

- 纯 Java JVM 测试：固定规则（新单元到期、记得 +4 天、不记得/答错 +1 天、到期边界毫秒、多次复习取最后一次、排序与稳定并列、只读）、挖空与提示展示（英语提示中文释义、回忆英文词条并半角挖空）、真实时间戳 round-trip、复习闭环导出 round-trip、内容包保留 `prompt` 与拒绝保留后缀 `.t` 注释。
- SQLite schema 与复习查询/写入语句仅用 SQLite 3.7.11 支持的语法子集（`legacy-android/tests/check_schema.py` 扫描禁止特性并在 Python sqlite3 中执行冒烟）。
- 现代端解析旧手机导出的复习记录、与主设备状态合并、重放 FSRS 调度：`packages/core/test/legacy-handoff.test.ts` 与 `legacy-android/tests/verify-export.mjs`。
- 推进位置在旧手机上的保真：导入读下、同一作品取最新、落 `meta` 键值表、导出原样带回；位置经核心库解析、序列化、内容包对齐与多设备合并走一圈不丢（JVM 测试 + `verify-export.mjs`）。
- 逐篇推进：顺序队列（中文句子、注释、翻译；英语词条）、第 3 次复习改用译文作提示、从上次位置继续、位置失效后的回退、评分不推进位置、位置随导出带回（`LegacyWalkTest`）。
- 主界面：今日到期数、作品列表的上次推进到、空态文案（`LegacyMainViewTest`）。
- APK 构建成功；`apksigner verify --verbose` 显示 v1 与 v2 签名均为 true；`aapt d badging` 显示 `minSdkVersion=19`。

未验证（沙箱缺少 Android 4.4 真机/模拟器与 adb）：

- 在真实 Android 4.4 设备上安装、启动与触摸交互（导入文件选择器、ReviewActivity 的点击与列表滚动、WalkActivity 的作品列表与推进流程、导出文件分享面板）。
- 主界面重排后的实际排版与触摸交互（今天 / 逐篇推进 / 内容与数据三层、主界面里的作品列表），以及低端机长列表的滚动帧率。
- 真实设备的本地时区/时钟漂移表现（仅验证 UTC ISO 8601 生成与读取；设备时钟校正由现代端导入时提示）。
