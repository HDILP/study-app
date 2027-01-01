import { describe, expect, it } from "vitest";
import { TRANSITION_MS, curveProgress, curveSpeed, sampleCurve } from "../src/transition/curve";

describe("过渡曲线 cubic-bezier(0.33, 0, 0, 1)", () => {
  it("两端进度是 0 与 1，速度两端严格为 0", () => {
    expect(sampleCurve(0)).toEqual({ progress: 0, speed: 0 });
    expect(sampleCurve(1)).toEqual({ progress: 1, speed: 0 });
  });

  it("越界与 NaN 夹紧到两端", () => {
    expect(sampleCurve(-2)).toEqual({ progress: 0, speed: 0 });
    expect(sampleCurve(7)).toEqual({ progress: 1, speed: 0 });
    expect(sampleCurve(Number.NaN)).toEqual({ progress: 0, speed: 0 });
  });

  it("进度单调不减", () => {
    let previous = 0;
    for (let step = 0; step <= 200; step += 1) {
      const progress = curveProgress(step / 200);
      expect(progress).toBeGreaterThanOrEqual(previous);
      previous = progress;
    }
    expect(previous).toBe(1);
  });

  it("五个对照点：进度与速度（来自原型实测，容差 1e-3）", () => {
    const points: ReadonlyArray<readonly [number, number, number]> = [
      [0.1, 0.0468, 1.187],
      [0.25, 0.5037, 2.956],
      [0.5, 0.8679, 0.708],
      [0.75, 0.9748, 0.224],
      [0.9, 0.9964, 0.074],
    ];
    for (const [k, progress, speed] of points) {
      expect(curveProgress(k), `进度 k=${k}`).toBeCloseTo(progress, 3);
      expect(curveSpeed(k), `速度 k=${k}`).toBeCloseTo(speed, 3);
    }
  });

  it("峰值速度 4.091 出现在时间分数约 0.194", () => {
    let peak = 0;
    let peakAt = 0;
    for (let step = 0; step <= 2000; step += 1) {
      const k = step / 2000;
      const speed = curveSpeed(k);
      if (speed > peak) {
        peak = speed;
        peakAt = k;
      }
    }
    expect(peak).toBeCloseTo(4.091, 3);
    expect(peakAt).toBeGreaterThan(0.192);
    expect(peakAt).toBeLessThan(0.196);
  });

  it("过渡时长 500ms", () => {
    expect(TRANSITION_MS).toBe(500);
  });
});
