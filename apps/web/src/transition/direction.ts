import type { NavDirection } from "./navDirection";

/** 平面上的单位方向。 */
export interface Direction {
  readonly x: number;
  readonly y: number;
}

/** 镜头不动时的位移方向：前进向左、后退向右。 */
export function historyDirection(direction: NavDirection): Direction {
  return direction === "back" ? { x: 1, y: 0 } : { x: -1, y: 0 };
}

/**
 * 内容位移方向：镜头行进方向的单位反向量。
 * 后退 / 前进沿原路返回时镜头位移本身就是反的，方向自然反过来，不需要为历史方向翻转。
 * 镜头不动的路由对（设置 ↔ 导入导出，同属一个场景状态）没有镜头方向可用，改用历史方向。
 */
export function contentDirection(
  fromCam: readonly [number, number],
  toCam: readonly [number, number],
  navDirection: NavDirection = "forward",
): Direction {
  const dx = toCam[0] - fromCam[0];
  const dy = toCam[1] - fromCam[1];
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return historyDirection(navDirection);
  return { x: -dx / length, y: -dy / length };
}
