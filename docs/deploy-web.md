# 网页版部署说明（Vercel）

应用是纯静态的单页 Web 应用：构建产物在 `apps/web/dist`，运行时不依赖后端，内容包与学习状态都保存在使用者自己浏览器的 localStorage 里。仓库根目录的 `vercel.json` 已经写好构建与路由配置。

## 仓库内已配置

`vercel.json` 的关键项：

| 配置 | 值 | 说明 |
| --- | --- | --- |
| `framework` | `vite` | 使用 Vercel 的 Vite 预设 |
| `installCommand` | `npm install` | 在仓库根目录安装 npm workspaces 依赖 |
| `buildCommand` | `npm run build` | 根脚本会构建 `@study-app/web` |
| `outputDirectory` | `apps/web/dist` | Vite 构建产物 |
| `rewrites` | `/(.*)` → `/index.html` | 单页应用回退，直接访问子路径不 404 |

## 首次部署（需要人工在 Vercel 完成）

> 部署需要 Vercel 账号与 Git 仓库访问权限，本仓库不包含也不应提交任何 Vercel 凭据。以下步骤在 Vercel 控制台或已登录的 Vercel CLI 中人工执行。

1. 把仓库推送到 GitHub / GitLab / Bitbucket（Vercel 需要能读取该仓库）。接入后 Vercel 会在每次 push 时自动构建与部署，编译本身不占用 GitHub Actions 配额。
2. 登录 <https://vercel.com>，选择 **Add New… → Project**，导入这个仓库。
3. 项目设置确认：
   - **Root Directory**：仓库根目录（`./`），不要选 `apps/web`，否则读不到根目录的 `vercel.json` 和 workspace 依赖。
   - **Framework Preset**：Vite（与 `vercel.json` 一致）。
   - **Build Command**：`npm run build`。
   - **Output Directory**：`apps/web/dist`。
   - **Install Command**：`npm install`。
   - **Node.js Version**：22.x（与开发环境一致）。
4. 点击 **Deploy**。构建成功后 Vercel 会给出 `*.vercel.app` 访问地址。
5. 打开该地址验证：导入一个运行时 JSON 内容包 → 打开一篇作品逐篇推进并评分 → 刷新页面，内容包与复习记录仍在。

也可以使用已登录的 CLI（可选）：

```bash
npx vercel          # 首次关联项目，生成预览部署
npx vercel --prod   # 发布到生产
```

CLI 需要先在本地执行 `npx vercel login` 或配置自己的 `VERCEL_TOKEN`；不要把 token 写进仓库。

## 绑定自有域名

1. 在 Vercel 项目的 **Settings → Domains** 里点击 **Add**，输入要绑定的域名（例如 `study.example.com` 或裸域 `example.com`）。
2. 按 Vercel 页面给出的 DNS 提示到域名服务商处添加记录（具体记录值以页面显示为准，常见的形如）：
   - 根域名 / 裸域：`A` 记录指向 Vercel 给出的 IP（如 `76.76.21.21`）。
   - 子域名：`CNAME` 记录指向 `cname.vercel-dns.com`。
3. 等待 DNS 生效，Vercel 会自动校验域名并签发 HTTPS 证书。状态变成 **Valid Configuration** 后即可用自有域名访问。
4. 在 **Domains** 里可以把其中一个设为主域名，并把另一个（例如 `www` 与裸域）配置为 301 跳转。

注意：localStorage 按浏览器 + 源（协议、域名、端口）隔离。更换域名或从 `*.vercel.app` 切到自有域名后，旧地址下的本地学习状态不会自动迁移；需要继续用旧地址，或通过顶部的“导出学习状态 / 导入学习状态”在旧地址导出、在新地址导入完成迁移（导入时会校验内容包对齐与时钟偏差，并合并已有记录）。

## 国内可达性与网络说明

- 按 ADR-0009，网页版部署在 Vercel，服务在境外，**国内可达性不保证**。绑定自有域名不会改变服务器的境内外位置，也可能受到 DNS 解析、链路波动或跨境网络限制影响。
- 如在国内访问不稳定，可换用网络环境或后续把同一份静态构建产物部署到境内可达的静态托管；应用本身不依赖 Vercel 专有功能（只有 `vercel.json` 里的静态重写）。
- Vercel 默认签发的 HTTPS 证书不被 Android 4.4 信任，这会影响后续 legacy 原生端的直连（见 ADR-0009）；现代浏览器和现代手机不受影响。

## 本地验证生产构建

```bash
npm run build
npm run preview -w @study-app/web
```

或直接运行仓库根目录的 `npm test`、`npm run typecheck`、`npm run build`，确认测试、类型检查与静态构建都通过。
