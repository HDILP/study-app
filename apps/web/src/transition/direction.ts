/** 平面上的单位方向；镜头不动时两个分量都是 0。 */
export interface Direction {
  readonly x: number;
  readonly y: number;
}

const STILL: Direction = { x: 0, y: 0 };

/**
 * 内容位移方向：镜头行进方向的单位反向量。
 * 后退 / 前进沿原路返回时镜头位移本身就是反的，方向自然反过来。
 */
export function contentDirection(
  fromCam: readonly [number, number],
  toCam: readonly [number, number],
): Direction {
  const dx = toCam[0] - fromCam[0];
  const dy = toCam[1] - fromCam[1];
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return STILL;
  return { x: -dx / length, y: -dy / length };
}
