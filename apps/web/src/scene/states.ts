/**
 * 场景状态机：每个页面对应一组场景参数，切页时对全部参数缓动补间。
 * 这里只有纯数据与纯函数，不依赖 DOM / WebGL，便于单测。
 */

export type SceneStateName =
  | "start"
  | "works"
  | "search"
  | "review"
  | "revealed"
  | "walk"
  | "typos"
  | "settings";

export interface SceneState {
  /** 极光强度 0..1 */
  readonly aurora: number;
  /** 0 = 铺满画面，1 = 收敛到一侧（给内容让位） */
  readonly side: number;
  /** 星轨 0..1 */
  readonly trails: number;
  /** 星光 0..1 */
  readonly stars: number;
  /** 0 = 冷（青 / 紫），1 = 暖（朱砂 / 赭） */
  readonly warm: number;
  /** 整体压暗 0..1 */
  readonly dim: number;
  /** 镜头推近倍数，≥ 1 */
  readonly zoom: number;
  /** 镜头位置（世界坐标） */
  readonly cam: readonly [number, number];
  /** 内容层遮罩不透明度 0..1，由 DOM 遮罩层承担 */
  readonly scrim: number;
}

/**
 * 页面 → 场景参数。分档原则：
 * 起始页极光最盛、遮罩最轻；作品列表与搜索收敛、遮罩中等；
 * 复习未揭示最暗、遮罩最重；揭示时亮一下；错字偏暖；设置最静。
 */
export const SCENE_STATES: Readonly<Record<SceneStateName, SceneState>> = {
  start: { aurora: 1.0, side: 0.0, trails: 1.0, stars: 1.0, warm: 0.0, dim: 0.0, zoom: 1.0, cam: [0.0, 0.0], scrim: 0.06 },
  works: { aurora: 0.62, side: 1.0, trails: 0.7, stars: 0.8, warm: 0.0, dim: 0.12, zoom: 1.1, cam: [0.42, -0.1], scrim: 0.3 },
  search: { aurora: 0.55, side: 1.0, trails: 0.6, stars: 0.8, warm: 0.0, dim: 0.2, zoom: 1.14, cam: [0.52, -0.14], scrim: 0.32 },
  review: { aurora: 0.22, side: 0.6, trails: 0.1, stars: 0.45, warm: 0.0, dim: 0.78, zoom: 1.28, cam: [0.95, -0.32], scrim: 0.62 },
  revealed: { aurora: 0.3, side: 0.6, trails: 0.14, stars: 0.5, warm: 0.0, dim: 0.6, zoom: 1.28, cam: [0.95, -0.32], scrim: 0.46 },
  walk: { aurora: 0.28, side: 0.6, trails: 0.14, stars: 0.5, warm: 0.0, dim: 0.7, zoom: 1.24, cam: [0.88, -0.28], scrim: 0.58 },
  typos: { aurora: 0.55, side: 0.4, trails: 0.75, stars: 0.7, warm: 1.0, dim: 0.22, zoom: 1.12, cam: [1.35, 0.12], scrim: 0.38 },
  settings: { aurora: 0.1, side: 0.2, trails: 0.0, stars: 0.6, warm: 0.0, dim: 0.55, zoom: 1.0, cam: [1.8, -0.5], scrim: 0.44 },
};

export const SCENE_STATE_NAMES: readonly SceneStateName[] = Object.keys(
  SCENE_STATES,
) as SceneStateName[];

/** 切页补间时长（毫秒）。约一秒，够看出推移又不拖沓。 */
export const SCENE_TWEEN_MS = 1100;

export type ScrimTier = "light" | "medium" | "heavy";

const SCRIM_MEDIUM_FROM = 0.2;
const SCRIM_HEAVY_FROM = 0.5;

/** 遮罩三档：按状态自己的遮罩值归档，数值仍逐状态微调，切换时不跳档。 */
export function scrimTier(name: SceneStateName): ScrimTier {
  const scrim = SCENE_STATES[name].scrim;
  if (scrim < SCRIM_MEDIUM_FROM) return "light";
  if (scrim < SCRIM_HEAVY_FROM) return "medium";
  return "heavy";
}

export function isSceneStateName(value: unknown): value is SceneStateName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SCENE_STATES, value);
}

export function easeInOutCubic(k: number): number {
  if (k < 0.5) return 4 * k * k * k;
  return 1 - Math.pow(-2 * k + 2, 3) / 2;
}

function clamp01(k: number): number {
  if (!Number.isFinite(k)) return 0;
  return k < 0 ? 0 : k > 1 ? 1 : k;
}

/** 两个状态之间按进度 k（0..1，已夹紧）取补间值；不改动传入的状态。 */
export function blendSceneStates(from: SceneState, to: SceneState, k: number): SceneState {
  const e = easeInOutCubic(clamp01(k));
  const mix = (a: number, b: number) => a + (b - a) * e;
  return {
    aurora: mix(from.aurora, to.aurora),
    side: mix(from.side, to.side),
    trails: mix(from.trails, to.trails),
    stars: mix(from.stars, to.stars),
    warm: mix(from.warm, to.warm),
    dim: mix(from.dim, to.dim),
    zoom: mix(from.zoom, to.zoom),
    cam: [mix(from.cam[0], to.cam[0]), mix(from.cam[1], to.cam[1])],
    scrim: mix(from.scrim, to.scrim),
  };
}

export interface ContentShift {
  /** 内容层位移（像素），与镜头移动方向相反 */
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** 模糊半径（像素） */
  readonly blur: number;
}

const SHIFT_PEAK_PX = 44;
const SHIFT_GAIN = 100;
const SCALE_PEAK = 0.02;
const BLUR_PEAK_PX = 8;

const NO_SHIFT: ContentShift = { x: 0, y: 0, scale: 1, blur: 0 };

/**
 * 内容层（DOM）随镜头位移与缩放：起止归零，中段最明显。
 * 镜头不动时（例如揭示答案）内容层不动，只让场景亮一下。
 */
export function contentShift(from: SceneState, to: SceneState, k: number): ContentShift {
  const p = clamp01(k);
  if (p <= 0 || p >= 1) return NO_SHIFT;
  const bump = Math.sin(Math.PI * easeInOutCubic(p));
  const dx = to.cam[0] - from.cam[0];
  const dy = to.cam[1] - from.cam[1];
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return NO_SHIFT;
  const peak = Math.min(SHIFT_PEAK_PX, length * SHIFT_GAIN) * bump;
  return {
    x: (-dx / length) * peak,
    y: (-dy / length) * peak,
    scale: 1 + SCALE_PEAK * bump,
    blur: BLUR_PEAK_PX * bump,
  };
}
