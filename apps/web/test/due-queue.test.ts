import { describe, expect, it } from "vitest";
import { createEmptyState, importContentPack } from "@study-app/core";
import { buildDueQueue, dueScopeFor, unitKindsForVocabKind } from "../src/dueQueue";
import { DEFAULT_STUDY_SETTINGS } from "../src/settings";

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

describe("到期队列范围与英语词性过滤", () => {
  it("英语只复习单词/只复习短语时 unitKinds 只包含所选类型", () => {
    expect(unitKindsForVocabKind("all")).toBeUndefined();
    expect(unitKindsForVocabKind("word")).toEqual(["word"]);
    expect(unitKindsForVocabKind("phrase")).toEqual(["phrase"]);
  });

  it("只复习单词时不带中文与短语单元，只复习短语时不带中文与单词单元", () => {
    const wordOnly = buildDueQueue(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, [], "word");
    expect(wordOnly.items.map((item) => item.unitId)).toEqual([W001]);

    const phraseOnly = buildDueQueue(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, [], "phrase");
    expect(phraseOnly.items.map((item) => item.unitId)).toEqual([P001]);

    const all = buildDueQueue(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, [], "all");
    expect(all.items.map((item) => item.unitId)).toEqual([S1, W001, P001]);
  });

  it("教材单元选择转为 scope.units，并忽略已不存在的单元键", () => {
    expect(dueScopeFor(pack, ["bx1/u1", "ghost/u9"], "all")).toEqual({ units: ["bx1/u1"] });
    expect(dueScopeFor(pack, [], "all")).toBeUndefined();

    const queue = buildDueQueue(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, ["bx1/u1"], "all");
    expect(queue.items.map((item) => item.unitId)).toEqual([S1]);
  });

  it("传递每日上限与考试日期设置", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const queue = buildDueQueue(
      pack,
      createEmptyState(),
      { examDate: "2026-06-01", dailyCap: 1, errorMarkingEnabled: true },
      [],
      "all",
      now,
    );
    expect(queue.daysUntilExam).toBe(0);
    expect(queue.desiredRetention).toBe(0.97);
    expect(queue.items).toHaveLength(1);
  });
});
