# 现代端打包（Windows 桌面 / Android）

现代端只有一套 Web UI：`apps/web`。两个原生壳都只负责加载这份前端构建产物，不复制、不重写任何组件（见 ADR-0006）。

| 目标 | 壳 / 工具 | 打包工程目录 | 前端产物来源 |
| --- | --- | --- | --- |
| Windows 桌面 | Tauri v2 | `apps/desktop/src-tauri` | `apps/web/dist`（`frontendDist: "../../web/dist"`） |
| Android | Capacitor 8 | `apps/mobile` + `apps/mobile/android` | `apps/web/dist`（`webDir: "../web/dist"`） |
| 网页版 | 托管静态站点（见 `docs/deploy-web.md`） | `apps/web` | `apps/web/dist` |

两个壳的标识一致：应用名「复习」，应用 id `com.studyapp.review`（Tauri `identifier` 与 Capacitor `appId`）。

## 共同源码约束

- 界面、样式、状态和业务逻辑只改 `apps/web`。`apps/desktop` 与 `apps/mobile` 只放打包配置和原生壳，不新增第二套组件体系。
- 两个打包命令都先构建 `apps/web`（`npm run build -w @study-app/web`），再使用同一份 `apps/web/dist`。不要分别为桌面和手机维护两份前端产物。
- `apps/web` 代码只能使用浏览器 / WebView 能力（DOM、localStorage、File API 等），不能用 Node API。桌面与 Android 的 WebView 都以站点根路径提供资源，Vite 保持默认 `base` 即可。
- 内容包、学习状态、localStorage 键名等逻辑留在 Web 层共享；原生壳不保存第二份学习状态。若某个 Web API 在 WebView 中行为不同，在 `apps/web` 内适配，而不是在壳里复制界面。
- Tauri 开发端口固定为 `http://localhost:5173`（`apps/web/vite.config.ts` 设置了 `strictPort: true`）；改端口时同步更新 `tauri.conf.json` 的 `devUrl`。
- Tauri 的 `beforeDevCommand` / `beforeBuildCommand` 以 `apps/desktop` 为工作目录执行，所以命令写成 `npm --prefix ../.. run ... -w @study-app/web`。应通过根脚本或 `apps/desktop` 内的脚本运行 Tauri CLI。
- Capacitor 固定在 8.x（CLI 要求 Node >= 22）。Capacitor 9 要求 Node >= 24，升级前先确认本机 Node 版本。
- `apps/mobile/android` 由 `npx cap add android` 生成并纳入版本库；其中 `app/src/main/assets/public`、`capacitor.config.json` 等由 `cap sync` 生成的文件已在 `apps/mobile/android/.gitignore` 中忽略，不要手动编辑或提交。

## 根目录脚本

| 命令 | 作用 |
| --- | --- |
| `npm run package:desktop` | 构建 `apps/web` 并执行 Tauri Windows 打包（`apps/desktop` 的 `tauri build`） |
| `npm run dev:desktop` | 启动 Vite 开发服务器并以 Tauri 桌面窗口调试 |
| `npm run package:android` | 构建 `apps/web` 并执行 `cap sync android`，把最新前端同步进 Android 工程 |
| `npm run open:android -w @study-app/mobile` | 用 Android Studio 打开 `apps/mobile/android` |
| `npm run add:android -w @study-app/mobile` | 仅当删除 `apps/mobile/android` 后需要重新生成平台目录时使用 |

## Windows 桌面（Tauri v2）

### 前置

- Windows 10/11（`bundle.targets` 为 `nsis`，安装包需要在 Windows 主机上构建）。
- Node.js 22 及以上，在仓库根目录执行过 `npm install`（工作区已把 `@tauri-apps/cli` 放在 `apps/desktop` 的 devDependencies）。
- Rust 稳定工具链（`rustup`，含 `cargo`）以及 MSVC C++ 生成工具（Visual Studio Build Tools 的「使用 C++ 的桌面开发」）。
- WebView2 Runtime（Windows 10/11 通常已自带）。

### 命令

```bash
npm install
npm run package:desktop
```

- `npm run package:desktop` 会调用 `apps/desktop` 的 `tauri build`；Tauri 先执行 `beforeBuildCommand` 构建 `apps/web/dist`，再编译 Rust 壳并生成安装包。
- 产物位置：`apps/desktop/src-tauri/target/release/bundle/nsis/`（安装程序 .exe）。可执行文件由 Cargo 输出为 `study-app-desktop.exe`，窗口标题为「复习」。
- 只构建 NSIS 是因为产品名为中文「复习」，WiX（MSI）在默认 code page 1252 下无法编码中文（`LGHT0311`）；NSIS 可以正常生成中文名称的安装程序。
- 开发调试：

  ```bash
  npm run dev:desktop
  ```

  Tauri 会用 `beforeDevCommand` 启动 Vite（`http://localhost:5173`），再打开桌面窗口；修改 `apps/web` 代码会热更新。

### 关键配置

- `apps/desktop/src-tauri/tauri.conf.json`：`devUrl`、`frontendDist`、`beforeDevCommand`、`beforeBuildCommand`、窗口标题与尺寸、`bundle.icon` / `targets`。
- `apps/desktop/src-tauri/Cargo.toml`：`tauri` 2 与 `tauri-build` 2；`src/main.rs` 只启动 Tauri 窗口。
- `apps/desktop/src-tauri/capabilities/default.json`：主窗口默认权限（当前 Web UI 不调用 Tauri 原生 API，只需要默认核心权限）。
- `apps/desktop/src-tauri/icons/`：桌面图标（32/128/256 PNG 与多尺寸 ICO）。

## Android（Capacitor 8）

### 前置

- Node.js 22 及以上，在仓库根目录执行过 `npm install`（`@capacitor/cli`、`@capacitor/core`、`@capacitor/android` 位于 `apps/mobile`）。
- JDK 21（生成的 `apps/mobile/android/app/capacitor.build.gradle` 使用 `JavaVersion.VERSION_21`）。
- Android SDK：Platform API 36（工程的 `compileSdk` / `targetSdk` 为 36，`minSdk` 为 24），并设置 `ANDROID_HOME` 或 `apps/mobile/android/local.properties` 中的 `sdk.dir`。
- 推荐安装 Android Studio（自带 JDK 与 SDK 管理）；命令行构建使用仓库内的 Gradle Wrapper（Gradle 8.14.3，首次运行会下载发行包）。

### 命令

```bash
npm install
npm run package:android
```

- `npm run package:android` 会先构建 `apps/web/dist`，再执行 `cap sync android`：把同一份前端复制到 `apps/mobile/android/app/src/main/assets/public` 并生成 `capacitor.config.json`。每次改动 `apps/web` 后、编译 APK 前都要重新执行。
- 生成调试 APK（`package:android` 之后）：

  ```powershell
  # Windows
  cd apps\mobile\android
  gradlew.bat assembleDebug
  ```

  ```bash
  # macOS / Linux
  cd apps/mobile/android
  ./gradlew assembleDebug
  ```

  产物：`apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`，可侧载到 Android 手机或安装到模拟器。
- 也可以用 Android Studio：先 `npm run package:android`，再 `npm run open:android -w @study-app/mobile`，然后点击 Run。
- 正式发布 APK 需要在 Android Studio 或 Gradle 中配置签名 keystore；本仓库不提交签名密钥。

### 关键配置

- `apps/mobile/capacitor.config.ts`：`appId: "com.studyapp.review"`、`appName: "复习"`、`webDir: "../web/dist"`、`server.androidScheme: "https"`。
- `apps/mobile/android/`：Capacitor 生成的 Android 工程，`app_name` 与 `applicationId` 已按上面的配置生成。默认启动图标沿用 Capacitor 模板，需要时可替换 `app/src/main/res/mipmap-*` 下的资源。
- `apps/mobile/package.json`：`build:web`、`sync`、`package`、`add:android`、`open:android` 脚本与 Capacitor 依赖。

## GitHub Actions CI

仓库的 `.github/workflows/` 把大部分测试与编译放到 GitHub 托管 runner 上执行，产物通过 Actions artifact 上传（保留 14 天）：

| 工作流 | 触发 | Job | 产物 / 校验 |
| --- | --- | --- | --- |
| `ci.yml` | push 到 `main` / `v1`、PR、手动 | `core-and-web` | `npm test`、`npm run typecheck`、`npm run build`、`npm run conformance` |
| `ci.yml` | 同上 | `legacy-android` | `bash legacy-android/test.sh`、`bash legacy-android/build.sh`，上传 `legacy-android-apk` |
| `package.yml` | push 到 `main` / `v1`、`v*` 标签、手动 | `web` | `apps/web/dist` → `web-dist` |
| `package.yml` | 同上 | `legacy-android` | Android 4.4 双签名 APK → `legacy-android-apk` |
| `package.yml` | 同上 | `android-capacitor` | `npm run package:android` + `./gradlew assembleDebug` → `android-debug-apk` |
| `package.yml` | 同上 | `windows-desktop` | `npm run package:desktop`（Tauri NSIS）→ `windows-desktop` |

- 工具链由 runner 准备：Node 22、JDK 17/21、Android SDK（`platforms;android-19` + `build-tools;34.0.0` 供 legacy 端；`platforms;android-36` + `build-tools;36.0.0` 供 Capacitor 端）、Windows runner 自带 MSVC 与 WebView2，Rust 稳定版由 `dtolnay/rust-toolchain` 安装。
- `package.yml` 只上传调试 / 临时签名产物（legacy 端每次用构建脚本生成临时 keystore）；正式发布签名密钥不入库，需要在自己的构建中配置。
- 网页版发布在托管静态站点（<https://study-review.space.mcode.cn>），由人重新构建后替换站点内容（见 `docs/deploy-web.md` 与 ADR-0012）；仓库不保存部署凭据。

## 沙箱验证情况

以下内容已在本次实现中静态 / 部分验证（2026-12-20）：

- `npm test`、`npm run typecheck`、`npm run build` 通过。
- `tauri.conf.json` 通过 Tauri v2 官方配置 schema 校验；`frontendDist`、图标、`capabilities/default.json` 路径均存在；`Cargo.toml` 可解析；从 `apps/desktop` 执行 `npm --prefix ../.. run build -w @study-app/web`（即 `beforeBuildCommand`）可正常构建。
- Tauri CLI（`@tauri-apps/cli` 2.13.1）能识别工程，但在调用 `cargo metadata` 时因沙箱没有 Rust/cargo 而停止，未进入 Rust 编译与安装包生成。
- Capacitor CLI（8.7.1）执行 `cap add android` 与 `npm run package:android`（含 `cap sync android`）成功，验证了 `webDir` 指向 `apps/web/dist`，`strings.xml` / `AndroidManifest.xml` / `capacitor.config.json` 中的 appId 与 appName 正确。

以下产物因沙箱缺少工具链**尚未验证**，不能视为已打包成功：

- Windows：Tauri `nsis` 安装包已由 GitHub Actions（`windows-latest`）成功生成并上传 artifact；Windows 上安装、启动与交互尚未在真实设备验证。
- Android：Capacitor 调试 APK 已由 GitHub Actions（`android-debug-apk`）成功构建；真机 / 模拟器安装运行与交互尚未验证。

## 人工验收步骤

在具备工具链的机器上分别完成：

1. Windows 桌面
   - 在 Windows 主机执行 `npm install`、`npm run package:desktop`，确认 `target/release/bundle/nsis` 下生成安装包（或直接从 GitHub Actions `windows-desktop` artifact 下载）。
   - 安装并启动「复习」，确认窗口标题为「复习」、界面为中文。
   - 导入一个运行时 JSON 内容包 → 打开「作品」→ 进入「逐篇推进」→ 显示提示与答案 → 选择「记得」/「不记得」并确认队列继续推进。
2. Android
   - 在装有 JDK 21 与 Android SDK 36 的机器执行 `npm run package:android`，随后在 `apps/mobile/android` 执行 `./gradlew assembleDebug`（Windows 用 `gradlew.bat`），确认生成 `app-debug.apk`。
   - 把 APK 安装到 Android 手机或模拟器，启动「复习」，确认中文界面正常、无空白页。
   - 重复上述内容包导入 → 作品 → 逐篇推进 → 评分的完整流程。
