import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, listWorks, type ContentPack } from "@study-app/core";
import { DueReview } from "../src/DueReview";
import { PlanPage } from "../src/PlanPage";
import { SequentialWalk } from "../src/SequentialWalk";
import { WorksPage } from "../src/WorksPage";
import { buildDueQueue } from "../src/dueQueue";
import { DEFAULT_STUDY_SETTINGS } from "../src/settings";

function createPack(): ContentPack {
  return importContentPack(
    JSON.stringify({
      schema: "study-app/pack@1",
      id: "english-vocab",
      name: "英语词表包",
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
          vocabulary: [
            {
              anchor: "w001",
              term: "abandon",
              phonetic: "/əˈbændən/",
              pos: "v.",
              meaning: "放弃；抛弃",
            },
          ],
        },
        {
          id: "phrases",
          subject: "english",
          book: "yybx1",
          unit: "u1",
          title: "Unit 1 短语",
          author: "人教版必修一",
          kind: "phrase-list",
          vocabulary: [{ anchor: "p001", term: "take off", meaning: "起飞；脱下" }],
        },
      ],
    }),
  );
}

const EMPTY_PLAN = { units: [], unitKinds: [], deadline: null };
const pack = createPack();
const englishOnlyPack: ContentPack = {
  ...pack,
  works: pack.works.filter((work) => work.subject === "english"),
};
const chineseOnlyPack: ContentPack = {
  ...pack,
  works: pack.works.filter((work) => work.subject === "chinese"),
};

describe("Web 英语词表界面", () => {
  it("作品列表预览词条与句子，并给出开始入口", () => {
    const html = renderToStaticMarkup(
      createElement(WorksPage, {
        pack,
        state: createEmptyState(),
        works: listWorks(pack),
        onOpenWork: () => {},
      }),
    );
    expect(html).toContain("abandon");
    expect(html).toContain("放弃；抛弃");
    expect(html).toContain("床前明月光，疑是地上霜。");
    expect(html).toContain(">开始<");
  });

  it("到期复习页在英语词表内容包中以中文释义提示、英文整词挖空，范围只留摘要", () => {
    const state = createEmptyState();
    const queue = buildDueQueue(englishOnlyPack, state, DEFAULT_STUDY_SETTINGS, EMPTY_PLAN);
    const html = renderToStaticMarkup(
      createElement(DueReview, {
        pack: englishOnlyPack,
        state,
        settings: DEFAULT_STUDY_SETTINGS,
        queue,
        plan: EMPTY_PLAN,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onOpenWorks: () => {},
      }),
    );
    expect(html).toContain('href="#/plan"');
    expect(html).toContain("范围：全部");
    expect(html).not.toContain("两者都选");
    expect(html).toContain("释义提示");
    expect(html).toContain("放弃；抛弃");
    expect(html).toContain("_______");
  });

  it("计划页在英语内容包里给出题型三选一，只有中文时不出现", () => {
    const englishHtml = renderToStaticMarkup(
      createElement(PlanPage, {
        pack: englishOnlyPack,
        state: createEmptyState(),
        plan: DEFAULT_STUDY_SETTINGS.plan,
        onPlanChange: () => {},
      }),
    );
    expect(englishHtml).toContain("两者都选");
    expect(englishHtml).toContain("只复习单词");
    expect(englishHtml).toContain("只复习短语");

    const chineseHtml = renderToStaticMarkup(
      createElement(PlanPage, {
        pack: chineseOnlyPack,
        state: createEmptyState(),
        plan: DEFAULT_STUDY_SETTINGS.plan,
        onPlanChange: () => {},
      }),
    );
    expect(chineseHtml).not.toContain("只复习单词");
  });

  it("只有中文作品时到期复习页不显示英语筛选", () => {
    const state = createEmptyState();
    const queue = buildDueQueue(chineseOnlyPack, state, DEFAULT_STUDY_SETTINGS, EMPTY_PLAN);
    const html = renderToStaticMarkup(
      createElement(DueReview, {
        pack: chineseOnlyPack,
        state,
        settings: DEFAULT_STUDY_SETTINGS,
        queue,
        plan: EMPTY_PLAN,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onOpenWorks: () => {},
      }),
    );
    expect(html).not.toContain("只复习单词");
    expect(html).not.toContain("两者都选");
    expect(html).toContain("作品提示");
    expect(html).toContain("《静夜思》");
  });

  it("只复习单词时队列只含单词单元，不带中文单元与短语单元", () => {
    const state = createEmptyState();
    const queue = buildDueQueue(pack, state, DEFAULT_STUDY_SETTINGS, { ...EMPTY_PLAN, unitKinds: ["word"] });
    const html = renderToStaticMarkup(
      createElement(DueReview, {
        pack,
        state,
        settings: DEFAULT_STUDY_SETTINGS,
        queue,
        plan: { ...EMPTY_PLAN, unitKinds: ["word"] },
        onRate: () => {},
        onToggleCharacterError: () => {},
        onOpenWorks: () => {},
      }),
    );
    expect(html).toContain("释义提示");
    expect(html).toContain("放弃；抛弃");
    expect(html).not.toContain("《静夜思》");
    expect(html).not.toContain("起飞；脱下");
  });

  it("逐篇推进英语短语时以释义为提示，挖空保留空格", () => {
    const html = renderToStaticMarkup(
      createElement(SequentialWalk, {
        pack,
        state: createEmptyState(),
        workId: "english/yybx1/u1/phrases",
        errorMarkingEnabled: true,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onExit: () => {},
      }),
    );
    expect(html).toContain("当前短语 · 挖空");
    expect(html).toContain("释义提示");
    expect(html).toContain("起飞；脱下");
    expect(html).toContain("____ ___");
  });
});
