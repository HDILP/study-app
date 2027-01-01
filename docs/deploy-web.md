# 网页版部署

应用是纯静态的单页 Web 应用：构建产物在 `apps/web/dist`，运行时不依赖后端，内容包与学习状态都保存在使用者自己浏览器的 localStorage 里。路由用的是 hash（`#/`、`#/due` 等），不需要服务器重写规则，任何静态托管都能跑。

## 当前线上地址（2026-12-31 上线，2027-01-01 更新）

| 项 | 值 |
| --- | --- |
| 地址 | <https://study-review.space.mcode.cn> |
| 托管 | MiniMax Code 托管站点（网站节点 `479939760903268`）；主域 `study-review`，该站点最多绑 2 个域名，当前 1 个 |
| 内容 | `v2` 的 `apps/web/dist`（当前上线的是提交 `183c4e2` 的构建产物，2027-01-01 换上了页面过渡版本；其后的「复习计划」改动尚未发布，本地构建产物已与线上不同） |
| 数据 | 只存在访问者浏览器的 localStorage；首次打开需在起始页「导入内容包」 |

### 更新站点

1. 在仓库根目录 `npm run build`，产物在 `apps/web/dist`。
2. 把同一份 `apps/web/dist` 原地替换到该站点（保持域名不变）。替换内容对该站点的所有域名同时生效，没有灰度；线上站对外公开，替换前需要学习者同意。
3. 替换后核对线上真的换了：地址返回的资源文件名应与本地 `apps/web/dist/assets/` 一致，再打开起始页确认本轮改动在（文件名变了才说明是新构建）。

### 平台水印

托管平台会在页面右下角注入一个固定的「Created by MiniMax Code」水印（约 40px 高，`z-index: 9999`）。`apps/web/src/styles.css` 末尾有一条 `body:has(.minimax-ball-content)` 的规则，只在检测到水印时给页面底部留 84px，避免水印盖住起始页的「设置 / 导入导出」等底部控件；本地开发与打包壳里没有水印，这条规则不生效。平台没有关闭水印的开关。

## 换域名或换托管

localStorage 按浏览器 + 源（协议、域名、端口）隔离。换地址后旧地址下的本地学习状态不会自动迁移：在旧地址进入起始页「导入导出」→「导出学习状态」，到新地址同样位置导入即可（导入时会校验内容包对齐与时钟偏差，并合并已有记录）。

## 备选：Vercel（未采用）

仓库根目录保留了 `vercel.json`（ADR-0009 的原始方案），但 Vercel 从未真正部署过（见 `.scratch/v1/issues/05-deploy-web-to-vercel.md`）；网页版线上用的是上面的托管站点（见 ADR-0012）。需要时仍可在 Vercel 导入本仓库：Root Directory 选仓库根目录、Framework Preset 选 Vite、Build Command `npm run build`、Output Directory `apps/web/dist`、Install Command `npm install`、Node.js 22.x。Vercel 服务在境外，国内可达性不保证；它默认签发的 HTTPS 证书不被 Android 4.4 信任。

## 本地验证生产构建

```bash
npm run build
npm run preview -w @study-app/web
```
