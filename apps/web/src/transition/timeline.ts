import { TRANSITION_MS, curveProgress } from "./curve";

/**
 * 一次页面过渡的时间线：页面图层、动态模糊与场景镜头共用。
 * 同一个起点、同一个时长、同一个进度函数，三者才是同一个动作。
 */
export interface TransitionTimeline {
  /** 第几次过渡，从 1 递增。场景据此判断这次状态切换是不是页面过渡。 */
  readonly id: number;
  /** 起点（毫秒，与 requestAnimationFrame 时间戳同一基准）；提交时盖章，盖章前为 null。 */
  startedAt: number | null;
  readonly durationMs: number;
  readonly progress: (k: number) => number;
}

export function createTimeline(id: number): TransitionTimeline {
  return { id, startedAt: null, durationMs: TRANSITION_MS, progress: curveProgress };
}

/** 时间分数 0..1：只看时间戳，与帧率无关。起点还没盖章时按 0 算。 */
export function timeFraction(timeline: TransitionTimeline, now: number): number {
  const startedAt = timeline.startedAt;
  if (startedAt === null) return 0;
  const k = (now - startedAt) / timeline.durationMs;
  if (!(k > 0)) return 0;
  return k > 1 ? 1 : k;
}
