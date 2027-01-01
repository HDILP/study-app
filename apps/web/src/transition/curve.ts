/**
 * 页面过渡、动态模糊与场景镜头共用的曲线：cubic-bezier(0.33, 0, 0, 1)。
 *
 * P1=(0.33, 0)、P2=(0, 1)：y1=0、y2=1 时进度恒等于 smoothstep(3t²−2t³)，变速全在 x(t) 上。
 * 峰值速度约 4.091，出现在时间分数约 0.194；时间过半时进度已约 0.87，两端速度严格为 0。
 */

/** 过渡时长（毫秒）。 */
export const TRANSITION_MS = 500;

export interface CurveSample {
  /** 进度：时间分数 k 对应的 y */
  readonly progress: number;
  /** 速度：dy/dx，进度对时间分数的导数 */
  readonly speed: number;
}

const X1 = 0.33;
const Y1 = 0;
const X2 = 0;
const Y2 = 1;
const EPSILON = 1e-7;
const NEWTON_STEPS = 8;
const BISECTION_STEPS = 64;

/** 贝塞尔在参数 t 处的一轴取值（P0=0、P3=1）。 */
function axis(t: number, a1: number, a2: number): number {
  const inverse = 1 - t;
  return 3 * inverse * inverse * t * a1 + 3 * inverse * t * t * a2 + t * t * t;
}

/** 贝塞尔在参数 t 处的一轴导数。 */
function axisSlope(t: number, a1: number, a2: number): number {
  const inverse = 1 - t;
  return 3 * inverse * inverse * a1 + 6 * inverse * t * (a2 - a1) + 3 * t * t * (1 - a2);
}

/**
 * 解 x(t) = k 的参数 t：先牛顿法（收敛快），不收敛或迭代跑出 (0,1) 就二分兜底。
 * x1、x2 都在 [0,1] 内时 x(t) 单调，解唯一。
 */
function solveParameter(k: number): number {
  let t = k;
  for (let step = 0; step < NEWTON_STEPS; step += 1) {
    const error = axis(t, X1, X2) - k;
    if (Math.abs(error) < EPSILON) return t;
    const derivative = axisSlope(t, X1, X2);
    if (Math.abs(derivative) < EPSILON) break;
    const next = t - error / derivative;
    if (!(next > 0 && next < 1)) break;
    t = next;
  }

  let low = 0;
  let high = 1;
  t = k;
  for (let step = 0; step < BISECTION_STEPS; step += 1) {
    const current = axis(t, X1, X2);
    if (Math.abs(current - k) < EPSILON) break;
    if (current < k) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return t;
}

/** 按时间分数取样：解一次 t，同时给出进度与解析速度。k 越界或非数值时夹到两端。 */
export function sampleCurve(k: number): CurveSample {
  if (!(k > 0)) return { progress: 0, speed: 0 };
  if (k >= 1) return { progress: 1, speed: 0 };
  const t = solveParameter(k);
  const dx = axisSlope(t, X1, X2);
  const dy = axisSlope(t, Y1, Y2);
  return {
    progress: axis(t, Y1, Y2),
    speed: dx > EPSILON ? dy / dx : 0,
  };
}

/** 进度函数：场景镜头补间与页面过渡共用。 */
export function curveProgress(k: number): number {
  return sampleCurve(k).progress;
}

/** 动态模糊用：速度（进度对时间分数的导数）。 */
export function curveSpeed(k: number): number {
  return sampleCurve(k).speed;
}
