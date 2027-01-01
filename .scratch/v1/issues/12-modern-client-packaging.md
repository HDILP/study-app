# 12: 现代端打包

**What to build:** 学习者在 Windows 桌面和安卓手机上都能装上这个应用来用。

**Blocked by:** 01 项目骨架与逐篇推进

**Status:** done（已实现并合入 `v1`，分支 `ticket/12-modern-packaging`；真机安装与逐篇推进交互未验收，见下方评论）

- [ ] 同一套 Web UI 打包成 Windows 桌面应用，能完成逐篇推进的完整流程
- [ ] 同一套 Web UI 打包成安卓应用，能完成逐篇推进的完整流程
- [x] 两个打包产物共用同一份前端代码，没有第二套组件体系

## Comments

- 2026-12-20：配置与共享前端完成（ticket/12 合并提交 `14b9850`）：`apps/desktop`（Tauri v2）与 `apps/mobile`（Capacitor 8 + android 工程）复用同一份 `apps/web` 构建产物与前端代码，详见 `docs/packaging.md`。沙箱无 Rust/Windows 工具链与 JDK 21/Android SDK 36，前两项保持未勾选，需在对应工具链环境验收。

- 2026-12-20：GitHub Actions 打包验证（commit `e5bd0e5`，Package run `50592578072`）：`Web dist`、`Legacy Android APK`、`Android APK (Capacitor)`（`android-debug-apk`）成功；`Windows desktop (Tauri)` 的 NSIS 安装程序已生成，但同一次构建中的 MSI 因中文产品名在 WiX code page 1252 下报 `LGHT0311` 失败。随后把 `bundle.targets` 改为仅 `nsis` 并更新工作流与文档（不再产出 MSI）。commit `d2a564a` 的 Package run `50593121919` 全部成功，已上传 `windows-desktop`（NSIS 安装程序）、`android-debug-apk`、`legacy-android-apk`、`web-dist` 四个 artifact；Windows 与 Android 真机安装、启动和逐篇推进交互仍待人工验收，前两项保持未勾选。
