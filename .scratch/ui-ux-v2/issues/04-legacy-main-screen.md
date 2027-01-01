# 04: legacy：主界面整理

**What to build:** 旧手机主界面的入口层级与信息分组重排：开始复习、逐篇推进各有清晰入口，作品列表与上次推进到哪可见，导入导出等低频操作不抢主入口。

**Blocked by:** 03 legacy：逐篇推进与从位置继续

**Status:** done（`ticket/04-legacy-main-screen`，已合入 `v2`）

- [x] 主界面有独立的逐篇推进入口，能看到每篇作品上次推进到哪
- [x] 导入导出等低频操作与复习入口分层
- [x] 无内容包、无到期、队列完成等空态各有一句必要的实情，不加指路
- [x] 现有功能（导入内容包、导入导出学习状态、到期复习）行为不变
- [x] JVM 测试与 APK 构建通过

## 落地位置

- `legacy-android/src/com/studyapp/legacy/MainActivity.java`：主界面按三层渲染——今天、逐篇推进、内容与数据；主入口是按钮，低频操作是文字行。
- `legacy-android/src/com/studyapp/legacy/WalkWorksView.java`：作品列表视图，主界面与逐篇推进页共用；每篇显示标题、作者与教材单元、卡片预览、上次推进到与入口。
- `legacy-android/src/com/studyapp/legacy/WalkActivity.java`：接受作品 id 直接推进；不带作品 id 时显示作品列表；本篇完成回主界面。
- `legacy-android/src/com/studyapp/legacy/core/LegacyMainView.java`：主界面的结构与信息（三层分组、到期数、作品条目与预览、空态文案），纯 Java 可测。
- `legacy-android/src/com/studyapp/legacy/core/LegacyWork.java`：作品列表的一行，从 works 表读出。
- `legacy-android/src/com/studyapp/legacy/ReviewActivity.java`：空态收成一句实情（无内容包、无单元、无到期、今日复习完成），去掉引导语。
- `legacy-android/src/com/studyapp/legacy/LegacyUi.java`：dp 换算收在一处（三个界面都用它）。

## 层级

- **今天**：今日到期数；到期时给「开始复习」按钮（0 到期时只留一句实情，不给点进去的空页）。
- **逐篇推进**：作品列表，每篇显示卡片预览与上次推进到哪，入口是「继续 / 开始」。
- **内容与数据**：导入内容包、导入学习状态、导出学习状态、导出内容包（文字行，不用按钮抢主入口）。
- 没有内容包时只留一句实情与两个导入入口，其余不占位。

## 评审后的取舍

- **作品列表放在主界面**：工单 04 要求「能看到每篇作品上次推进到哪」，所以每篇都列出；用卡片预览（中文前 3 句、英语前 5 个词条）控制列表长度，对齐 spec 的作品卡片口径。
- **没有内容包时保留「导入学习状态」**：旧版可以先导学习状态再导内容包，这条路径留着；导出入口没有内容包时没有意义，隐藏（导出函数本身没改，仍会报「请先导入内容包」）。
- **空态在主界面可见**：没有内容包时主界面显示「尚未导入内容包。」，不只写在被藏起来的页面里。

## 验证

- `bash legacy-android/test.sh`：JVM 测试全绿（新增 6 条：今日到期数、三层分组、没有内容包时只留导入入口、作品列表的上次推进到、卡片预览、空态一句实情）；schema 子集检查与 SQLite 冒烟通过；现代端解析 legacy 导出通过。
- `npm test` / `npm run typecheck` / `npm run conformance`：通过（04 只改 legacy 端，JS 侧无改动）。
- `bash legacy-android/build.sh`：APK 构建通过，v1+v2 签名，minSdkVersion=19。

## 未验证

- 真机 Android 4.4：三层主界面的实际排版与触摸交互、作品列表的滚动性能。
- 低端机的长列表滚动帧率。

## Comments

- 2026-12-27：作品列表从逐篇推进页搬到主界面（工单 04 的验收要求「能看到每篇作品上次推进到哪」），抽成 `WalkWorksView` 给两处共用，不复制一份。
- 2026-12-27：今日到期数、作品条目、卡片预览、空态文案与三层分组抽成 core 的 `LegacyMainView`（纯 Java，JVM 直接可测）；空态文案在测试里钉住「一行、不带指路」。
- 2026-12-27：导入导出的行为没动，只是挪到「内容与数据」这层并改成文字行；没有内容包时只留导入入口。
- 2026-12-27：按 spec 评审修：空态在主界面可见；层级由布局表达（主入口按钮 vs 次级文字行）而不只靠标题；卡片加预览；去掉「回忆后自评」等引导语；内容包名与版本不再拼成 `null null`；主界面不再重复查单元表；删掉失去调用方的 `getWorksSummaryText()`。
