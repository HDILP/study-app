import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, listWorks } from "@study-app/core";
import { SequentialWalk } from "../src/SequentialWalk";
import { recordWalkPosition } from "../src/walkPosition";
import { buildWorkCards } from "../src/worksView";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "works-view",
    name: "作品列表测试包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: {
      bx1: { subject: "chinese", name: "统编版必修上册" },
      yybx1: { subject: "english", name: "人教版必修一" },
    },
    units: { "bx1/u1": { name: "第一单元" }, "yybx1/u1": { name: "Unit 1" } },
    works: [
      {
        id: "duan-ge",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "短歌行",
        author: "曹操",
        kind: "poem",
        sentences: [{ anchor: "s1", text: "对酒当歌，人生几何！" }],
      },
      {
        id: "shu-dao-nan",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "蜀道难",
        author: "李白",
        kind: "poem",
        sentences: [
          { anchor: "s1", text: "噫吁嚱，危乎高哉！" },
          { anchor: "s2", text: "蜀道之难，难于上青天。" },
          { anchor: "s3", text: "蚕丛及鱼凫，开国何茫然！" },
          { anchor: "s4", text: "尔来四万八千岁，不与秦塞通人烟。" },
        ],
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
          { anchor: "w001", term: "abandon", meaning: "放弃" },
          { anchor: "w002", term: "ability", meaning: "能力" },
          { anchor: "w003", term: "able", meaning: "能够的" },
          { anchor: "w004", term: "abnormal", meaning: "反常的" },
          { anchor: "w005", term: "aboard", meaning: "在船上" },
          { anchor: "w006", term: "abolish", meaning: "废除" },
        ],
      },
    ],
  }),
);

const works = listWorks(pack);
const SHU = "chinese/bx1/u1/shu-dao-nan";
const SHU_S2 = "chinese/bx1/u1/shu-dao-nan/s2";
const SHU_S4 = "chinese/bx1/u1/shu-dao-nan/s4";
const WORDS = "english/yybx1/u1/words";

function card(cards: ReturnType<typeof buildWorkCards>, id: string) {
  const found = cards.find((c) => c.work.id === id);
  if (!found) throw new Error("missing card " + id);
  return found;
}

describe("作品列表卡片", () => {
  it("中文作品预览前 3 句，英语词表预览前 5 个词条", () => {
    const cards = buildWorkCards(pack, createEmptyState(), works);
    const shu = card(cards, SHU);
    expect(shu.isVocabulary).toBe(false);
    expect(shu.sentences).toEqual([
      "噫吁嚱，危乎高哉！",
      "蜀道之难，难于上青天。",
      "蚕丛及鱼凫，开国何茫然！",
    ]);
    expect(shu.entries).toEqual([]);

    const words = card(cards, WORDS);
    expect(words.isVocabulary).toBe(true);
    expect(words.entries.map((entry) => entry.term)).toEqual([
      "abandon",
      "ability",
      "able",
      "abnormal",
      "aboard",
    ]);
    expect(words.sentences).toEqual([]);
  });

  it("没有位置时不标注、从第一个单元开始", () => {
    const cards = buildWorkCards(pack, createEmptyState(), works);
    const shu = card(cards, SHU);
    expect(shu.positionLabel).toBeNull();
    expect(shu.startIndex).toBe(0);
  });

  it("标注上次推进到的单元，并从该单元原地开始", () => {
    const state = recordWalkPosition(createEmptyState(), SHU, SHU_S2);
    const shu = card(buildWorkCards(pack, state, works), SHU);
    expect(shu.positionLabel).toBe("蜀道之难，难于上青天。");
    expect(shu.startIndex).toBe(1);
    // 其他作品不受影响
    expect(card(buildWorkCards(pack, state, works), WORDS).positionLabel).toBeNull();
  });

  it("位置指向的单元消失时退到仍存在的最新一条", () => {
    const state = {
      ...createEmptyState(),
      walkPositions: [
        { workId: SHU, unitId: SHU_S4, updatedAt: "2026-12-30T09:00:00.000Z" },
        { workId: SHU, unitId: "chinese/bx1/u1/shu-dao-nan/s9", updatedAt: "2026-12-31T09:00:00.000Z" },
      ],
    };
    const shu = card(buildWorkCards(pack, state, works), SHU);
    expect(shu.startIndex).toBe(3);
    expect(shu.positionLabel).toBe("尔来四万八千岁，不与秦塞通人烟。".slice(0, 12) + "…");
  });

  it("逐篇推进页从上次停留的复习单元原地开始", () => {
    const state = recordWalkPosition(createEmptyState(), SHU, SHU_S2);
    const html = renderToStaticMarkup(
      createElement(SequentialWalk, {
        pack,
        state,
        workId: SHU,
        errorMarkingEnabled: false,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onShowUnit: () => {},
        onExit: () => {},
      }),
    );
    expect(html).toContain("第 2 个 / 共 4 个");
    expect(html).toContain("上一句");
  });

  it("位置全部失效时从第一个单元开始且不标注", () => {
    const state = recordWalkPosition(
      createEmptyState(),
      SHU,
      "chinese/bx1/u1/shu-dao-nan/s9",
    );
    const fallen = card(buildWorkCards(pack, state, works), SHU);
    expect(fallen.startIndex).toBe(0);
    expect(fallen.positionLabel).toBeNull();
  });
});
