# 01: 页面过渡：旧页退场、新页进场，带位移与动态模糊

**What to build:** 切页变成一个连续动作——旧页淡出、新页淡入，整页沿镜头行进的反方向滑一小段，位移最快时带方向性动态模糊；场景镜头在同一条时间线里推过去。过渡期间两页自带的挂载动画停掉，结束后没有残留位移、模糊或动画。过渡中途再切页时从当前状态接着走，更早的退场页快速淡出。旧的整层内容位移 / 缩放 / 模糊移除。

**Blocked by:** None (can start immediately)

**Status:** done（`ticket/01-page-transition`，已合入 `v2`）

- [x] 切页时旧页与新页同时在场并交叉淡化；结束后没有残留位移、模糊或动画
- [x] 页面过渡、动态模糊、场景镜头共用同一条时间线：500ms、cubic-bezier(0.33, 0, 0, 1)，两者在同一次提交里起跑
- [x] 位移固定 28px：旧页沿方向滑出并淡出，新页从反方向 28px 处滑入并淡入，不回弹
- [x] 动态模糊由速度驱动（解析导数，与帧率无关）、沿位移方向、只挂在参与过渡的页面图层上；半径低于 0.05px 不挂滤镜，结束即摘掉滤镜与 will-change
- [x] 参与过渡的两页在过渡期间不跑自带的挂载动画；标记只加不删
- [x] 过渡中途再切页从当前状态接着走（不从头重播）；更早的退场页快速淡出，最多三页同时在场；换层在渲染期完成
- [x] 退场中的旧页不可交互，进场中的新页可交互
- [x] 旧的整层内容位移 / 缩放 / 模糊移除，场景状态测试里锁它的断言随之更新
- [x] 减少动态效果下瞬时切换、不加模糊；无 WebGL 时页面过渡照常
- [x] 纯函数层测试覆盖：曲线（两端 0 / 1、速度两端为 0、单调、五个对照点、峰值 4.091 @ 0.194）、模糊半径（两端为 0、峰值在速度最快处、不超过 6px、方向分量与位移分量一致）、位移方向、层状态机（最多三页、打断续走）
- [x] 冒烟脚本断言：切页时两页同时在场、滤镜只在过渡层且结束时摘掉、过渡期间没有页面自带动画、控制台无错
- [x] npm test、typecheck、构建通过

## 落地位置

- `apps/web/src/transition/`：`curve.ts`、`blur.ts`、`direction.ts`、`layers.ts`、`timeline.ts`、`PageTransitionStage.tsx`；`App.tsx` 在路由变化时建时间线，`scene/SceneLayer.tsx` 与 `scene/createScene.ts` 接入共享时间线并移除 `contentShift`。
- 测试：`apps/web/test/transition-curve.test.ts`、`transition-blur.test.ts`、`transition-direction.test.ts`、`transition-layers.test.ts`、`transition-timeline.test.ts`；冒烟新增切页过渡检查。
