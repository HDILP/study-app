import { describe, expect, it } from "vitest";
import { SCENE_STATES } from "../src/scene/states";
import { routeScene, type Route } from "../src/route";
import { contentDirection } from "../src/transition/direction";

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

  it("镜头不动时为 0：设置 ↔ 导入导出同属一个场景状态", () => {
    expect(contentDirection(cam({ kind: "settings" }), cam({ kind: "import" }))).toEqual({ x: 0, y: 0 });
    expect(contentDirection(cam({ kind: "import" }), cam({ kind: "settings" }))).toEqual({ x: 0, y: 0 });
  });
});
