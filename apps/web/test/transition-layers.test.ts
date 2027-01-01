import { describe, expect, it } from "vitest";
import { SCENE_STATES } from "../src/scene/states";
import { routeScene, type Route } from "../src/route";
import {
  isLayerDone,
  layerFrame,
  planLayers,
  type LayerMotion,
  type LayerSnapshot,
} from "../src/transition/layers";
import type { NavDirection } from "../src/transition/navDirection";

const START: Route = { kind: "start" };
const WORKS: Route = { kind: "works" };
const DUE: Route = { kind: "due" };
const TYPOS: Route = { kind: "typos" };
const SEARCH: Route = { kind: "search" };
const SETTINGS: Route = { kind: "settings" };
const IMPORT: Route = { kind: "import" };

const REST = { x: 0, y: 0, opacity: 1 };
/** 过渡时长（规格：500ms）与固定位移（规格：28px）。 */
const MS = 500;
const SHIFT = 28;

function resting(key: string, route: Route, id = 1, scrollTop = 0): LayerSnapshot {
  return { id, key, route, visual: REST, scrollTop };
}

function plan(
  from: readonly LayerSnapshot[],
  key: string,
  route: Route,
  reducedMotion = false,
  navDirection: NavDirection = "forward",
) {
  return planLayers(from, { key, route }, { reducedMotion, navDirection });
}

/** 把一组图层在「过渡开始后 elapsed 毫秒」时的画面状态做成快照，供下一次切页使用。 */
function freeze(layers: readonly LayerMotion[], elapsed: number): LayerSnapshot[] {
  return layers.map((layer) => ({
    id: layer.id,
    key: layer.key,
    route: layer.route,
    visual: layerFrame(layer, elapsed).visual,
    scrollTop: layer.scrollTop,
  }));
}

function shift(visual: { x: number; y: number }): number {
  return Math.hypot(visual.x, visual.y);
}

describe("层状态机：切页", () => {
  it("首屏、同一路由、减少动态效果都不过渡，只留一页在原位", () => {
    for (const result of [
      plan([], "#/", START),
      plan([resting("#/", START)], "#/", START),
      plan([resting("#/", START)], "#/works", WORKS, true),
    ]) {
      expect(result.animated).toBe(false);
      expect(result.layers).toHaveLength(1);
      expect(result.layers[0]?.role).toBe("entering");
      expect(layerFrame(result.layers[0]!, 0).visual).toEqual(REST);
      expect(layerFrame(result.layers[0]!, 123).visual).toEqual(REST);
    }
  });

  it("两页同时在场：旧页沿方向滑出 28px 并淡出，新页从反方向 28px 处滑入并淡入", () => {
    const { layers, animated } = plan([resting("#/", START)], "#/works", WORKS);
    expect(animated).toBe(true);
    expect(layers.map((layer) => layer.role)).toEqual(["leaving", "entering"]);
    const [leaving, entering] = layers;
    expect(leaving?.key).toBe("#/");
    expect(entering?.key).toBe("#/works");
    expect(leaving?.from).toEqual(REST);
    expect(shift(leaving!.to)).toBeCloseTo(SHIFT, 10);
    expect(leaving?.to.opacity).toBe(0);
    expect(shift(entering!.from)).toBeCloseTo(SHIFT, 10);
    expect(entering?.from.opacity).toBe(0);
    expect(entering?.to).toEqual(REST);
    expect(leaving?.to.x).toBeCloseTo(-entering!.from.x, 10);
    expect(leaving?.to.y).toBeCloseTo(-entering!.from.y, 10);

    // 位移方向与镜头行进方向相反
    const a = SCENE_STATES[routeScene(START)].cam;
    const b = SCENE_STATES[routeScene(WORKS)].cam;
    expect(leaving!.to.x * (b[0] - a[0]) + leaving!.to.y * (b[1] - a[1])).toBeLessThan(0);
  });

  it("镜头不动的路由对（设置 ↔ 导入导出）改用历史方向：前进向左、后退向右", () => {
    const forward = plan([resting("#/settings", SETTINGS)], "#/import", IMPORT, false, "forward");
    const [leaving, entering] = forward.layers;
    // 前进：旧页向左滑出 28px，新页从右侧 28px 处滑入
    expect(leaving?.to).toEqual({ x: -SHIFT, y: 0, opacity: 0 });
    expect(entering?.from).toEqual({ x: SHIFT, y: 0, opacity: 0 });
    const mid = layerFrame(leaving!, 250).visual;
    expect(mid.x).toBeLessThan(0);
    expect(mid.y).toBe(0);
    // 时间过半时进度已是 0.8679：旧页只剩 13% 不透明度
    expect(mid.opacity).toBeCloseTo(1 - 0.8679, 4);

    const back = plan([resting("#/import", IMPORT)], "#/settings", SETTINGS, false, "back");
    // 后退：旧页向右滑出，新页从左侧滑入
    expect(back.layers[0]?.to).toEqual({ x: SHIFT, y: 0, opacity: 0 });
    expect(back.layers[1]?.from).toEqual({ x: -SHIFT, y: 0, opacity: 0 });
  });

  it("位移与透明度单向变化，不回弹；结束后两页各归其位", () => {
    const { layers } = plan([resting("#/", START)], "#/works", WORKS);
    const [leaving, entering] = layers;
    let leaveShift = 0;
    let enterShift = SHIFT;
    let leaveOpacity = 1;
    let enterOpacity = 0;
    for (let elapsed = 0; elapsed <= MS; elapsed += 5) {
      const old = layerFrame(leaving!, elapsed).visual;
      const next = layerFrame(entering!, elapsed).visual;
      expect(shift(old)).toBeGreaterThanOrEqual(leaveShift - 1e-9);
      expect(shift(next)).toBeLessThanOrEqual(enterShift + 1e-9);
      expect(old.opacity).toBeLessThanOrEqual(leaveOpacity + 1e-9);
      expect(next.opacity).toBeGreaterThanOrEqual(enterOpacity - 1e-9);
      // 始终朝同一个方向走
      expect(old.x * leaving!.to.x + old.y * leaving!.to.y).toBeGreaterThanOrEqual(-1e-9);
      expect(next.x * entering!.from.x + next.y * entering!.from.y).toBeGreaterThanOrEqual(-1e-9);
      leaveShift = shift(old);
      enterShift = shift(next);
      leaveOpacity = old.opacity;
      enterOpacity = next.opacity;
    }
    expect(layerFrame(entering!, MS).visual).toEqual(REST);
    expect(layerFrame(leaving!, MS).visual).toEqual(leaving!.to);
    expect(isLayerDone(entering!, MS)).toBe(true);
    expect(isLayerDone(leaving!, MS)).toBe(true);
    expect(isLayerDone(leaving!, MS - 1)).toBe(false);
    // 结束后再过多久都不变
    expect(layerFrame(entering!, MS * 3).visual).toEqual(REST);
  });

  it("速度是位移对时间的解析导数：两端为 0，峰值约 0.229px/ms，方向沿位移", () => {
    const { layers } = plan([resting("#/", START)], "#/works", WORKS);
    const leaving = layers[0]!;
    expect(layerFrame(leaving, 0).velocity).toEqual({ x: 0, y: 0 });
    expect(layerFrame(leaving, MS).velocity).toEqual({ x: 0, y: 0 });
    // 28px × 峰值速度 4.091 ÷ 500ms
    const peak = layerFrame(leaving, 0.194 * MS).velocity;
    expect(Math.hypot(peak.x, peak.y)).toBeCloseTo((SHIFT * 4.091) / MS, 4);
    expect(peak.x * leaving.to.x + peak.y * leaving.to.y).toBeGreaterThan(0);
    // 解析导数与差分商一致：速度是位移对时间的导数，不是帧间差
    const h = 0.01;
    const earlier = layerFrame(leaving, 97 - h).visual;
    const later = layerFrame(leaving, 97 + h).visual;
    expect((later.x - earlier.x) / (2 * h)).toBeCloseTo(peak.x, 2);
    expect((later.y - earlier.y) / (2 * h)).toBeCloseTo(peak.y, 2);
  });
});

describe("层状态机：打断", () => {
  it("过渡中途再切页：从当前状态接着走，不从零重播", () => {
    const first = plan([resting("#/", START)], "#/works", WORKS);
    const interrupted = freeze(first.layers, 200);
    const second = plan(interrupted, "#/due", DUE);
    expect(second.animated).toBe(true);
    expect(second.layers.map((layer) => layer.role)).toEqual(["fading", "leaving", "entering"]);

    const [fading, leaving, entering] = second.layers;
    // 刚离开的页：起点就是它此刻在画面上的样子
    expect(leaving?.key).toBe("#/works");
    expect(leaving?.from).toEqual(interrupted[1]?.visual);
    expect(layerFrame(leaving!, 0).visual).toEqual(interrupted[1]?.visual);
    // 此刻的透明度不是 1：确实是从半途接着走
    expect(leaving!.from.opacity).toBeGreaterThan(0);
    expect(leaving!.from.opacity).toBeLessThan(1);
    // 更早的退场页也停在它此刻的样子
    expect(fading?.from).toEqual(interrupted[0]?.visual);
    // 新页照常从反方向 28px 处滑入
    expect(shift(entering!.from)).toBeCloseTo(SHIFT, 10);
    expect(entering?.from.opacity).toBe(0);
    expect(entering?.to).toEqual(REST);
  });

  it("更早的退场页快速淡出：位置不动、透明度归零，比整段过渡快得多", () => {
    const first = plan([resting("#/", START)], "#/works", WORKS);
    const interrupted = freeze(first.layers, 200);
    const second = plan(interrupted, "#/due", DUE);
    const fading = second.layers[0]!;
    expect(fading.role).toBe("fading");
    expect(fading.durationMs).toBeLessThan(MS / 2);
    expect(fading.to).toEqual({ x: fading.from.x, y: fading.from.y, opacity: 0 });
    expect(isLayerDone(fading, fading.durationMs)).toBe(true);
    expect(layerFrame(fading, fading.durationMs).visual.opacity).toBe(0);
    // 整段过渡还没走完，它已经淡完
    expect(isLayerDone(fading, MS)).toBe(true);
  });

  it("最多三页同时在场：连续快速切页时更早的退场页让位，图层 id 不重复", () => {
    const first = plan([resting("#/", START)], "#/works", WORKS);
    expect(first.layers.map((layer) => layer.id)).toEqual([1, 2]);

    const second = plan(freeze(first.layers, 150), "#/due", DUE);
    expect(second.layers.map((layer) => layer.id)).toEqual([1, 2, 3]);
    expect(second.layers.map((layer) => layer.role)).toEqual(["fading", "leaving", "entering"]);

    const third = plan(freeze(second.layers, 150), "#/typos", TYPOS);
    expect(third.layers.map((layer) => layer.id)).toEqual([2, 3, 4]);
    expect(third.layers.map((layer) => layer.role)).toEqual(["fading", "leaving", "entering"]);

    const fourth = plan(freeze(third.layers, 150), "#/search", SEARCH);
    expect(fourth.layers.map((layer) => layer.id)).toEqual([3, 4, 5]);
    expect(fourth.layers).toHaveLength(3);
    for (const result of [first, second, third, fourth]) {
      expect(new Set(result.layers.map((layer) => layer.id)).size).toBe(result.layers.length);
    }
  });

  it("回到刚离开的页面也是新的一层：同一路由的两个图层各有各的 id", () => {
    const first = plan([resting("#/", START)], "#/works", WORKS);
    const second = plan(freeze(first.layers, 200), "#/", START);
    expect(second.layers.map((layer) => layer.key)).toEqual(["#/", "#/works", "#/"]);
    expect(new Set(second.layers.map((layer) => layer.id)).size).toBe(3);
  });
});

describe("层状态机：后退 / 前进", () => {
  it("后退沿原路返回：位移与去程正好相反，大小不变", () => {
    const there = plan([resting("#/", START)], "#/works", WORKS);
    const back = plan([resting("#/works", WORKS)], "#/", START);
    const [leavingThere, enteringThere] = there.layers;
    const [leavingBack, enteringBack] = back.layers;
    expect(back.animated).toBe(true);
    expect(leavingBack?.to.x).toBeCloseTo(-leavingThere!.to.x, 10);
    expect(leavingBack?.to.y).toBeCloseTo(-leavingThere!.to.y, 10);
    expect(enteringBack?.from.x).toBeCloseTo(-enteringThere!.from.x, 10);
    expect(enteringBack?.from.y).toBeCloseTo(-enteringThere!.from.y, 10);
    expect(shift(leavingBack!.to)).toBeCloseTo(SHIFT, 10);
    expect(shift(enteringBack!.from)).toBeCloseTo(SHIFT, 10);
  });

  it("镜头移动的路由对不因历史方向翻转：前进与后退算出的位移相同", () => {
    for (const navDirection of ["forward", "back"] as const) {
      const result = plan([resting("#/works", WORKS)], "#/", START, false, navDirection);
      expect(result.layers[0]?.to).toEqual(
        plan([resting("#/works", WORKS)], "#/", START).layers[0]?.to,
      );
    }
  });

  it("后退与前进走同一套过渡：层数、角色、时长与去程一致", () => {
    const there = plan([resting("#/", START)], "#/works", WORKS);
    const back = plan([resting("#/works", WORKS)], "#/", START, false, "back");
    expect(back.layers.map((layer) => layer.role)).toEqual(["leaving", "entering"]);
    expect(back.layers.map((layer) => layer.durationMs)).toEqual(
      there.layers.map((layer) => layer.durationMs),
    );
    expect(back.layers.map((layer) => layer.key)).toEqual(["#/works", "#/"]);
    // 速度沿位移方向：后退的退场页朝「回来的方向」滑出
    const leaving = back.layers[0]!;
    const mid = layerFrame(leaving, 0.194 * MS).velocity;
    expect(mid.x * leaving.to.x + mid.y * leaving.to.y).toBeGreaterThan(0);
  });
});

describe("层状态机：每页一个滚动盒子", () => {
  it("切页：旧页停在自己原来的滚动位置退场，新页从顶部开始", () => {
    for (const oldTop of [0, 640, 1200]) {
      const { layers } = plan([resting("#/due", DUE, 1, oldTop)], "#/works", WORKS);
      expect(layers.map((layer) => layer.scrollTop)).toEqual([oldTop, 0]);
    }
  });

  it("各页滚动位置互不影响：打断时每层各自保持自己的位置，只有新页从顶部开始", () => {
    const first = plan([resting("#/", START, 1, 320)], "#/works", WORKS);
    // 过渡期间学习者把新页滚到了 900：旧页不受影响
    const interrupted = freeze(first.layers, 200).map((snapshot) =>
      snapshot.id === 2 ? { ...snapshot, scrollTop: 900 } : snapshot,
    );
    const second = plan(interrupted, "#/due", DUE);
    expect(second.layers.map((layer) => [layer.role, layer.scrollTop])).toEqual([
      ["fading", 320],
      ["leaving", 900],
      ["entering", 0],
    ]);
  });

  it("回到刚离开的页面：新的一层从顶部开始，不继承同名旧层的滚动位置", () => {
    const first = plan([resting("#/", START, 1, 500)], "#/works", WORKS);
    const second = plan(freeze(first.layers, 200), "#/", START);
    expect(second.layers.map((layer) => [layer.key, layer.scrollTop])).toEqual([
      ["#/", 500],
      ["#/works", 0],
      ["#/", 0],
    ]);
  });

  it("同一路由不换页（减少动态效果开关）：停在原来的滚动位置", () => {
    for (const reducedMotion of [false, true]) {
      const result = plan([resting("#/due", DUE, 1, 480)], "#/due", DUE, reducedMotion);
      expect(result.animated).toBe(false);
      expect(result.layers[0]?.scrollTop).toBe(480);
    }
  });

  it("减少动态效果下换页与首屏：新页都从顶部开始", () => {
    for (const result of [
      plan([resting("#/due", DUE, 1, 480)], "#/works", WORKS, true),
      plan([], "#/", START),
    ]) {
      expect(result.animated).toBe(false);
      expect(result.layers[0]?.scrollTop).toBe(0);
    }
  });
});
