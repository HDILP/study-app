import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, recordReview } from "@study-app/core";
import { StartPage } from "../src/StartPage";
import { DEFAULT_STUDY_SETTINGS } from "../src/settings";
import { buildStartPageData } from "../src/startPage";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "start-page",
    name: "起始页测试包",
    version: "2.3.4",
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
        id: "shu-dao-nan",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "蜀道难",
        author: "李白",
        kind: "poem",
        sentences: [{ anchor: "s1", text: "噫吁嚱，危乎高哉！蜀道之难，难于上青天。" }],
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
  }),
);

const JYS_S1 = "chinese/bx1/u1/jing-ye-si/s1";
const SHU_S1 = "chinese/bx1/u1/shu-dao-nan/s1";
const WORDS_W1 = "english/yybx1/u1/w001";

const NOW = new Date("2026-12-27T10:00:00Z");

describe("起始页数据", () => {
  it("空学习状态：今日到期数是新单元数，错字为 0，没有推进位置", () => {
    const data = buildStartPageData(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, NOW);
    expect(data.packName).toBe("起始页测试包");
    expect(data.packVersion).toBe("2.3.4");
    expect(data.dueCount).toBe(3);
    expect(data.errorCount).toBe(0);
    expect(data.walk).toBeNull();
  });

  it("今日到期数受每日上限约束", () => {
    const data = buildStartPageData(
      pack,
      createEmptyState(),
      { ...DEFAULT_STUDY_SETTINGS, dailyCap: 1 },
      NOW,
    );
    expect(data.dueCount).toBe(1);
  });

  it("计划没有期限时只给剩余，不给每日推进量", () => {
    const data = buildStartPageData(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, NOW);
    expect(data.plan).toMatchObject({ total: 3, remaining: 3, perDay: null, daysLeft: null });
  });

  it("设了期限后今日卡按剩余天数算每日推进量", () => {
    const data = buildStartPageData(
      pack,
      createEmptyState(),
      {
        ...DEFAULT_STUDY_SETTINGS,
        plan: { ...DEFAULT_STUDY_SETTINGS.plan, deadline: "2026-12-29" },
      },
      NOW,
    );
    expect(data.plan.daysLeft).toBe(2);
    expect(data.plan.perDay).toBe(2);
  });

  it("计划范围只到英语时，今日到期数与计划分母都只算英语", () => {
    const data = buildStartPageData(
      pack,
      createEmptyState(),
      {
        ...DEFAULT_STUDY_SETTINGS,
        plan: { units: ["yybx1/u1"], unitKinds: [], deadline: null },
      },
      NOW,
    );
    expect(data.dueCount).toBe(1);
    expect(data.plan.total).toBe(1);
  });

  it("今日卡显示两个数字与计划入口，未设期限时写实情", () => {
    const data = buildStartPageData(pack, createEmptyState(), DEFAULT_STUDY_SETTINGS, NOW);
    const html = renderToStaticMarkup(createElement(StartPage, { pack, data }));
    expect(html).toContain('href="#/due"');
    expect(html).toContain('href="#/works"');
    expect(html).toContain('href="#/plan"');
    expect(html).toContain("未设期限");
    expect(html).toContain("到期");
  });

  it("评分过的到期单元计入今日到期数", () => {
    const reviewed = recordReview(pack, createEmptyState(), JYS_S1, "remember", NOW);
    const data = buildStartPageData(pack, reviewed, DEFAULT_STUDY_SETTINGS, new Date("2027-03-01T00:00:00Z"));
    expect(data.dueCount).toBeGreaterThan(0);
  });

  it("上次推进到：作品标题与该位置的复习单元", () => {
    const state = {
      ...createEmptyState(),
      walkPositions: [
        { workId: "chinese/bx1/u1/jing-ye-si", unitId: JYS_S1, updatedAt: "2026-12-26T09:00:00Z" },
      ],
    };
    const data = buildStartPageData(pack, state, DEFAULT_STUDY_SETTINGS, NOW);
    expect(data.walk).toEqual({
      workId: "chinese/bx1/u1/jing-ye-si",
      workTitle: "静夜思",
      unitLabel: "床前明月光，疑是地上霜。",
    });
  });

  it("多篇作品都有位置时取时间最新的一条，长句缩到 12 字加省略号", () => {
    const state = {
      ...createEmptyState(),
      walkPositions: [
        { workId: "chinese/bx1/u1/jing-ye-si", unitId: JYS_S1, updatedAt: "2026-12-26T09:00:00Z" },
        { workId: "chinese/bx1/u1/shu-dao-nan", unitId: SHU_S1, updatedAt: "2026-12-27T08:00:00Z" },
      ],
    };
    const data = buildStartPageData(pack, state, DEFAULT_STUDY_SETTINGS, NOW);
    expect(data.walk?.workTitle).toBe("蜀道难");
    expect(data.walk?.unitLabel).toBe("噫吁嚱，危乎高哉！蜀道之…");
  });

  it("英语词表的位置用词条作标签", () => {
    const state = {
      ...createEmptyState(),
      walkPositions: [
        { workId: "chinese/bx1/u1/jing-ye-si", unitId: JYS_S1, updatedAt: "2026-12-26T09:00:00Z" },
        { workId: "english/yybx1/u1/words", unitId: WORDS_W1, updatedAt: "2026-12-27T09:00:00Z" },
      ],
    };
    const data = buildStartPageData(pack, state, DEFAULT_STUDY_SETTINGS, NOW);
    expect(data.walk?.workTitle).toBe("Unit 1 单词");
    expect(data.walk?.unitLabel).toBe("abandon");
  });

  it("位置指向的单元已消失时不显示上次推进到", () => {
    const state = {
      ...createEmptyState(),
      walkPositions: [
        { workId: "chinese/bx1/u1/jing-ye-si", unitId: "chinese/bx1/u1/jing-ye-si/gone", updatedAt: "2026-12-26T09:00:00Z" },
      ],
    };
    const data = buildStartPageData(pack, state, DEFAULT_STUDY_SETTINGS, NOW);
    expect(data.walk).toBeNull();
  });
});
