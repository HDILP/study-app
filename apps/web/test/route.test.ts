import { describe, expect, it } from "vitest";
import { parseRoute, routeHref, routeScene, type Route } from "../src/route";

describe("hash 路由解析", () => {
  it("空 hash 与 #/ 都是起始页", () => {
    expect(parseRoute("")).toEqual({ kind: "start" });
    expect(parseRoute("#")).toEqual({ kind: "start" });
    expect(parseRoute("#/")).toEqual({ kind: "start" });
  });

  it("直达各页面", () => {
    expect(parseRoute("#/due")).toEqual({ kind: "due" });
    expect(parseRoute("#/works")).toEqual({ kind: "works" });
    expect(parseRoute("#/typos")).toEqual({ kind: "typos" });
    expect(parseRoute("#/settings")).toEqual({ kind: "settings" });
    expect(parseRoute("#/plan")).toEqual({ kind: "plan" });
    expect(parseRoute("#/import")).toEqual({ kind: "import" });
  });

  it("计划页落在安静的设置场景态", () => {
    expect(routeScene({ kind: "plan" })).toBe("settings");
    expect(routeHref({ kind: "plan" })).toBe("#/plan");
  });

  it("逐篇推进带作品 id，编码与未编码路径都认", () => {
    expect(parseRoute("#/walk/chinese%2Fbx1%2Fu1%2Fjing-ye-si")).toEqual({
      kind: "walk",
      workId: "chinese/bx1/u1/jing-ye-si",
    });
    expect(parseRoute("#/walk/chinese/bx1/u1/jing-ye-si")).toEqual({
      kind: "walk",
      workId: "chinese/bx1/u1/jing-ye-si",
    });
  });

  it("认不出的路径、缺 id 的逐篇推进、损坏的转义都回落到起始页", () => {
    expect(parseRoute("#/nope")).toEqual({ kind: "start" });
    expect(parseRoute("#/due/extra")).toEqual({ kind: "start" });
    expect(parseRoute("#/walk")).toEqual({ kind: "start" });
    expect(parseRoute("#/walk/")).toEqual({ kind: "start" });
    expect(parseRoute("#/walk/%E0%A4%A")).toEqual({ kind: "start" });
  });

  it("hash 里的查询串不影响解析", () => {
    expect(parseRoute("#/works?focus=1")).toEqual({ kind: "works" });
  });

  it("href 与解析往返一致", () => {
    const routes: Route[] = [
      { kind: "start" },
      { kind: "due" },
      { kind: "works" },
      { kind: "typos" },
      { kind: "settings" },
      { kind: "import" },
      { kind: "walk", workId: "chinese/bx1/u1/jing-ye-si" },
      { kind: "walk", workId: "english/yybx1/u1/Unit 1" },
    ];
    for (const route of routes) {
      expect(parseRoute(routeHref(route))).toEqual(route);
    }
  });

  it("每个页面映射到场景状态", () => {
    expect(routeScene({ kind: "start" })).toBe("start");
    expect(routeScene({ kind: "due" })).toBe("review");
    expect(routeScene({ kind: "works" })).toBe("works");
    expect(routeScene({ kind: "walk", workId: "x" })).toBe("walk");
    expect(routeScene({ kind: "typos" })).toBe("typos");
    expect(routeScene({ kind: "settings" })).toBe("settings");
    expect(routeScene({ kind: "import" })).toBe("settings");
  });
});
