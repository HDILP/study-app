import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, recordReview } from "@study-app/core";
import { PlanPage } from "../src/PlanPage";
import {
  buildPlanView,
  planWithDeadline,
  planWithUnits,
  planWithVocabKind,
  planVocabSelection,
} from "../src/planView";
import type { ResolvedReviewPlan } from "../src/settings";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "plan-page",
    name: "计划页测试包",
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
        author: "教材",
        kind: "word-list",
        vocabulary: [{ anchor: "w001", term: "abandon", meaning: "放弃；抛弃" }],
      },
    ],
  }),
);

const NOW = new Date("2026-03-10T09:00:00.000Z");
const EMPTY_PLAN: ResolvedReviewPlan = { units: [], unitKinds: [], deadline: null };

describe("计划视图", () => {
  it("没设期限：只给进度与剩余，不给每日推进量", () => {
    const view = buildPlanView(pack, createEmptyState(), EMPTY_PLAN, NOW);
    expect(view.summary).toBe("全部");
    expect(view.progressText).toBe("已过 0 / 共 2 · 还剩 2");
    expect(view.deadlineText).toBe("未设期限");
    expect(view.progress.hasDeadline).toBe(false);
    expect(view.paceText).toBeNull();
  });

  it("设了期限：给出剩余天数与每天该过几个", () => {
    const view = buildPlanView(
      pack,
      createEmptyState(),
      { ...EMPTY_PLAN, deadline: "2026-03-13" },
      NOW,
    );
    expect(view.deadlineText).toBe("期限：2026-03-13（还剩 3 天）");
    expect(view.paceText).toBe("每天该过 1 个");
  });

  it("期限已过但仍有剩余：说实情，不出现负数天数", () => {
    const view = buildPlanView(
      pack,
      createEmptyState(),
      { ...EMPTY_PLAN, deadline: "2026-03-08" },
      NOW,
    );
    expect(view.deadlineText).toBe("期限已过，还剩 2 个");
    expect(view.paceText).toBe("每天该过 2 个");
  });

  it("范围内都过了一遍：进度满，推进量定为零", () => {
    let state = createEmptyState();
    for (const unitId of [
      "chinese/bx1/u1/jing-ye-si/s1",
      "english/yybx1/u1/w001",
    ]) {
      state = recordReview(pack, state, unitId, "remember", NOW);
    }
    const view = buildPlanView(pack, state, { ...EMPTY_PLAN, deadline: "2026-03-13" }, NOW);
    expect(view.progressText).toBe("已过 2 / 共 2 · 还剩 0");
    expect(view.progress.perDay).toBe(0);
    expect(view.paceText).toBe("范围里都过了一遍");
  });

  it("范围与题型一起改变分母，摘要写明范围与题型", () => {
    const plan: ResolvedReviewPlan = {
      units: ["yybx1/u1"],
      unitKinds: ["word"],
      deadline: null,
    };
    const view = buildPlanView(pack, createEmptyState(), plan, NOW);
    expect(view.summary).toBe("人教版必修一 · Unit 1 · 只复习单词");
    expect(view.progressText).toBe("已过 0 / 共 1 · 还剩 1");
  });
});

describe("计划的编辑辅助", () => {
  it("题型选择三选一与计划里的题型互转", () => {
    expect(planVocabSelection(["word"])).toBe("word");
    expect(planVocabSelection(["phrase"])).toBe("phrase");
    expect(planVocabSelection([])).toBe("all");
    expect(planVocabSelection(["word", "phrase"])).toBe("all");
    expect(planWithVocabKind(EMPTY_PLAN, "phrase").unitKinds).toEqual(["phrase"]);
    expect(planWithVocabKind({ ...EMPTY_PLAN, unitKinds: ["word"] }, "all").unitKinds).toEqual([]);
  });

  it("改范围与期限时保留其他字段", () => {
    const plan: ResolvedReviewPlan = { units: ["bx1/u1"], unitKinds: ["sentence"], deadline: null };
    expect(planWithUnits(plan, ["yybx1/u1"])).toEqual({
      units: ["yybx1/u1"],
      unitKinds: ["sentence"],
      deadline: null,
    });
    expect(planWithDeadline(plan, "2026-06-07")).toEqual({
      units: ["bx1/u1"],
      unitKinds: ["sentence"],
      deadline: "2026-06-07",
    });
  });
});

describe("计划页渲染", () => {
  it("显示进度、期限与范围，英语题型号在范围里", () => {
    const html = renderToStaticMarkup(
      createElement(PlanPage, {
        pack,
        state: createEmptyState(),
        plan: EMPTY_PLAN,
        onPlanChange: () => {},
      }),
    );
    expect(html).toContain("复习计划");
    expect(html).toContain("已过 0 / 共 2 · 还剩 2");
    expect(html).toContain("未设期限");
    expect(html).toContain("复习范围");
    expect(html).toContain("只复习单词");
    expect(html).toContain("统编版必修上册");
  });
});
