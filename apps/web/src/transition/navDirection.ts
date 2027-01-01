/**
 * 历史方向：这次导航是「前进」还是「后退」。
 *
 * 给每个历史条目打一个递增序号（history.state），popstate 里比大小就知道方向；
 * 新推入的条目没有序号，按前进处理并补上序号。
 * 镜头不动的路由对（设置 ↔ 导入导出）没有镜头方向可用，位移方向取自这里。
 */

/** 这次导航是前进（新推入，或序号变大）还是后退（序号变小）。 */
export type NavDirection = "forward" | "back";

/** history.state 里存序号用的键。 */
export const NAV_IDX_KEY = "navIdx";

/** 读 history.state 里的序号：不是对象、缺字段或不是有限数字都认不出（null）。 */
export function readNavIdx(state: unknown): number | null {
  if (typeof state !== "object" || state === null) return null;
  const value = (state as Record<string, unknown>)[NAV_IDX_KEY];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** popstate 里比大小：序号变小是后退，其余算前进。 */
export function directionBetween(currentIdx: number, targetIdx: number): NavDirection {
  return targetIdx < currentIdx ? "back" : "forward";
}

/** 追踪器的状态：当前条目的序号与最近一次导航的方向。 */
export interface NavTracker {
  readonly idx: number;
  readonly direction: NavDirection;
}

/** 从当前条目的序号起步；刚装上时没有「上一次」可谈，方向记成前进。 */
export function createNavTracker(idx: number): NavTracker {
  return { idx, direction: "forward" };
}

/**
 * popstate：浏览器遍历历史条目。
 *
 * 推入新条目时浏览器也会先发一次 popstate（Chromium），所以没有序号并不说明这是遍历：
 * 这种情况不改方向，留给随后的 hashchange 按新推入的条目处理。
 */
export function trackPopState(tracker: NavTracker, state: unknown): NavTracker {
  const idx = readNavIdx(state);
  if (idx === null) return tracker;
  return { idx, direction: directionBetween(tracker.idx, idx) };
}

export interface HashChangeOutcome {
  readonly tracker: NavTracker;
  /** 需要补进 history.state 的序号；条目已有序号（后退 / 前进）时为 null。 */
  readonly stampIdx: number | null;
}

/**
 * hashchange：每次条目变化后浏览器都会补发。
 *
 * 条目已有序号说明是后退 / 前进，方向已经在 popstate 里算过；
 * 没有序号就按新推入的条目处理：前进，并补上递增的序号。
 *
 * 已知局限：遍历到认不出序号的历史条目（序号是这一版才开始打的，老版本留下的条目上没有）
 * 与新推入的条目在事件上完全一样——都是先 popstate 再 hashchange，state 都是 null——
 * 所以也会被当成新推入的条目：方向按前进算，序号补成当前 +1。
 * 之后回到有序号的条目时，这个猜出来的序号可能让方向判断失真一次。
 * 只影响设置 ↔ 导入导出这一对页面的位移方向。
 */
export function trackHashChange(tracker: NavTracker, state: unknown): HashChangeOutcome {
  const idx = readNavIdx(state);
  if (idx !== null) return { tracker: { idx, direction: tracker.direction }, stampIdx: null };
  const next = tracker.idx + 1;
  return { tracker: { idx: next, direction: "forward" }, stampIdx: next };
}

/** 装在页面上的追踪器：渲染期读方向，卸载时摘掉监听。 */
export interface NavDirectionTracker {
  /** 最近一次导航的方向。 */
  readonly direction: () => NavDirection;
  readonly dispose: () => void;
}

/** 把序号写回当前历史条目，条目上别的状态字段原样保留。 */
function stamp(idx: number): void {
  const state =
    typeof window.history.state === "object" && window.history.state !== null
      ? (window.history.state as Record<string, unknown>)
      : {};
  window.history.replaceState({ ...state, [NAV_IDX_KEY]: idx }, "");
}

/**
 * 监听 popstate / hashchange 追踪历史方向，并给每个历史条目补上序号。
 *
 * 浏览器遍历历史时先发 popstate 再发 hashchange：方向在 popstate 里算好，
 * hashchange 只负责给新推入的条目补序号。直接打开页面时当前条目没有序号，补 0。
 */
export function installNavDirection(): NavDirectionTracker {
  const existing = readNavIdx(window.history.state);
  let tracker = createNavTracker(existing ?? 0);
  if (existing === null) stamp(tracker.idx);

  const onPopState = (event: PopStateEvent) => {
    tracker = trackPopState(tracker, event.state);
  };
  const onHashChange = () => {
    const outcome = trackHashChange(tracker, window.history.state);
    tracker = outcome.tracker;
    if (outcome.stampIdx !== null) stamp(outcome.stampIdx);
  };
  window.addEventListener("popstate", onPopState);
  window.addEventListener("hashchange", onHashChange);
  return {
    direction: () => tracker.direction,
    dispose: () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onHashChange);
    },
  };
}
