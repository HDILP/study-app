import { describe, expect, it } from "vitest";
import { motionBlur } from "../src/transition/blur";
import { TRANSITION_MS, curveSpeed } from "../src/transition/curve";

/** 位移固定 28px、时长 500ms 时，时间分数 k 处的模糊半径（沿 x 轴移动）。 */
function sigmaAt(k: number): number {
  const blur = motionBlur((28 * curveSpeed(k)) / TRANSITION_MS, 0);
  return blur === null ? 0 : blur.sx;
}

describe("动态模糊半径", () => {
  it("两端速度为 0：不挂滤镜", () => {
    expect(motionBlur(0, 0)).toBeNull();
    expect(sigmaAt(0)).toBe(0);
    expect(sigmaAt(1)).toBe(0);
  });

  it("峰值落在速度最快处（时间分数约 0.194），约 5.21px", () => {
    let peak = 0;
    let peakAt = 0;
    for (let step = 0; step <= 2000; step += 1) {
      const k = step / 2000;
      const sigma = sigmaAt(k);
      if (sigma > peak) {
        peak = sigma;
        peakAt = k;
      }
    }
    expect(peakAt).toBeGreaterThan(0.192);
    expect(peakAt).toBeLessThan(0.196);
    // 解析峰值 5.2247px（规格 Further Notes 里的 5.21px 是按帧取样的实测值）
    expect(peak).toBeGreaterThan(5.2);
    expect(peak).toBeLessThan(5.23);
  });

  it("不超过 6px：再快也收在上限", () => {
    const blur = motionBlur(10, 0);
    expect(blur).not.toBeNull();
    expect(blur?.sx).toBeLessThanOrEqual(6);
    expect(blur?.sx).toBeGreaterThan(5.99);
  });

  it("半径低于 0.05px 不挂滤镜", () => {
    expect(motionBlur(0.001, 0)).toBeNull();
    expect(motionBlur(0.002, 0)).not.toBeNull();
  });

  it("方向分量比与位移分量比一致", () => {
    const blur = motionBlur(0.12, 0.09);
    expect(blur).not.toBeNull();
    expect(blur?.sx).toBeGreaterThan(0);
    expect(blur?.sy).toBeGreaterThan(0);
    expect((blur?.sx ?? 0) / (blur?.sy ?? 1)).toBeCloseTo(0.12 / 0.09, 10);
    // 速度 0.15px/ms：6·tanh(35·0.15/6) = 6·tanh(0.875) = 4.2234
    expect(Math.hypot(blur?.sx ?? 0, blur?.sy ?? 0)).toBeCloseTo(4.2234, 4);
  });
});
