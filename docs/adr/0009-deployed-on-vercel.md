# 部署在 Vercel

> 网页版部分已被 [ADR-0012](0012-web-hosted-on-mcode-site.md) 取代：实际发布用的是托管静态站点，Vercel 只保留为备选方案，见 `docs/deploy-web.md`。

网页版和将来的同步后端都部署在 Vercel，使用自有域名。同步后端是 serverless 的，需要另配外部存储。

## Consequences

服务在境外，国内可达性不保证。Vercel 默认签发的证书不被 Android 4.4 信任，legacy 端直连会失败，届时需要在客户端内置信任库。
