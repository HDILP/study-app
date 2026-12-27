import { describe, expect, it } from "vitest";
import {
  SCENE_STATES,
  SCENE_STATE_NAMES,
  SCENE_TWEEN_MS,
  blendSceneStates,
  contentShift,
  isSceneStateName,
  scrimTier,
  type SceneState,
  type SceneStateName,
} from "../src/scene/states";

const NUMERIC_KEYS = ["aurora", "side", "trails", "stars", "warm", "dim", "zoom", "scrim"] as const;

function expectSameState(actual: SceneState, expected: SceneState) {
  for (const key of NUMERIC_KEYS) {
    expect(actual[key]).toBeCloseTo(expected[key], 10);
  }
  expect(actual.cam[0]).toBeCloseTo(expected.cam[0], 10);
  expect(actual.cam[1]).toBeCloseTo(expected.cam[1], 10);
}

describe("场景状态表", () => {
  it("每个状态的所有参数都落在可用范围内", () => {
    for (const name of SCENE_STATE_NAMES) {
      const s = SCENE_STATES[name];
      for (const key of ["aurora", "side", "trails", "stars", "warm", "dim", "scrim"] as const) {
        expect(s[key], `${name}.${key}`).toBeGreaterThanOrEqual(0);
        expect(s[key], `${name}.${key}`).toBeLessThanOrEqual(1);
      }
      expect(s.zoom, name).toBeGreaterThanOrEqual(1);
      // 遮罩很轻：最重也不超过 0.7，文字始终有底。
      expect(s.scrim, name).toBeLessThanOrEqual(0.7);
    }
  });

  it("起始页极光最盛、遮罩最轻，复习未揭示最暗、遮罩最重", () => {
    const max = (key: "aurora" | "dim" | "scrim") =>
      SCENE_STATE_NAMES.reduce((a, b) => (SCENE_STATES[a][key] >= SCENE_STATES[b][key] ? a : b));
    expect(max("aurora")).toBe("start");
    expect(SCENE_STATES.start.dim).toBe(0);
    expect(max("dim")).toBe("review");
    expect(max("scrim")).toBe("review");
    expect(SCENE_STATES.revealed.dim).toBeLessThan(SCENE_STATES.review.dim);
    expect(SCENE_STATES.revealed.scrim).toBeLessThan(SCENE_STATES.review.scrim);
    expect(SCENE_STATES.revealed.aurora).toBeGreaterThan(SCENE_STATES.review.aurora);
  });

  it("只有错字页偏暖", () => {
    for (const name of SCENE_STATE_NAMES) {
      expect(SCENE_STATES[name].warm, name).toBe(name === "typos" ? 1 : 0);
    }
  });

  it("遮罩分三档：起始页轻，作品与搜索等中等，复习与逐篇推进重", () => {
    const tiers = new Set(SCENE_STATE_NAMES.map(scrimTier));
    expect([...tiers].sort()).toEqual(["heavy", "light", "medium"]);
    expect(scrimTier("start")).toBe("light");
    expect(scrimTier("review")).toBe("heavy");
    expect(scrimTier("walk")).toBe("heavy");
    for (const name of ["works", "search", "typos", "settings", "revealed"] as SceneStateName[]) {
      expect(scrimTier(name), name).toBe("medium");
    }
    const light = SCENE_STATES.start.scrim;
    const medium = SCENE_STATES.works.scrim;
    const heavy = SCENE_STATES.review.scrim;
    expect(light).toBeLessThan(medium);
    expect(medium).toBeLessThan(heavy);
  });

  it("isSceneStateName 只认表里的名字", () => {
    expect(isSceneStateName("start")).toBe(true);
    expect(isSceneStateName("review")).toBe(true);
    expect(isSceneStateName("Review")).toBe(false);
    expect(isSceneStateName("home")).toBe(false);
    expect(isSceneStateName(null)).toBe(false);
    expect(isSceneStateName(3)).toBe(false);
  });
});

describe("场景补间", () => {
  it("两端等于 from 与 to", () => {
    expectSameState(blendSceneStates(SCENE_STATES.start, SCENE_STATES.review, 0), SCENE_STATES.start);
    expectSameState(blendSceneStates(SCENE_STATES.start, SCENE_STATES.review, 1), SCENE_STATES.review);
  });

  it("进度夹紧到 0..1，越界与 NaN 不产生中间态", () => {
    expectSameState(blendSceneStates(SCENE_STATES.start, SCENE_STATES.typos, -3), SCENE_STATES.start);
    expectSameState(blendSceneStates(SCENE_STATES.start, SCENE_STATES.typos, 7), SCENE_STATES.typos);
    expectSameState(blendSceneStates(SCENE_STATES.start, SCENE_STATES.typos, Number.NaN), SCENE_STATES.start);
  });

  it("缓动对称且单调：0.5 处两向一致，中点落在两端之间", () => {
    const forward = blendSceneStates(SCENE_STATES.works, SCENE_STATES.settings, 0.5);
    const backward = blendSceneStates(SCENE_STATES.settings, SCENE_STATES.works, 0.5);
    expectSameState(forward, backward);
    expect(forward.aurora).toBeLessThan(SCENE_STATES.works.aurora);
    expect(forward.aurora).toBeGreaterThan(SCENE_STATES.settings.aurora);
    const quarter = blendSceneStates(SCENE_STATES.start, SCENE_STATES.review, 0.25);
    const middle = blendSceneStates(SCENE_STATES.start, SCENE_STATES.review, 0.5);
    expect(quarter.dim).toBeLessThan(middle.dim);
  });

  it("补间不改写传入的状态", () => {
    const before = JSON.stringify(SCENE_STATES.start);
    blendSceneStates(SCENE_STATES.start, SCENE_STATES.review, 0.4);
    expect(JSON.stringify(SCENE_STATES.start)).toBe(before);
  });

  it("补间时长约一秒", () => {
    expect(SCENE_TWEEN_MS).toBeGreaterThanOrEqual(900);
    expect(SCENE_TWEEN_MS).toBeLessThanOrEqual(1400);
  });
});

describe("内容层随镜头位移", () => {
  it("两端归零：起止都不位移、不缩放、不模糊", () => {
    for (const k of [0, 1, -1, 2, Number.NaN]) {
      const shift = contentShift(SCENE_STATES.start, SCENE_STATES.typos, k);
      expect(shift.x).toBe(0);
      expect(shift.y).toBe(0);
      expect(shift.scale).toBe(1);
      expect(shift.blur).toBe(0);
    }
  });

  it("中段位移与镜头方向相反，峰值 44px，缩放 1.02，模糊 8px", () => {
    const from = SCENE_STATES.start;
    const to = SCENE_STATES.typos;
    const shift = contentShift(from, to, 0.5);
    const dx = to.cam[0] - from.cam[0];
    const dy = to.cam[1] - from.cam[1];
    const length = Math.hypot(shift.x, shift.y);
    expect(length).toBeCloseTo(44, 6);
    expect(shift.x * dx + shift.y * dy).toBeLessThan(0);
    expect(shift.scale).toBeCloseTo(1.02, 6);
    expect(shift.blur).toBeCloseTo(8, 6);
  });

  it("镜头不动时内容层不动（揭示答案只亮一下，不推内容）", () => {
    for (const k of [0.2, 0.5, 0.8]) {
      const shift = contentShift(SCENE_STATES.review, SCENE_STATES.revealed, k);
      expect(shift.x).toBe(0);
      expect(shift.y).toBe(0);
      expect(shift.scale).toBe(1);
      expect(shift.blur).toBe(0);
    }
  });

  it("小镜头位移只推一点点，不超过峰值", () => {
    const shift = contentShift(SCENE_STATES.works, SCENE_STATES.search, 0.5);
    const length = Math.hypot(shift.x, shift.y);
    expect(length).toBeGreaterThan(0);
    expect(length).toBeLessThan(44);
  });
});
