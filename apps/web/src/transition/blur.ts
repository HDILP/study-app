/** 模糊半径上限（标准差，px）：再大就只剩一片糊，字读不出来。 */
const BLUR_CAP_PX = 6;
/** 速度（px/ms）→ 半径的增益。 */
const BLUR_GAIN = 35;
/** 半径低于这个值就不挂滤镜：两端清晰，也省掉滤镜开销。 */
const MIN_SIGMA_PX = 0.05;

/** 方向性模糊的两个分量：给 feGaussianBlur 的 stdDeviation="sx sy"。 */
export interface BlurComponents {
  readonly sx: number;
  readonly sy: number;
}

/** 速度 → 模糊半径：随速度单调上升，到上限平滑收住（tanh），不是固定值。 */
function blurSigma(speed: number): number {
  if (!(speed > 0)) return 0;
  return BLUR_CAP_PX * Math.tanh((BLUR_GAIN * speed) / BLUR_CAP_PX);
}

/**
 * 速度分量（px/ms）→ 方向性模糊：sx / sy 按速度分量分配，方向与位移方向一致。
 * 速度为 0（过渡两端）或半径太小就不挂滤镜，返回 null。
 */
export function motionBlur(vx: number, vy: number): BlurComponents | null {
  const speed = Math.hypot(vx, vy);
  const sigma = blurSigma(speed);
  if (sigma < MIN_SIGMA_PX) return null;
  return { sx: (sigma * Math.abs(vx)) / speed, sy: (sigma * Math.abs(vy)) / speed };
}
