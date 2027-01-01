# 02: 每页一个滚动盒子：旧页冻结在原滚动位置退场，新页从顶部开始

**What to build:** 页面不再共用一个文档滚动条，每页一个固定高度的滚动容器。切页时旧页停在自己原来的滚动位置退场，新页从顶部开始。

**Blocked by:** 01

**Status:** done（`ticket/02-per-page-scroll`，已合入 `v2`）

- [x] 文档不再滚动；每页一个固定高度的滚动容器，各页滚动位置互不影响
- [x] 切页时旧页冻结在原滚动位置退场，新页从顶部开始
- [x] 全部路由（起始页、到期复习、作品列表、逐篇推进、搜索、错字、设置、导入导出）渲染与滚动正常，冒烟全绿
- [x] 原本依赖整页高度的两条最小高度规则随之调整；没有页面出现双滚动条或内容被裁掉
- [x] 纯函数层测试覆盖各页滚动位置互不影响

## 落地位置

- `apps/web/src/transition/layers.ts` 与 `PageTransitionStage.tsx`：每层一个 `absolute; inset: 0; overflow: auto` 的滚动盒子。
- `apps/web/src/styles.css`：`html, body` 改为 `height: 100%; overflow: hidden`，`.page-stage` 固定铺满，`.start-page` 加 `overflow: clip`。
- 测试：`apps/web/test/transition-layers.test.ts`；冒烟新增每页滚动盒子检查。
