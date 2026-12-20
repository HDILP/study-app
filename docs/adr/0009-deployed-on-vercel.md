# 部署在 Vercel

网页版和将来的同步后端都部署在 Vercel，使用自有域名。同步后端是 serverless 的，需要另配外部存储。

## Consequences

服务在境外，国内可达性不保证。Vercel 默认签发的证书不被 Android 4.4 信任，legacy 端直连会失败，届时需要在客户端内置信任库。
