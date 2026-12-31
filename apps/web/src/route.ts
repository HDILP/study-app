import type { SceneStateName } from "./scene/states";

/** 页面路由：全部走 hash，刷新、直达与打包壳（file://）下都能打开。 */
export type Route =
  | { readonly kind: "start" }
  | { readonly kind: "due" }
  | { readonly kind: "works" }
  | { readonly kind: "walk"; readonly workId: string }
  | { readonly kind: "typos" }
  | { readonly kind: "settings" }
  | { readonly kind: "import" };

export const START_ROUTE: Route = { kind: "start" };

const SIMPLE_ROUTES: ReadonlySet<string> = new Set(["due", "works", "typos", "settings", "import"]);

/**
 * 把 location.hash 解析成路由。空 hash 与无法识别的 hash 都回落到起始页。
 * 逐篇推进带作品 id：`#/walk/<编码后的 workId>`；未编码的多段路径也按 id 接受。
 */
export function parseRoute(hash: string): Route {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const path = raw.split("?")[0] ?? "";
  const segments = path.split("/").filter((segment) => segment.length > 0);
  if (segments.length === 0) return START_ROUTE;
  const [head, ...rest] = segments;
  if (head !== undefined && SIMPLE_ROUTES.has(head)) {
    return rest.length === 0 ? ({ kind: head } as Route) : START_ROUTE;
  }
  if (head !== "walk" || rest.length === 0) return START_ROUTE;
  let workId: string;
  try {
    workId = decodeURIComponent(rest.join("/"));
  } catch {
    return START_ROUTE;
  }
  return workId.length === 0 ? START_ROUTE : { kind: "walk", workId };
}

export function routeHref(route: Route): string {
  switch (route.kind) {
    case "start":
      return "#/";
    case "walk":
      return `#/walk/${encodeURIComponent(route.workId)}`;
    default:
      return `#/${route.kind}`;
  }
}

/** 页面 → 场景状态。导入导出归到最静的设置态。 */
export function routeScene(route: Route): SceneStateName {
  switch (route.kind) {
    case "start":
      return "start";
    case "due":
      return "review";
    case "works":
      return "works";
    case "walk":
      return "walk";
    case "typos":
      return "typos";
    case "settings":
    case "import":
      return "settings";
  }
}
