import { describe, expect, it } from "vitest";
import { createEmptyState, importContentPack, planProgress } from "@study-app/core";
import { buildDueQueue } from "../src/dueQueue";
import { DEFAULT_STUDY_SETTINGS, type ResolvedReviewPlan } from "../src/settings";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "due-queue-scope",
    name: "范围与英语过滤",
    version: "1.0.0",
    license: "CC0-1.0",
    books: {
      bx1: { subject: "chinese", name: "统编版必修上册" },
      yybx1: { subject: "english", name: "人教版必修一" },
    },
    units: { "bx1/u1": { name: "第一单元" }, "yybx1/u1": { name: "Unit 1" } },
    works: [
      {
        id: "jing-ye-si",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "静夜思",
        author: "李白",
        kind: "poem",
        sentences: [{ anchor: "s1", text: "床前明月光，疑是地上霜。" }],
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
      {
        id: "phrases",
        subject: "english",
        book: "yybx1",
        unit: "u1",
        title: "Unit 1 短语",
        author: "人教版必修一",
        kind: "phrase-list",
        sentences: [],
        vocabulary: [{ anchor: "p001", term: "take off", meaning: "起飞；脱下" }],
      },
    ],
  }),
);

const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const W001 = "english/yybx1/u1/w001";
const P001 = "english/yybx1/u1/p001";

const EMPTY_PLAN: ResolvedReviewPlan = { units: [], unitKinds: [], deadline: null };

function plan(overrides: Partial<ResolvedReviewPlan>): ResolvedReviewPlan {
  return { ...EMPTY_PLAN, ...overrides };
}

describe("到期队列按计划的范围与题型筛选", () => {
  it("全部范围时中文与英语都在队列里", () => {
    const queue = buildDueQueue(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, EMPTY_PLAN);
    expect(queue.items.map((item) => item.unitId)).toEqual([S1, W001, P001]);
  });

  it("只复习单词时不带中文与短语单元，只复习短语时反之", () => {
    const words = buildDueQueue(
      pack,
      createEmptyState(),
      DEFAULT_STUDY_SETTINGS,
      plan({ unitKinds: ["word"] }),
    );
    expect(words.items.map((item) => item.unitId)).toEqual([W001]);

    const phrases = buildDueQueue(
      pack,
      createEmptyState(),
      DEFAULT_STUDY_SETTINGS,
      plan({ unitKinds: ["phrase"] }),
    );
    expect(phrases.items.map((item) => item.unitId)).toEqual([P001]);
  });

  it("题型子集不止单词/短语时也照原样筛，与计划进度的分母一致", () => {
    const onlySentences = plan({ unitKinds: ["sentence"] });
    const queue = buildDueQueue(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, onlySentences);
    expect(queue.items.map((item) => item.unitId)).toEqual([S1]);
    expect(planProgress(pack, createEmptyState(), onlySentences).total).toBe(1);
  });

  it("教材单元选择转为队列范围，内容包里没有的单元键不贡献任何单元", () => {
    const scoped = buildDueQueue(
      pack,
      createEmptyState(),
      DEFAULT_STUDY_SETTINGS,
      plan({ units: ["bx1/u1", "ghost/u9"] }),
    );
    expect(scoped.items.map((item) => item.unitId)).toEqual([S1]);

    const unknownOnly = buildDueQueue(
      pack,
      createEmptyState(),
      DEFAULT_STUDY_SETTINGS,
      plan({ units: ["ghost/u9"] }),
    );
    expect(unknownOnly.items).toEqual([]);
  });

  it("传递每日上限与考试日期设置", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const queue = buildDueQueue(
      pack,
      createEmptyState(),
      { examDate: "2026-06-01", dailyCap: 1, errorMarkingEnabled: true, plan: EMPTY_PLAN },
      EMPTY_PLAN,
      now,
    );
    expect(queue.daysUntilExam).toBe(0);
    expect(queue.desiredRetention).toBe(0.97);
    expect(queue.items).toHaveLength(1);
  });
});
