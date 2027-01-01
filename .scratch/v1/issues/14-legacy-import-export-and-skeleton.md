# 14: legacy 端：导入导出与项目骨架

**What to build:** 学习者把主设备导出的文件拷到一台 Android 4.4 的旧手机上，旧手机能打开它，也能再导出回去。

**Blocked by:** 06 多设备合并与时钟校验、13 一致性测试套件

**Status:** done（已实现并合入 `v1`，分支 `ticket/14-legacy-skeleton`；Android 4.4 真机安装与实机安装未验证，见下方评论）

- [ ] 原生 Android 应用能在 Android 4.4 上安装运行
- [x] 能导入主设备导出的文件，读出内容包和复习记录
- [x] 能把读到的内容再导出成同格式的文件
- [x] 数据库只用 SQLite 3.7.11 支持的语法子集
- [ ] 生成的安装包同时带新旧两种签名，能在新旧设备上安装

## Comments

- 2026-12-20：已实现并打包（ticket/14 合并提交 `6f59bd9`，修复 `86c2bec`）：原生 Java Android 工程 `legacy-android/`（minSdk 19），可导入内容包与学习状态、SQLite 存储并同格式导出，SQL 仅用 3.7.11 子集，APK 同时含 v1+v2 签名。已通过 JVM 测试、SQL 校验、现代端解析校验与 APK 构建；签名 APK 位于 `/workspace/artifacts/legacy-app.apk`。沙箱无 Android 4.4 真机/模拟器，安装运行与新老设备实机安装未验证，相关两项保持未勾选。GitHub Actions Package run `50593121919` 已成功构建并上传 `legacy-android-apk`（API 19，v1+v2 签名），artifact 保留 14 天。
