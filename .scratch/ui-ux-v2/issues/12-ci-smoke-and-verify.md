# 12: CI 冒烟与全量验证

**What to build:** GitHub Actions 加 Playwright 冒烟（每条路由能渲染、控制台无错、没有 WebGL 时退化为 CSS）；核心、Web、legacy、一致性套件全绿；README 与格式文档同步到新状态。

**Blocked by:** 03 legacy：逐篇推进与从位置继续, 04 legacy：主界面整理, 11 文案清理与可读性收尾

**Status:** done（`ticket/12-ci-smoke-and-verify`，已合入 `v2`；2026-12-31 推送后 GitHub Actions 三个作业通过）

- [x] CI 里有一条 Playwright 冒烟作业，覆盖各路由渲染、无控制台错误与无 WebGL 降级
- [x] 核心库测试、Web 测试、类型检查、构建、一致性套件、legacy JVM 测试与 APK 构建全绿
- [x] README 的能力与目录说明反映 v2 的现状
- [x] 学习状态格式文档包含推进位置字段
