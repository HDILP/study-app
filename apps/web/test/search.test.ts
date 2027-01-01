import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, listWorks } from "@study-app/core";
import { SearchPage } from "../src/SearchPage";
import { SequentialWalk } from "../src/SequentialWalk";
import { StartPage } from "../src/StartPage";
import { WorksPage } from "../src/WorksPage";
import { parseRoute, routeHref, routeScene } from "../src/route";
import {
  emptySearchMessage,
  filterSearchHitsByBook,
  findReviewItem,
  groupSearchHits,
  searchBookOptions,
  searchHitMeta,
  searchPack,
  type SearchHit,
} from "../src/search";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "search-test",
    name: "搜索测试包",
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
        sentences: [
          {
            anchor: "s1",
            text: "床前明月光，疑是地上霜。",
            translation: "明亮的月光洒在床前。",
            annotations: [{ anchor: "s1.a1", term: "疑", text: "好像。" }],
          },
          {
            anchor: "s2",
            text: "举头望明月，低头思故乡。",
            translation: "抬头看见天上的明月。",
          },
        ],
      },
      {
        id: "shu-dao-nan",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "蜀道难",
        author: "李白",
        kind: "poem",
        sentences: [{ anchor: "s1", text: "噫吁嚱，危乎高哉！", translation: "蜀道难以通行。" }],
      },
      {
        id: "words",
        subject: "english",
        book: "yybx1",
        unit: "u1",
        title: "Unit 1 单词",
        author: "人教版",
        kind: "word-list",
        sentences: [],
        vocabulary: [
          { anchor: "w001", term: "abandon", meaning: "放弃" },
          { anchor: "w002", term: "ability", meaning: "能力" },
        ],
      },
      {
        id: "phrases",
        subject: "english",
        book: "yybx1",
        unit: "u1",
        title: "Unit 1 短语",
        author: "人教版",
        kind: "phrase-list",
        sentences: [],
        vocabulary: [{ anchor: "p001", term: "look after", meaning: "照顾" }],
      },
    ],
  }),
);

const JING = "chinese/bx1/u1/jing-ye-si";
const JING_S1 = `${JING}/s1`;
const JING_S2 = `${JING}/s2`;
const JING_A1 = `${JING}/s1.a1`;
const WORD = "english/yybx1/u1/w001";
const PHRASE = "english/yybx1/u1/p001";

describe("搜索：范围与命中", () => {
  it("标题命中给出作品与首个复习单元", () => {
    const hits = searchPack(pack, "静夜");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      group: "title",
      workId: JING,
      unitId: JING_S1,
      text: "静夜思",
      context: "李白",
    });
    expect(searchHitMeta(hits[0]!)).toBe("统编版必修上册 · 第一单元");
  });

  it("句子、注释、单词、短语都能命中，英语不分大小写", () => {
    expect(searchPack(pack, "故乡").map((hit) => [hit.group, hit.unitId])).toEqual([
      ["sentence", JING_S2],
    ]);
    const notes = searchPack(pack, "好像");
    expect(notes.map((hit) => [hit.group, hit.unitId])).toEqual([["annotation", JING_A1]]);
    expect(searchPack(pack, "疑").some((hit) => hit.group === "annotation")).toBe(true);
    expect(searchPack(pack, "ABANDON").map((hit) => [hit.group, hit.unitId])).toEqual([
      ["word", WORD],
    ]);
    const phrases = searchPack(pack, "照顾");
    expect(phrases.map((hit) => [hit.group, hit.unitId])).toEqual([["phrase", PHRASE]]);
  });

  it("译文与错字不在范围内", () => {
    expect(searchPack(pack, "明亮")).toEqual([]);
    expect(searchPack(pack, "霜").every((hit) => hit.group !== "character-error")).toBe(true);
  });

});

describe("搜索：分组、筛选与空态", () => {
  it("按类型固定顺序分组，空组不出现", () => {
    const synthetic: SearchHit[] = [
      {
        group: "phrase",
        workId: "w",
        workTitle: "词",
        book: "b",
        bookName: "书",
        unitName: "单",
        unitId: "u4",
        text: "look after",
        context: "照顾",
      },
      {
        group: "title",
        workId: "w",
        workTitle: "词",
        book: "b",
        bookName: "书",
        unitName: "单",
        unitId: "u0",
        text: "词",
        context: null,
      },
      {
        group: "sentence",
        workId: "w",
        workTitle: "词",
        book: "b",
        bookName: "书",
        unitName: "单",
        unitId: "u1",
        text: "句子",
        context: null,
      },
    ];
    const groups = groupSearchHits(synthetic);
    expect(groups.map((group) => [group.kind, group.label])).toEqual([
      ["title", "标题"],
      ["sentence", "句子"],
      ["phrase", "短语"],
    ]);
  });

  it("可按教材筛选，并列出内容包里的教材", () => {
    const hits = searchPack(pack, "Unit");
    expect(hits.length).toBe(2);
    expect(filterSearchHitsByBook(hits, "yybx1")).toHaveLength(2);
    expect(filterSearchHitsByBook(hits, "bx1")).toHaveLength(0);
    expect(filterSearchHitsByBook(hits, "")).toHaveLength(2);
    expect(searchBookOptions(pack)).toEqual([
      { book: "bx1", name: "统编版必修上册" },
      { book: "yybx1", name: "人教版必修一" },
    ]);
  });

  it("无结果只给一句实情，未输入时不占位", () => {
    expect(emptySearchMessage("   ", false)).toBeNull();
    expect(emptySearchMessage("xyz", false)).toBe("没有找到「xyz」。");
    expect(emptySearchMessage("xyz", true)).toBe("当前教材里没有找到「xyz」。");
  });

  it("非标题结果保留教材、单元与作品三个消歧义标签", () => {
    const [hit] = searchPack(pack, "故乡");
    expect(hit && searchHitMeta(hit)).toBe("统编版必修上册 · 第一单元 · 静夜思");
  });
});

describe("搜索：直接复习的条目与路由", () => {
  it("单个复习单元能取出与逐篇推进同口径的回顾条目", () => {
    const state = createEmptyState();
    const item = findReviewItem(pack, state, JING_S2);
    expect(item?.unitId).toBe(JING_S2);
    expect(item?.answer).toBe("举头望明月，低头思故乡。");
    expect(findReviewItem(pack, state, "不存在")).toBeNull();
  });

  it("搜索路由与带定位单元的逐篇推进路由能往返", () => {
    expect(parseRoute("#/search")).toEqual({ kind: "search" });
    expect(routeHref({ kind: "search" })).toBe("#/search");
    expect(routeScene({ kind: "search" })).toBe("search");

    const route = { kind: "walk" as const, workId: JING, locateUnitId: JING_S2 };
    const href = routeHref(route);
    expect(href).toBe(
      `#/walk/${encodeURIComponent(JING)}?unit=${encodeURIComponent(JING_S2)}`,
    );
    expect(parseRoute(href)).toEqual(route);
    expect(parseRoute("#/walk/%E0%A4%A?unit=x")).toEqual({ kind: "start" });
    expect(parseRoute(`#/walk/${encodeURIComponent(JING)}?unit=%E0%A4%A`)).toEqual({
      kind: "walk",
      workId: JING,
    });
  });
});

describe("搜索：入口与定位展示", () => {
  it("起始页与作品列表都有搜索入口，搜索页本身没有复习记录或进度统计", () => {
    const startMarkup = renderToStaticMarkup(
      createElement(StartPage, {
        pack,
        data: {
          packName: pack.name,
          packVersion: pack.version,
          dueCount: 0,
          walk: null,
          errorCount: 0,
          plan: { total: 0, covered: 0, remaining: 0, daysLeft: null, perDay: null, overdue: false },
        },
      }),
    );
    expect(startMarkup).toContain('href="#/search"');
    expect(startMarkup).toContain(">搜索<");

    const worksMarkup = renderToStaticMarkup(
      createElement(WorksPage, {
        pack,
        state: createEmptyState(),
        works: listWorks(pack),
        onOpenWork: () => {},
      }),
    );
    expect(worksMarkup).toContain('href="#/search"');

    const searchMarkup = renderToStaticMarkup(
      createElement(SearchPage, {
        pack,
        state: createEmptyState(),
        errorMarkingEnabled: true,
        examDate: null,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onView: () => {},
      }),
    );
    expect(searchMarkup).toContain('aria-label="搜索内容"');
    expect(searchMarkup).not.toContain("没有找到");
  });

  it("从搜索定位进入逐篇推进时展示命中的复习单元", () => {
    const markup = renderToStaticMarkup(
      createElement(SequentialWalk, {
        pack,
        state: createEmptyState(),
        workId: JING,
        locateUnitId: JING_S2,
        errorMarkingEnabled: true,
        examDate: null,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onShowUnit: () => {},
        onExit: () => {},
      }),
    );
    expect(markup).toContain("第 4 个 / 共 5 个");
    expect(markup).toContain("床前明月光，疑是地上霜。");
  });
});
