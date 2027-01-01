import { describe, expect, it } from "vitest";
import {
  createEmptyState,
  importContentPack,
  listUnits,
  parseLearningState,
  planProgress,
  planReviewScope,
  recordReview,
  serializeLearningState,
} from "../src/index";
import { createPackJson, createPackObject } from "./fixtures";

const PACK = importContentPack(createPackJson());
/** 带译文的包：句子与译文各两个单元，用来验题型筛选改分母 */
const RICH_PACK = importContentPack(
  JSON.stringify({
    ...createPackObject(),
    works: [
      {
        ...createPackObject().works[0],
        sentences: [
          { anchor: "s1", text: "床前明月光，疑是地上霜。", translation: "明亮的月光洒在床前。" },
          { anchor: "s2", text: "举头望明月，低头思故乡。", translation: "抬头看月亮，低头想故乡。" },
        ],
      },
    ],
  }),
);
const NOW = "2026-03-10T09:00:00.000Z";
const UNIT_COUNT = listUnits(PACK).length;

describe("复习范围映射到队列筛选", () => {
  it("空计划表示全部", () => {
    expect(planReviewScope(undefined)).toBeUndefined();
    expect(planReviewScope({})).toBeUndefined();
    expect(planReviewScope({ units: [], unitKinds: [] })).toBeUndefined();
  });

  it("只带上给了的那部分", () => {
    expect(planReviewScope({ units: ["bx1/u1"] })).toEqual({ units: ["bx1/u1"] });
    expect(planReviewScope({ unitKinds: ["word"] })).toEqual({ unitKinds: ["word"] });
  });
});

describe("复习计划的进度", () => {
  it("未设期限：只给总数与剩余，不给每日推进量", () => {
    const progress = planProgress(PACK, createEmptyState(), {}, NOW);
    expect(progress).toEqual({
      total: UNIT_COUNT,
      covered: 0,
      remaining: UNIT_COUNT,
      hasDeadline: false,
      daysLeft: null,
      perDay: null,
      overdue: false,
    });
  });

  it("有复习记录的单元算已过，每日推进量按剩余除以剩余天数向上取整", () => {
    const first = listUnits(PACK)[0]!;
    const state = recordReview(PACK, createEmptyState(), first.unitId, "remember", NOW);
    const progress = planProgress(PACK, state, { deadline: "2026-03-13" }, NOW);
    expect(progress.covered).toBe(1);
    expect(progress.remaining).toBe(UNIT_COUNT - 1);
    expect(progress.daysLeft).toBe(3);
    expect(progress.perDay).toBe(Math.ceil((UNIT_COUNT - 1) / 3));
  });

  it("期限当天把剩余全量给出来", () => {
    const progress = planProgress(PACK, createEmptyState(), { deadline: "2026-03-10" }, NOW);
    expect(progress.daysLeft).toBe(0);
    expect(progress.perDay).toBe(UNIT_COUNT);
  });

  it("剩余为零时推进量为零，期限已过也不算逾期", () => {
    const state = listUnits(PACK).reduce(
      (next, unit) => recordReview(PACK, next, unit.unitId, "remember", NOW),
      createEmptyState(),
    );
    const progress = planProgress(PACK, state, { deadline: "2026-03-01" }, NOW);
    expect(progress).toMatchObject({ covered: UNIT_COUNT, remaining: 0, perDay: 0, overdue: false });
  });

  it("没设期限且范围里都过完：推进量为零但不显示成「有期限」", () => {
    const state = listUnits(PACK).reduce(
      (next, unit) => recordReview(PACK, next, unit.unitId, "remember", NOW),
      createEmptyState(),
    );
    const progress = planProgress(PACK, state, {}, NOW);
    expect(progress).toMatchObject({ hasDeadline: false, daysLeft: null, remaining: 0, perDay: 0 });
  });

  it("期限已过但仍有剩余：剩余天数为负、推进量等于剩余、标记逾期", () => {
    const progress = planProgress(PACK, createEmptyState(), { deadline: "2026-03-08" }, NOW);
    expect(progress.daysLeft).toBe(-2);
    expect(progress.perDay).toBe(UNIT_COUNT);
    expect(progress.overdue).toBe(true);
  });

  it("题型筛选改变分母", () => {
    expect(planProgress(RICH_PACK, createEmptyState(), {}, NOW).total).toBe(4);
    expect(
      planProgress(RICH_PACK, createEmptyState(), { unitKinds: ["sentence"] }, NOW).total,
    ).toBe(2);
    expect(
      planProgress(RICH_PACK, createEmptyState(), { unitKinds: ["translation"] }, NOW).total,
    ).toBe(2);
  });

  it("单元键筛选改变分母，内容包里没有的键只贡献零", () => {
    expect(planProgress(PACK, createEmptyState(), { units: ["bx1/u1"] }, NOW).total).toBe(UNIT_COUNT);
    expect(planProgress(PACK, createEmptyState(), { units: ["bx9/u9"] }, NOW)).toMatchObject({
      total: 0,
      remaining: 0,
      perDay: 0,
    });
  });
});

describe("计划随学习状态存取", () => {
  it("合法计划 round-trip 不变", () => {
    const plan = { units: ["bx1/u1"], unitKinds: ["sentence" as const], deadline: "2026-06-07" };
    const text = serializeLearningState(createEmptyState(), PACK, {
      exportedAt: NOW,
      settings: { dailyCap: 30, plan },
    });
    const parsed = parseLearningState(text);
    expect(parsed.settings).toEqual({
      examDate: null,
      dailyCap: 30,
      errorMarkingEnabled: true,
      plan,
    });
  });

  it("形状不对的计划整体回落，其他设置字段照旧", () => {
    const text = JSON.stringify({
      schema: "study-app/learning-state@1",
      exportedAt: NOW,
      pack: { id: "minimal", version: "1.0.0" },
      reviews: [],
      settings: { dailyCap: 30, plan: { units: [1], deadline: "2026-02-30" } },
    });
    expect(parseLearningState(text).settings).toEqual({
      examDate: null,
      dailyCap: 30,
      errorMarkingEnabled: true,
    });
  });
});
