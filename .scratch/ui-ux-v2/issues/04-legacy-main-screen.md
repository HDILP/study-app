# 04: legacy：主界面整理

**What to build:** 旧手机主界面的入口层级与信息分组重排：开始复习、逐篇推进各有清晰入口，作品列表与上次推进到哪可见，导入导出等低频操作不抢主入口。

**Blocked by:** 03 legacy：逐篇推进与从位置继续

**Status:** done（`ticket/04-legacy-main-screen`）

- [x] 主界面有独立的逐篇推进入口，能看到每篇作品上次推进到哪
- [x] 导入导出等低频操作与复习入口分层
- [x] 无内容包、无到期、队列完成等空态各有一句必要的实情，不加指路
- [x] 现有功能（导入内容包、导入导出学习状态、到期复习）行为不变
- [x] JVM 测试与 APK 构建通过

## 落地位置

- `legacy-android/src/com/studyapp/legacy/MainActivity.java`：主界面重排成三层——今天（到期数 + 开始复习）、逐篇推进（作品列表）、内容与数据（导入导出）。
- `legacy-android/src/com/studyapp/legacy/WalkWorksView.java`：作品列表视图，主界面与逐篇推进页共用；每篇显示标题、作者、教材/单元、上次推进到与「继续 / 开始」。
- `legacy-android/src/com/studyapp/legacy/WalkActivity.java`：接受作品 id 直接推进；不带作品 id 时显示作品列表。
- `legacy-android/src/com/studyapp/legacy/core/LegacyMainView.java`：主界面信息（今日到期数、作品条目、空态文案），纯 Java 可测。
- `legacy-android/src/com/studyapp/legacy/core/LegacyWork.java`：作品列表的一行，从 works 表读出。
- `legacy-android/src/com/studyapp/legacy/ReviewActivity.java`：空态收成一句实情（无内容包、无单元、无到期、今日复习完成），去掉引导语。
- `legacy-android/src/com/studyapp/legacy/LegacyUi.java`：dp 换算收在一处。

## 层级

- **今天**：今日到期数 + 「开始复习」。
- **逐篇推进**：作品列表，每篇显示上次推进到哪 + 「继续 / 开始」。
- **内容与数据**：导入内容包、导入学习状态、导出学习状态、导出内容包。
- 没有内容包时只留「导入内容包」一个入口，其余不占位。

## 验证

- `bash legacy-android/test.sh`：JVM 测试全绿（新增 3 条：今日到期数、作品列表的上次推进到、空态一句实情）；schema 子集检查与 SQLite 冒烟通过；现代端解析 legacy 导出通过。
- `npm test` / `npm run typecheck` / `npm run conformance`：通过（04 只改 legacy 端，JS 侧无改动）。
- `bash legacy-android/build.sh`：APK 构建通过，v1+v2 签名，minSdkVersion=19。

## 未验证

- 真机 Android 4.4：三层主界面的实际排版与触摸交互、作品列表的滚动性能。
- 低端机的长列表滚动帧率。

## Comments

- 2026-12-27：作品列表从逐篇推进页搬到主界面（工单 04 要求「能看到每篇作品上次推进到哪」），抽成 `WalkWorksView` 给主界面与逐篇推进页共用，不复制一份。
- 2026-12-27：今日到期数、作品条目、空态文案抽成 core 的 `LegacyMainView`，JVM 直接可测；空态文案在测试里钉住「一行、不带指路」。
- 2026-12-27：导入导出的行为没动，只是挪到「内容与数据」这层；没有内容包时只留导入入口。
