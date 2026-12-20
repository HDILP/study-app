# 12: 现代端打包

**What to build:** 学习者在 Windows 桌面和安卓手机上都能装上这个应用来用。

**Blocked by:** 01 项目骨架与逐篇推进

**Status:** ready-for-human

- [ ] 同一套 Web UI 打包成 Windows 桌面应用，能完成逐篇推进的完整流程
- [ ] 同一套 Web UI 打包成安卓应用，能完成逐篇推进的完整流程
- [x] 两个打包产物共用同一份前端代码，没有第二套组件体系

## Comments

- 2026-12-20：配置与共享前端完成（ticket/12 合并提交 `14b9850`）：`apps/desktop`（Tauri v2）与 `apps/mobile`（Capacitor 8 + android 工程）复用同一份 `apps/web` 构建产物与前端代码，详见 `docs/packaging.md`。沙箱无 Rust/Windows 工具链与 JDK 21/Android SDK 36，未实际生成 Windows 安装包和 Android APK，前两项保持未勾选，需在对应工具链环境验收。
