# 03: 后退 / 前进走同一套过渡，并记录这次决定

**What to build:** 浏览器后退 / 前进也走同一套页面过渡：位移方向取镜头行进方向的单位反向量，后退沿原路返回；镜头不动的路由对（设置 ↔ 导入导出）改用历史方向。同时把这次决定写成 ADR：页面过渡接管内容层位移与模糊，旧的「内容层随镜头位移与缩放」记为旧做法。

**Blocked by:** 01

**Status:** done（`ticket/03-back-forward-and-adr`，已合入 `v2`）

- [x] 后退 / 前进触发与前进相同的过渡，位移方向沿原路返回
- [x] 镜头不动的路由对改用历史方向（前进向左、后退向右）；镜头移动的路由对不因历史方向翻转
- [x] 历史方向由 history.state 里的递增序号判断，新推入的条目按前进并补序号
- [x] 新 ADR 记录决定与理由，旧做法进 Considered Options；工单 05 的验收条目注明已被取代
- [x] 纯函数层测试覆盖后退方向与镜头不动的路由对

## 落地位置

- `apps/web/src/transition/navDirection.ts`（历史方向与 `history.state` 序号）、`direction.ts`（镜头不动时取历史方向）、`layers.ts` 与 `PageTransitionStage.tsx`（方向沿链路显式传递）、`App.tsx`（装追踪器、规范化 hash 时保留 `history.state`）。
- 测试：`apps/web/test/transition-nav-direction.test.ts`、`transition-direction.test.ts`、`transition-layers.test.ts`；冒烟新增后退 / 前进检查。
- 决定：`docs/adr/0013-page-transition-owns-content-shift.md`。
