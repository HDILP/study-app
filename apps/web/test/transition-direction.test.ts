import { describe, expect, it } from "vitest";
import { SCENE_STATES } from "../src/scene/states";
import { routeScene, type Route } from "../src/route";
import { contentDirection, historyDirection } from "../src/transition/direction";
import type { NavDirection } from "../src/transition/navDirection";

const ROUTES: readonly Route[] = [
  { kind: "start" },
  { kind: "due" },
  { kind: "works" },
  { kind: "search" },
  { kind: "walk", workId: "chinese/bx1/u1/jing-ye-si" },
  { kind: "typos" },
  { kind: "settings" },
  { kind: "import" },
];

const NAV_DIRECTIONS: readonly NavDirection[] = ["forward", "back"];

function cam(route: Route): readonly [number, number] {
  return SCENE_STATES[routeScene(route)].cam;
}

describe("位移方向", () => {
  it("镜头移动时：单位向量，与镜头行进方向相反", () => {
    let moved = 0;
    for (const from of ROUTES) {
      for (const to of ROUTES) {
        const a = cam(from);
        const b = cam(to);
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        if (Math.hypot(dx, dy) < 1e-6) continue;
        moved += 1;
        const direction = contentDirection(a, b);
        expect(Math.hypot(direction.x, direction.y), `${from.kind}→${to.kind}`).toBeCloseTo(1, 10);
        expect(direction.x * dx + direction.y * dy, `${from.kind}→${to.kind}`).toBeLessThan(0);
      }
    }
    expect(moved).toBeGreaterThan(40);
  });

  it("镜头移动的路由对不因历史方向翻转：前进与后退算出的方向相同", () => {
    for (const from of ROUTES) {
      for (const to of ROUTES) {
        const a = cam(from);
        const b = cam(to);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue;
        const forward = contentDirection(a, b, "forward");
        const back = contentDirection(a, b, "back");
        expect(back, `${from.kind}→${to.kind}`).toEqual(forward);
      }
    }
  });

  it("镜头不动时取历史方向：前进向左、后退向右", () => {
    expect(historyDirection("forward")).toEqual({ x: -1, y: 0 });
    expect(historyDirection("back")).toEqual({ x: 1, y: 0 });
    for (const [from, to] of [
      [{ kind: "settings" } as Route, { kind: "import" } as Route],
      [{ kind: "import" } as Route, { kind: "settings" } as Route],
    ]) {
      // 设置 ↔ 导入导出同属一个场景状态：没有镜头方向可用
      expect(cam(from)).toEqual(cam(to));
      expect(contentDirection(cam(from), cam(to), "forward")).toEqual({ x: -1, y: 0 });
      expect(contentDirection(cam(from), cam(to), "back")).toEqual({ x: 1, y: 0 });
    }
  });

  it("不传历史方向时按前进算（镜头不动的路由对向左）", () => {
    for (const navDirection of [undefined, ...NAV_DIRECTIONS]) {
      const direction = contentDirection(
        cam({ kind: "settings" }),
        cam({ kind: "import" }),
        navDirection,
      );
      expect(direction).toEqual(navDirection === "back" ? { x: 1, y: 0 } : { x: -1, y: 0 });
    }
  });
});
