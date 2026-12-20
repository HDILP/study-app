import { describe, expect, it } from "vitest";
import {
  buildReviewQueue,
  createEmptyState,
  getUnitSchedule,
  importContentPack,
  recordReview,
  type LearningState,
  type ReviewQueueRequest,
} from "../src/index";

const pack = importContentPack(JSON.stringify({
  schema: "study-app/pack@1",
  id: "scope-test",
  name: "范围筛选内容包",
  version: "1.0.0",
  license: "CC0-1.0",
  books: {
    bx1: { subject: "chinese", name: "统编版必修上册" },
    bx2: { subject: "chinese", name: "统编版必修下册" },
    yybx1: { subject: "english", name: "人教版必修一" },
  },
  units: {
    "bx1/u1": { name: "第一单元" },
    "bx1/u2": { name: "第二单元" },
    "bx2/u1": { name: "第一单元" },
    "yybx1/u1": { name: "Unit 1" },
  },
  works: [
    {
      id: "jing-ye-si",
      subject: "chinese",
      book: "bx1",
      unit: "u1",
      title: "静夜思",
      author: "李白",
      kind: "poem",
      sentences: [
        { anchor: "s1", text: "床前明月光，疑是地上霜。" },
        { anchor: "s2", text: "举头望明月，低头思故乡。" },
      ],
    },
    {
      id: "jiang-jin-jiu",
      subject: "chinese",
      book: "bx1",
      unit: "u2",
      title: "将进酒",
      author: "李白",
      kind: "poem",
      sentences: [{ anchor: "s1", text: "君不见黄河之水天上来。" }],
    },
    {
      id: "shu-dao-nan",
      subject: "chinese",
      book: "bx2",
      unit: "u1",
      title: "蜀道难",
      author: "李白",
      kind: "poem",
      sentences: [{ anchor: "s1", text: "噫吁嚱，危乎高哉！" }],
    },
    {
      id: "words",
      subject: "english",
      book: "yybx1",
      unit: "u1",
      title: "Unit 1 单词",
      author: "人教版必修一",
      kind: "word-list",
      sentences: [],
      vocabulary: [{ anchor: "w001", term: "abandon", meaning: "放弃；抛弃" }],
    },
  ],
}));

const T0 = "2026-01-01T00:00:00.000Z";
const BX1_U1_S1 = "chinese/bx1/u1/jing-ye-si/s1";
const BX1_U1_S2 = "chinese/bx1/u1/jing-ye-si/s2";
const BX1_U2_S1 = "chinese/bx1/u2/jiang-jin-jiu/s1";
const BX2_U1_S1 = "chinese/bx2/u1/shu-dao-nan/s1";
const EN_W1 = "english/yybx1/u1/w001";
const ALL_UNITS = [BX1_U1_S1, BX1_U1_S2, BX1_U2_S1, BX2_U1_S1, EN_W1];

function queueIds(state: LearningState, request: ReviewQueueRequest = {}) {
  return buildReviewQueue(pack, state, request).items.map((item) => item.unitId);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

describe("复习范围筛选", () => {
  it("可按教材和单元多选；books 与 units 组合取交集；未提供或空 scope 表示全部", () => {
    const state = createEmptyState();

    expect(queueIds(state)).toEqual(ALL_UNITS);
    expect(queueIds(state, { scope: {} })).toEqual(ALL_UNITS);

    expect(queueIds(state, { scope: { books: ["bx1"] } })).toEqual([
      BX1_U1_S1,
      BX1_U1_S2,
      BX1_U2_S1,
    ]);
    expect(queueIds(state, { scope: { books: ["bx1", "bx2"] } })).toEqual([
      BX1_U1_S1,
      BX1_U1_S2,
      BX1_U2_S1,
      BX2_U1_S1,
    ]);

    expect(queueIds(state, { scope: { units: ["bx1/u1", "yybx1/u1"] } })).toEqual([
      BX1_U1_S1,
      BX1_U1_S2,
      EN_W1,
    ]);

    // 同时提供 books 和 units 时，只保留两个条件都命中的单元
    expect(
      queueIds(state, { scope: { books: ["bx1"], units: ["bx1/u2", "bx2/u1"] } }),
    ).toEqual([BX1_U2_S1]);
  });

  it("错字单元同样受教材与单元范围筛选", () => {
    const state: LearningState = {
      ...createEmptyState(),
      characterErrors: [
        { sentenceUnitId: BX1_U1_S1, charIndex: 2, char: "明", markedAt: T0 },
      ],
    };
    const errorId = `${BX1_U1_S1}.e2`;

    expect(queueIds(state, { now: T0, scope: { books: ["bx1"] } })).toContain(errorId);
    expect(queueIds(state, { now: T0, scope: { books: ["bx2"] } })).not.toContain(errorId);
    expect(queueIds(state, { now: T0, scope: { units: ["bx1/u2"] } })).not.toContain(errorId);
    expect(queueIds(state, { now: T0, scope: { units: ["bx1/u1"] } })).toContain(errorId);
  });

  it("backlog 与 pausedNew 只统计范围内的单元", () => {
    let state = createEmptyState();
    ALL_UNITS.forEach((unitId, index) => {
      state = recordReview(
        pack,
        state,
        unitId,
        "remember",
        `2020-01-0${index + 1}T00:00:00.000Z`,
      );
    });

    const all = buildReviewQueue(pack, state, { now: T0, dailyCap: 2 });
    expect(all.backlog).toBe(5);
    expect(all.pausedNew).toBe(true);
    expect(all.items.map((item) => item.unitId)).toEqual([BX1_U1_S1, BX1_U1_S2]);

    const byBook = buildReviewQueue(pack, state, {
      now: T0,
      dailyCap: 2,
      scope: { books: ["bx1"] },
    });
    expect(byBook.backlog).toBe(3);
    expect(byBook.pausedNew).toBe(true);
    expect(byBook.items.map((item) => item.unitId)).toEqual([BX1_U1_S1, BX1_U1_S2]);

    const byUnit = buildReviewQueue(pack, state, {
      now: T0,
      dailyCap: 2,
      scope: { units: ["bx1/u1"] },
    });
    expect(byUnit.backlog).toBe(2);
    expect(byUnit.pausedNew).toBe(false);
    expect(byUnit.items.map((item) => item.unitId)).toEqual([BX1_U1_S1, BX1_U1_S2]);

    const otherBook = buildReviewQueue(pack, state, {
      now: T0,
      dailyCap: 2,
      scope: { units: ["bx2/u1"] },
    });
    expect(otherBook.backlog).toBe(1);
    expect(otherBook.pausedNew).toBe(false);
    expect(otherBook.items.map((item) => item.unitId)).toEqual([BX2_U1_S1]);
  });

  it("筛选不改变学习状态；未选中的单元保留进度，清除筛选后重新出现且调度不变", () => {
    let state = createEmptyState();
    state = recordReview(pack, state, BX1_U1_S1, "remember", "2020-01-01T00:00:00.000Z");
    state = recordReview(pack, state, BX2_U1_S1, "forgot", "2020-06-01T00:00:00.000Z");
    const snapshot = JSON.parse(JSON.stringify(state)) as LearningState;
    deepFreeze(state);

    const bx2Before = getUnitSchedule(pack, state, BX2_U1_S1, { now: T0 });
    const fullBefore = buildReviewQueue(pack, state, { now: T0 });

    const scoped = buildReviewQueue(pack, state, {
      now: T0,
      scope: { books: ["bx1"] },
    });
    expect(scoped.backlog).toBe(1);
    expect(scoped.items.map((item) => item.unitId)).toEqual([
      BX1_U1_S1,
      BX1_U1_S2,
      BX1_U2_S1,
    ]);
    expect(scoped.items.map((item) => item.unitId)).not.toContain(BX2_U1_S1);
    expect(state).toEqual(snapshot);
    expect(buildReviewQueue(pack, state, { now: T0 })).toEqual(fullBefore);

    // 在筛选范围内评分只影响该单元，不影响未选中单元的学习进度与调度
    const after = recordReview(pack, state, BX1_U1_S1, "remember", T0);
    expect(after.reviews.filter((record) => record.unitId === BX2_U1_S1)).toEqual(
      state.reviews.filter((record) => record.unitId === BX2_U1_S1),
    );
    expect(getUnitSchedule(pack, after, BX2_U1_S1, { now: T0 })).toEqual(bx2Before);

    // 清除筛选后未选中的单元重新出现，且调度不变
    const cleared = buildReviewQueue(pack, after, { now: T0 });
    expect(cleared.items.map((item) => item.unitId)).toContain(BX2_U1_S1);
    expect(getUnitSchedule(pack, after, BX2_U1_S1, { now: T0 })).toEqual(bx2Before);
  });
});
