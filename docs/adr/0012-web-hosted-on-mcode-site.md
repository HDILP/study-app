# 网页版部署在托管静态站点

2026-12-31，网页版发布到托管静态站点 <https://study-review.space.mcode.cn>（网站节点 `479939760903268`，主域 `study-review`），内容为 `v2` 的 `apps/web/dist`。构建产物是纯静态单页应用，hash 路由不依赖服务器重写，任何静态托管都能运行。

这取代 ADR-0009 中「网页版部署在 Vercel」的部分：`vercel.json` 与相关配置保留为备选方案，但 Vercel 从未真正部署过（见 `.scratch/v1/issues/05-deploy-web-to-vercel.md` 的说明）。将来的同步后端仍需另选主机；本决定只覆盖网页版静态站点。

## Consequences

- 站点与 GitHub 仓库分离：更新要重新构建，再把 `apps/web/dist` 原地替换到同一站点；仓库里不保存部署凭据。
- 托管平台在页面右下角注入固定的水印；应用用一条只在检测到水印时生效的底部留白避免遮挡（见 `docs/deploy-web.md`）。
- 用户数据仍只存在各自浏览器的 localStorage，按源（协议、域名、端口）隔离；换域名要用学习状态的导出 / 导入迁移。
