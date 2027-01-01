# 05: 网页版部署到 Vercel

**What to build:** 学习者在浏览器里打开自己的域名就能用这个应用。

**Blocked by:** 01 项目骨架与逐篇推进

**Status:** wontfix（Vercel 方案未采用，网页版改用托管站点，见 ADR-0012；代码部分已随 `ticket/05-web-persistence-deploy` 合入）

- [ ] 网页版部署在 Vercel 并绑定自有域名
- [x] 应用在浏览器里能完成逐篇推进的完整流程
- [x] 学习状态保存在本地，刷新页面不丢

## Comments

- 2026-12-20：代码部分完成（ticket/05 提交 `35c3244`）：localStorage 持久化与刷新不丢已通过单元测试和 Playwright 冒烟；`vercel.json` 与 `docs/deploy-web.md` 已准备。沙箱没有 Vercel 账号凭据，未执行真实部署与自有域名绑定，第一项保持未勾选，需人工按 `docs/deploy-web.md` 完成。
