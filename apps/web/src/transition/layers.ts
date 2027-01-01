import { routeScene, type Route } from "../route";
import { SCENE_STATES } from "../scene/states";
import { TRANSITION_MS, curveProgress, curveSpeed } from "./curve";
import { contentDirection } from "./direction";
import type { NavDirection } from "./navDirection";

/** 一层在画面上的样子：位移（像素）与不透明度。 */
export interface LayerVisual {
  readonly x: number;
  readonly y: number;
  readonly opacity: number;
}

/** 归位：没有位移、完全不透明。 */
export const REST: LayerVisual = { x: 0, y: 0, opacity: 1 };

/** 单向小位移（像素）：够看出方向，又不至于像整屏推移。 */
const SHIFT_PX = 28;

/** 更早的退场页快速淡出的时长（毫秒）：远短于整段过渡，连续切页时不会有一堆页面叠在屏幕上。 */
const FAST_FADE_MS = 160;

export type LayerRole = "entering" | "leaving" | "fading";

/** 此刻在场的图层及其画面状态：打断时从它接着走。 */
export interface LayerSnapshot {
  readonly id: number;
  readonly key: string;
  readonly route: Route;
  readonly visual: LayerVisual;
  /** 这一层自己的滚动位置（像素）：每页一个滚动盒子，位置只属于这一页。 */
  readonly scrollTop: number;
}

/** 一层在一次过渡里的运动：起点、终点与时长。 */
export interface LayerMotion {
  readonly id: number;
  readonly key: string;
  readonly route: Route;
  readonly role: LayerRole;
  readonly from: LayerVisual;
  readonly to: LayerVisual;
  readonly durationMs: number;
  /** 这次换层后这一层停在的滚动位置：新页从顶部开始，其余各层保持自己的。 */
  readonly scrollTop: number;
}

export interface LayerPlan {
  /** 在场的图层：旧的在前，新的在后；最多三页。 */
  readonly layers: readonly LayerMotion[];
  /** 是否需要跑过渡。 */
  readonly animated: boolean;
}

export interface LayerFrame {
  readonly visual: LayerVisual;
  /** 位移速度（px/ms）：进度对时间的解析导数，与帧率无关。 */
  readonly velocity: { readonly x: number; readonly y: number };
}

const ZERO_VELOCITY = { x: 0, y: 0 } as const;

/** 乘积里的 -0 归一成 0：位移与速度的比较不该被符号零绊住。 */
function times(value: number, factor: number): number {
  const product = value * factor;
  return product === 0 ? 0 : product;
}

function negate(value: number): number {
  return value === 0 ? 0 : -value;
}

function cam(route: Route): readonly [number, number] {
  return SCENE_STATES[routeScene(route)].cam;
}

function resting(id: number, key: string, route: Route, scrollTop: number): LayerMotion {
  return { id, key, route, role: "entering", from: REST, to: REST, durationMs: 0, scrollTop };
}

/**
 * 路由变化时决定在场图层与各自的运动。
 *
 * 刚离开的页退场（沿镜头行进的反方向滑出并淡出），新页从反方向滑入并淡入；
 * 更早的退场页快速淡出，再早的直接让位，所以最多三页同时在场。
 * 起点取各层此刻在画面上的样子：过渡中途再切页时从当前状态接着走，不从零重播。
 * 后退 / 前进走同一套过渡：镜头移动时位移沿原路返回；镜头不动的路由对取历史方向（前进向左、后退向右）。
 * 滚动位置同理：留在场上的各层保持自己此刻的滚动位置，新页从顶部开始。
 * 首屏、同一路由、减少动态效果下不过渡，只留新页在原位；同一路由连滚动位置也不动。
 */
export function planLayers(
  snapshots: readonly LayerSnapshot[],
  next: { readonly key: string; readonly route: Route },
  options: {
    readonly reducedMotion?: boolean;
    /** 这次导航的历史方向：只在镜头不动的路由对上决定位移方向。 */
    readonly navDirection?: NavDirection;
  } = {},
): LayerPlan {
  const id = snapshots.reduce((max, snapshot) => Math.max(max, snapshot.id), 0) + 1;
  const top = snapshots[snapshots.length - 1];
  if (top === undefined) {
    return { layers: [resting(id, next.key, next.route, 0)], animated: false };
  }
  if (top.key === next.key) {
    // 同一路由不换页（减少动态效果开关）：连滚动位置也不动
    return { layers: [resting(id, next.key, next.route, top.scrollTop)], animated: false };
  }
  if (options.reducedMotion === true) {
    return { layers: [resting(id, next.key, next.route, 0)], animated: false };
  }

  const direction = contentDirection(cam(top.route), cam(next.route), options.navDirection);
  const slide = { x: times(direction.x, SHIFT_PX), y: times(direction.y, SHIFT_PX) };
  const layers: LayerMotion[] = [];

  const earlier = snapshots.length >= 2 ? snapshots[snapshots.length - 2] : undefined;
  if (earlier !== undefined) {
    layers.push({
      id: earlier.id,
      key: earlier.key,
      route: earlier.route,
      role: "fading",
      from: earlier.visual,
      to: { x: earlier.visual.x, y: earlier.visual.y, opacity: 0 },
      durationMs: FAST_FADE_MS,
      scrollTop: earlier.scrollTop,
    });
  }
  layers.push({
    id: top.id,
    key: top.key,
    route: top.route,
    role: "leaving",
    from: top.visual,
    to: { x: slide.x, y: slide.y, opacity: 0 },
    durationMs: TRANSITION_MS,
    scrollTop: top.scrollTop,
  });
  layers.push({
    id,
    key: next.key,
    route: next.route,
    role: "entering",
    from: { x: negate(slide.x), y: negate(slide.y), opacity: 0 },
    to: REST,
    durationMs: TRANSITION_MS,
    scrollTop: 0,
  });
  return { layers, animated: true };
}

function timeFraction(layer: LayerMotion, elapsedMs: number): number {
  if (!(layer.durationMs > 0)) return 1;
  const k = elapsedMs / layer.durationMs;
  if (!(k > 0)) return 0;
  return k > 1 ? 1 : k;
}

/**
 * 一层在过渡开始后 elapsedMs 毫秒时的画面状态与位移速度。
 * 只看时间戳，不看帧数：同一时刻无论怎么分帧，取到的状态相同。
 */
export function layerFrame(layer: LayerMotion, elapsedMs: number): LayerFrame {
  if (!(layer.durationMs > 0)) return { visual: layer.to, velocity: ZERO_VELOCITY };
  const k = timeFraction(layer, elapsedMs);
  const progress = curveProgress(k);
  const speed = curveSpeed(k) / layer.durationMs;
  return {
    visual: progress >= 1 ? layer.to : progress <= 0 ? layer.from : {
      x: layer.from.x + (layer.to.x - layer.from.x) * progress,
      y: layer.from.y + (layer.to.y - layer.from.y) * progress,
      opacity: layer.from.opacity + (layer.to.opacity - layer.from.opacity) * progress,
    },
    velocity: {
      x: times(layer.to.x - layer.from.x, speed),
      y: times(layer.to.y - layer.from.y, speed),
    },
  };
}

/** 这一层的运动是否已经走完。 */
export function isLayerDone(layer: LayerMotion, elapsedMs: number): boolean {
  if (!(layer.durationMs > 0)) return true;
  return Number.isFinite(elapsedMs) && elapsedMs >= layer.durationMs;
}
