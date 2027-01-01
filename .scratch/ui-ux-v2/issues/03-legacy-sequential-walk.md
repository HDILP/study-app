# 03: legacy：逐篇推进与从位置继续

**What to build:** 旧手机上新增逐篇推进：从作品列表选一篇，按句子、注释、翻译的顺序推进（英语按词条顺序）；提示规则与现代端对齐（每第 3 次复习改用译文作提示）；评分只写记得与不记得；每次展示新单元时把位置落库，退出后再次进入从该单元原地继续；重新导入内容包导致单元消失时按回退规则处理。

**Blocked by:** 02 legacy：位置导入导出保真

**Status:** done（`ticket/03-legacy-sequential-walk`，已合入 `v2`）

- [x] 旧手机能按作品顺序逐个复习单元推进，顺序与现代端一致
- [x] 提示规则与现代端对齐：每第 3 次复习改用译文作提示
- [x] 评分只写记得与不记得，不产生答错与错字
- [x] 位置落在现有 meta 表，不改 schema、不升数据库版本
- [x] 退出后再次进入从上次停留的单元原地继续；单元消失时回退
- [x] JVM 测试覆盖顺序队列、从位置继续、重新导入后的回退；导出带位置

## 落地位置

- `legacy-android/src/com/studyapp/legacy/core/LegacyWalk.java`：顺序队列、译文提示、位置解析与回退、推进会话（纯 Java，9 条 JVM 测试）。
- `legacy-android/src/com/studyapp/legacy/WalkActivity.java`：作品列表（显示每篇作品上次推进到哪）→ 逐个单元推进；展示即写位置，评分只写记得与不记得。
- `legacy-android/src/com/studyapp/legacy/LegacyDatabase.java`：新增 `listWorks()` 与 `listUnitsForWork()`；位置读写仍走工单 02 的 `saveWalkPosition` / `listWalkPositions`（meta 键值表）。
- `legacy-android/src/com/studyapp/legacy/core/ReviewCard.java`：新增 `forUnit(unit, translationCue)`，句子在满 3 次复习后改用译文作提示。
- `legacy-android/src/com/studyapp/legacy/MainActivity.java`：主界面加「逐篇推进」入口（入口层级整理见工单 04）。
- `legacy-android/AndroidManifest.xml`：注册 `.WalkActivity`。

## 对齐口径（与现代端一致）

- 顺序队列：中文按句子，每句依次是句子、注释、翻译；英语按词条；与核心库 `sequentialItemsForWork` 同序。
- 译文提示：核心库按该句的**复习记录总数**判断（满 3 次后那一句下一次出现改用译文），legacy 用同一条规则：复习记录数是 3 的倍数时用译文作提示，没有译文的句子不换提示。
- 位置记「当前展示的复习单元」：进入逐篇推进与翻到下一个单元时写入，评分不改变位置；到期复习不写位置。
- 回退：位置指向的单元在重新导入内容包后消失时，退到该作品内仍存在且 `updatedAt` 最新的一条，都没有则从第一个单元开始。

## 验证

- `bash legacy-android/test.sh`：JVM 测试全绿（新增 9 条：顺序队列、译文提示、从位置继续、位置失效回退、评分不推进位置、位置随导出带回）；schema 子集检查与 CRUD 冒烟通过。
- `npm test` / `npm run typecheck` / `npm run conformance`：通过（03 只改 legacy 端，JS 侧无改动）。
- Android 4.4（API 19）编译与打包：`bash legacy-android/build.sh` 产出 `legacy-app.apk`，v1+v2 签名、`minSdkVersion=19`。

## 未验证

- 真机 Android 4.4：作品列表与推进流程的触摸交互、退出再进入时位置的落库表现，只能在设备上确认。
- 低端机的长列表滚动性能。

## Comments

- 2026-12-27：工单 02 合入 `v2`（`181b545`）后开工，位置读写直接复用 02 的 `WalkPositionStore` 与 `LegacyDatabase.saveWalkPosition/listWalkPositions`，没有新增表或列。
- 2026-12-27：`LegacyWalk` 做成纯 Java 状态机（顺序队列 + 位置解析 + 游标），JVM 可直接测；Activity 只做胶水（建视图、写库）。评分不改位置、只有翻页才推进游标，这条规则在测试里钉住。
- 2026-12-27：作品列表与「上次推进到」先在 03 里做出可用版本，04 再重排主界面的层级与信息分组。
