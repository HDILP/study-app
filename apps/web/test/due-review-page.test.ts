import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createEmptyState,
  importContentPack,
  recordReview,
  type ReviewQueue,
} from "@study-app/core";
import { DueReview } from "../src/DueReview";
import { ReviewCard, chooseReviewRating } from "../src/ReviewCard";
import { reviewSceneState, revealPoint } from "../src/dueReviewView";
import { planScopeText } from "../src/planView";
import type { ResolvedReviewPlan } from "../src/settings";
import { buildDueQueue } from "../src/dueQueue";
import { DEFAULT_STUDY_SETTINGS, type ResolvedStudySettings } from "../src/settings";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "due-review-page",
    name: "到期复习页",
    version: "1.0.0",
    license: "CC0-1.0",
    books: { bx1: { subject: "chinese", name: "统编版必修上册" } },
    units: { "bx1/u1": { name: "第一单元" } },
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
    ],
  }),
);

const UNIT = "chinese/bx1/u1/jing-ye-si/s1";
const NOW = new Date("2026-01-01T00:00:00Z");

const EMPTY_PLAN: ResolvedReviewPlan = { units: [], unitKinds: [], deadline: null };

function dueQueue(
  settings: ResolvedStudySettings = DEFAULT_STUDY_SETTINGS,
  plan: ResolvedReviewPlan = EMPTY_PLAN,
): ReviewQueue & { mode: "due" } {
  return buildDueQueue(pack, createEmptyState(), settings, plan, NOW);
}

function renderDue(options: {
  queue?: ReviewQueue & { mode: "due" };
  settings?: ResolvedStudySettings;
  plan?: ResolvedReviewPlan;
} = {}) {
  const settings = options.settings ?? DEFAULT_STUDY_SETTINGS;
  const plan = options.plan ?? EMPTY_PLAN;
  const queue = options.queue ?? dueQueue(settings, plan);
  return renderToStaticMarkup(
    createElement(DueReview, {
      pack,
      state: createEmptyState(),
      settings,
      queue,
      plan,
      onRate: () => {},
      onToggleCharacterError: () => {},
    }),
  );
}

describe("到期复习页：坐标与场景状态", () => {
  it("答案矩形中心换算成视口归一化坐标，越界被夹到 0–1", () => {
    expect(revealPoint({ left: 100, top: 200, width: 200, height: 100 }, { width: 1000, height: 800 })).toEqual({
      x: 0.2,
      y: 0.3125,
    });
    expect(revealPoint({ left: -400, top: 2000, width: 10, height: 10 }, { width: 1000, height: 800 })).toEqual({
      x: 0,
      y: 1,
    });
    expect(revealPoint({ left: 0, top: 0, width: 10, height: 10 }, { width: 0, height: 0 })).toEqual({
      x: 0.5,
      y: 0.5,
    });
  });

  it("未揭示用 review，揭示后用 revealed", () => {
    expect(reviewSceneState(false)).toBe("review");
    expect(reviewSceneState(true)).toBe("revealed");
  });
});

describe("范围摘要", () => {
  it("范围与题型合成一句话", () => {
    expect(planScopeText(pack, EMPTY_PLAN)).toBe("全部");
    expect(planScopeText(pack, { ...EMPTY_PLAN, unitKinds: ["word"] })).toBe("只复习单词");
    expect(planScopeText(pack, { ...EMPTY_PLAN, units: ["bx1/u1"] })).toBe(
      "统编版必修上册 · 第一单元",
    );
    expect(planScopeText(pack, { ...EMPTY_PLAN, units: ["bx1/u1"], unitKinds: ["phrase"] })).toBe(
      "统编版必修上册 · 第一单元 · 只复习短语",
    );
    expect(planScopeText(pack, { ...EMPTY_PLAN, unitKinds: ["sentence"] })).toBe("只复习句子");
  });
});

describe("卡片状态：先评分后揭示", () => {
  const item = { unitId: UNIT, anchor: "s1", cue: { kind: "title-author", title: "静夜思", author: "李白" }, answer: "床前明月光，疑是地上霜。" } as const;

  it("首次评分记下题目与评分，揭示后不再改写", () => {
    const first = chooseReviewRating(null, item, "remember");
    expect(first).toEqual({ item, rating: "remember" });
    expect(chooseReviewRating(first, item, "wrong")).toBe(first);
    expect(chooseReviewRating(first, null, "wrong")).toBe(first);
    expect(chooseReviewRating(null, null, "remember")).toBeNull();
  });
});

describe("复习卡片", () => {
  const state = recordReview(pack, createEmptyState(), UNIT, "remember", NOW);
  const item = dueQueue().items[0]!;

  function renderCard(rating: "remember" | "wrong" | null) {
    return renderToStaticMarkup(
      createElement(ReviewCard, {
        pack,
        state,
        item,
        rating,
        examDate: null,
        errorMarkingEnabled: true,
        nextButtonLabel: "下一题",
        onChooseRating: () => {},
        onToggleCharacterError: () => {},
        onNext: () => {},
      }),
    );
  }

  it("未揭示只显示挖空与评分，不显示答案与下次复习时间", () => {
    const html = renderCard(null);
    expect(html).toContain('aria-label="答案挖空"');
    expect(html).toContain("记得");
    expect(html).toContain("不记得");
    expect(html).toContain("答错");
    expect(html).not.toContain("已记录");
    expect(html).not.toContain("下次复习");
    expect(html).not.toContain("在脑中回忆");
  });

  it("揭示后显示答案、已记录与下次复习时间，评分按钮收起", () => {
    const html = renderCard("remember");
    expect(html).not.toContain('aria-label="答案挖空"');
    expect(html).toContain("床前明月光，疑是地上霜。");
    expect(html).toContain("已记录：记得");
    expect(html).toContain("下次复习");
    expect(html).not.toContain('class="button rating remember"');
    expect(html).toContain("下一题");
    expect(html).not.toContain("核对答案后继续");
  });

  it("答错时答案可点字标记，且不渲染操作引导语", () => {
    const html = renderCard("wrong");
    expect(html).toContain("答案，可点击标记错字");
    expect(html).not.toContain("点击写错的字进行标记");
  });
});

describe("到期复习页", () => {
  it("一次只显示一题：提示、挖空、评分都在，未揭示时没有答案", () => {
    const html = renderDue();
    expect(html).toContain("作品提示");
    expect(html).toContain("静夜思");
    expect(html).toContain('aria-label="评分"');
    expect(html).toContain('aria-label="答案挖空"');
    expect(html).not.toContain("床前明月光，疑是地上霜。");
    expect(html).not.toContain("下次复习");
  });

  it("队列剩余、积压与暂停引入新内容的提示可见", () => {
    const settings = { ...DEFAULT_STUDY_SETTINGS, dailyCap: 8 };
    const queue = { ...dueQueue(settings), backlog: 9, pausedNew: true };
    const html = renderDue({ queue, settings });
    expect(html).toContain("剩余 1");
    expect(html).toContain("积压 9");
    expect(html).toContain("积压超过每日上限（8），暂停引入新内容");
  });

  it("范围摘要并进页头，点它去计划页，筛选跟着范围与英语题型走", () => {
    const html = renderDue({ plan: { ...EMPTY_PLAN, unitKinds: ["word"] } });
    expect(html).not.toContain("<details");
    expect(html).toContain('href="#/plan"');
    expect(html).toContain("范围：只复习单词");
    const scoped = renderDue({ plan: { ...EMPTY_PLAN, units: ["bx1/u1"] } });
    expect(scoped).toContain("范围：统编版必修上册 · 第一单元");
  });

  it("空态只留一句实情", () => {
    const queue = { ...dueQueue(), items: [] };
    const html = renderDue({ queue });
    expect(html).toContain("今天没有到期复习");
    expect(html).not.toContain("查看作品列表");
    expect(html).not.toContain("可以去");
    const filtered = renderDue({ queue, plan: { ...EMPTY_PLAN, units: ["bx1/u1"] } });
    expect(filtered).toContain("所选范围内没有到期复习");
  });
});
