import type { SceneStateName } from "./scene/states";

/** 页面路由：全部走 hash，刷新、直达与打包壳（file://）下都能打开。 */
export type Route =
  | { readonly kind: "start" }
  | { readonly kind: "due" }
  | { readonly kind: "works" }
  | { readonly kind: "search" }
  | { readonly kind: "walk"; readonly workId: string; readonly locateUnitId?: string }
  | { readonly kind: "typos" }
  | { readonly kind: "settings" }
  | { readonly kind: "plan" }
  | { readonly kind: "import" };

export const START_ROUTE: Route = { kind: "start" };

const SIMPLE_ROUTES: ReadonlySet<string> = new Set([
  "due",
  "works",
  "search",
  "typos",
  "settings",
  "plan",
  "import",
]);

function queryValue(query: string, name: string): string | null {
  for (const part of query.split("&")) {
    if (part.length === 0) continue;
    const eq = part.indexOf("=");
    const key = eq === -1 ? part : part.slice(0, eq);
    if (key !== name) continue;
    const value = eq === -1 ? "" : part.slice(eq + 1);
    try {
      const decoded = decodeURIComponent(value);
      return decoded.length > 0 ? decoded : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * 把 location.hash 解析成路由。空 hash 与无法识别的 hash 都回落到起始页。
 * 逐篇推进带作品 id：`#/walk/<编码后的 workId>`；未编码的多段路径也按 id 接受。
 */
export function parseRoute(hash: string): Route {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const [pathPart, ...queryParts] = raw.split("?");
  const path = pathPart ?? "";
  const query = queryParts.join("?");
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
  if (workId.length === 0) return START_ROUTE;
  const locateUnitId = queryValue(query, "unit");
  return locateUnitId === null
    ? { kind: "walk", workId }
    : { kind: "walk", workId, locateUnitId };
}

export function routeHref(route: Route): string {
  switch (route.kind) {
    case "start":
      return "#/";
    case "walk":
      return route.locateUnitId === undefined
        ? `#/walk/${encodeURIComponent(route.workId)}`
        : `#/walk/${encodeURIComponent(route.workId)}?unit=${encodeURIComponent(route.locateUnitId)}`;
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
    case "search":
      return "search";
    case "walk":
      return "walk";
    case "typos":
      return "typos";
    case "settings":
    case "plan":
    case "import":
      return "settings";
  }
}
