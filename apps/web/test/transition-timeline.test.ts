import { describe, expect, it } from "vitest";
import { curveProgress } from "../src/transition/curve";
import { createTimeline, timeFraction } from "../src/transition/timeline";

describe("共享时间线", () => {
  it("起点盖章前进度为 0；盖章后按时间戳线性推进并夹在 0..1", () => {
    const timeline = createTimeline(1);
    expect(timeFraction(timeline, 5000)).toBe(0);
    timeline.startedAt = 1000;
    expect(timeFraction(timeline, 900)).toBe(0);
    expect(timeFraction(timeline, 1000)).toBe(0);
    expect(timeFraction(timeline, 1250)).toBe(0.5);
    expect(timeFraction(timeline, 1500)).toBe(1);
    expect(timeFraction(timeline, 9000)).toBe(1);
    expect(timeFraction(timeline, Number.NaN)).toBe(0);
  });

  it("时长 500ms，进度函数就是页面过渡的曲线", () => {
    const timeline = createTimeline(7);
    expect(timeline.id).toBe(7);
    expect(timeline.durationMs).toBe(500);
    expect(timeline.progress).toBe(curveProgress);
    expect(timeline.progress(0.5)).toBeCloseTo(0.8679, 3);
  });
});
