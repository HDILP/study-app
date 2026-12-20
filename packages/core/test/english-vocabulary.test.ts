import { describe, expect, it } from "vitest";
import {
  buildReviewQueue,
  convertAuthoringPack,
  createEmptyState,
  getUnitSchedule,
  importContentPack,
  recordReview,
} from "../src/index";

const NOW = "2026-01-01T00:00:00.000Z";
const S1 = "chinese/bx1/u1/shu-dao-nan/s1";
const S1_ANNOTATION = "chinese/bx1/u1/shu-dao-nan/s1.a1";
const S1_TRANSLATION = "chinese/bx1/u1/shu-dao-nan/s1.t";
const W1 = "english/yybx1/u1/w001";
const W2 = "english/yybx1/u1/w002";
const P1 = "english/yybx1/u1/p001";
const P2 = "english/yybx1/u1/p002";

function createEnglishPackObject(): any {
  return {
    schema: "study-app/pack@1",
    id: "english-vocab",
    name: "英语词表内容包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: {
      bx1: { subject: "chinese", name: "统编版必修上册" },
      yybx1: { subject: "english", name: "人教版必修一" },
    },
    units: {
      "bx1/u1": { name: "第一单元" },
      "yybx1/u1": { name: "Unit 1" },
    },
    works: [
      {
        id: "shu-dao-nan",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "蜀道难",
        author: "李白",
        kind: "poem",
        sentences: [
          {
            anchor: "s1",
            text: "噫吁嚱，危乎高哉！",
            annotations: [{ anchor: "s1.a1", term: "噫吁嚱", text: "惊叹声。" }],
            translation: "啊呀呀，多么高峻！",
          },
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
          { anchor: "w001", term: "abandon", phonetic: "/əˈbændən/", pos: "v.", meaning: "放弃；抛弃" },
          { anchor: "w002", term: "ability", pos: "n.", meaning: "能力；才能" },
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
        vocabulary: [
          { anchor: "p001", term: "take off", meaning: "起飞；脱下" },
          { anchor: "p002", term: "look after", meaning: "照顾" },
        ],
      },
    ],
  };
}

const pack = importContentPack(JSON.stringify(createEnglishPackObject()));

describe("英语单词与短语复习单元", () => {
  it("单词和短语各自是独立复习单元，提示是中文释义，答案是英文词条", () => {
    const state = createEmptyState();
    const queue = buildReviewQueue(pack, state, {
      now: NOW,
      scope: { unitKinds: ["word", "phrase"] },
    });

    expect(queue.mode).toBe("due");
    expect(queue.items).toEqual([
      {
        unitId: W1,
        anchor: "w001",
        cue: { kind: "meaning", meaning: "放弃；抛弃" },
        answer: "abandon",
      },
      {
        unitId: W2,
        anchor: "w002",
        cue: { kind: "meaning", meaning: "能力；才能" },
        answer: "ability",
      },
      {
        unitId: P1,
        anchor: "p001",
        cue: { kind: "meaning", meaning: "起飞；脱下" },
        answer: "take off",
      },
      {
        unitId: P2,
        anchor: "p002",
        cue: { kind: "meaning", meaning: "照顾" },
        answer: "look after",
      },
    ]);
  });

  it("单词与短语独立调度：复习一个单元不影响其他英文单元", () => {
    const state = createEmptyState();
    const reviewed = recordReview(pack, state, W1, "remember", NOW);

    expect(reviewed.reviews).toEqual([{ unitId: W1, reviewedAt: NOW, rating: "remember" }]);
    expect(getUnitSchedule(pack, reviewed, W1, { now: NOW })).toMatchObject({
      unitId: W1,
      isNew: false,
      reviewCount: 1,
    });
    expect(getUnitSchedule(pack, reviewed, W2, { now: NOW })).toMatchObject({
      unitId: W2,
      isNew: true,
      reviewCount: 0,
    });
    expect(getUnitSchedule(pack, reviewed, P1, { now: NOW })).toMatchObject({
      unitId: P1,
      isNew: true,
      reviewCount: 0,
    });

    // W1 在 10 分钟后才到期，其余英文单元仍是立即到期的新单元
    const dueAfter = buildReviewQueue(pack, reviewed, {
      now: NOW,
      scope: { unitKinds: ["word", "phrase"] },
    });
    expect(dueAfter.items.map((item) => item.unitId)).toEqual([W2, P1, P2]);
  });

  it("逐篇推进英语词表工作：每个词条以中文释义为提示，评分进入调度", () => {
    const state = createEmptyState();
    const wordsQueue = buildReviewQueue(pack, state, { workId: "english/yybx1/u1/words" });
    expect(wordsQueue.mode).toBe("sequential");
    expect(wordsQueue.work).toMatchObject({ id: "english/yybx1/u1/words", kind: "word-list" });
    expect(wordsQueue.items).toEqual([
      {
        unitId: W1,
        anchor: "w001",
        cue: { kind: "meaning", meaning: "放弃；抛弃" },
        answer: "abandon",
      },
      {
        unitId: W2,
        anchor: "w002",
        cue: { kind: "meaning", meaning: "能力；才能" },
        answer: "ability",
      },
    ]);

    const phrasesQueue = buildReviewQueue(pack, state, { workId: "english/yybx1/u1/phrases" });
    expect(phrasesQueue.work).toMatchObject({ id: "english/yybx1/u1/phrases", kind: "phrase-list" });
    expect(phrasesQueue.items).toEqual([
      {
        unitId: P1,
        anchor: "p001",
        cue: { kind: "meaning", meaning: "起飞；脱下" },
        answer: "take off",
      },
      {
        unitId: P2,
        anchor: "p002",
        cue: { kind: "meaning", meaning: "照顾" },
        answer: "look after",
      },
    ]);

    const first = wordsQueue.items[0]!;
    const afterWalk = recordReview(pack, state, first.unitId, "remember", NOW);
    expect(getUnitSchedule(pack, afterWalk, first.unitId, { now: NOW })).toMatchObject({
      unitId: W1,
      reviewCount: 1,
      isNew: false,
    });
  });

  it("复习范围可以只选单词、只选短语、两者都选或不过滤", () => {
    const state = createEmptyState();

    const wordsOnly = buildReviewQueue(pack, state, {
      now: NOW,
      scope: { unitKinds: ["word"] },
    });
    expect(wordsOnly.items.map((item) => item.unitId)).toEqual([W1, W2]);

    const phrasesOnly = buildReviewQueue(pack, state, {
      now: NOW,
      scope: { unitKinds: ["phrase"] },
    });
    expect(phrasesOnly.items.map((item) => item.unitId)).toEqual([P1, P2]);

    const both = buildReviewQueue(pack, state, {
      now: NOW,
      scope: { unitKinds: ["word", "phrase"] },
    });
    expect(both.items.map((item) => item.unitId)).toEqual([W1, W2, P1, P2]);

    const unrestricted = buildReviewQueue(pack, state, { now: NOW });
    expect(unrestricted.items.map((item) => item.unitId)).toEqual([
      S1,
      S1_ANNOTATION,
      S1_TRANSLATION,
      W1,
      W2,
      P1,
      P2,
    ]);
  });

  it("英语筛选不影响中文句子、注释、翻译单元的提示与调度", () => {
    const state = createEmptyState();
    const wordsOnly = buildReviewQueue(pack, state, {
      now: NOW,
      scope: { unitKinds: ["word"] },
    });
    expect(wordsOnly.items.map((item) => item.unitId)).toEqual([W1, W2]);

    const unrestricted = buildReviewQueue(pack, state, { now: NOW });
    const byUnit = new Map(unrestricted.items.map((item) => [item.unitId, item]));
    expect(byUnit.get(S1)).toEqual({
      unitId: S1,
      anchor: "s1",
      cue: { kind: "title-author", title: "蜀道难", author: "李白" },
      answer: "噫吁嚱，危乎高哉！",
    });
    expect(byUnit.get(S1_ANNOTATION)).toEqual({
      unitId: S1_ANNOTATION,
      anchor: "s1.a1",
      cue: { kind: "annotation-term", term: "噫吁嚱", sentence: "噫吁嚱，危乎高哉！" },
      answer: "惊叹声。",
    });
    expect(byUnit.get(S1_TRANSLATION)).toEqual({
      unitId: S1_TRANSLATION,
      anchor: "s1.t",
      cue: { kind: "sentence-text", text: "噫吁嚱，危乎高哉！" },
      answer: "啊呀呀，多么高峻！",
    });

    const afterWordReview = recordReview(pack, state, W1, "remember", NOW);
    expect(getUnitSchedule(pack, afterWordReview, S1, { now: NOW })).toEqual(
      getUnitSchedule(pack, state, S1, { now: NOW }),
    );
    expect(getUnitSchedule(pack, afterWordReview, S1_ANNOTATION, { now: NOW })).toEqual(
      getUnitSchedule(pack, state, S1_ANNOTATION, { now: NOW }),
    );
    expect(getUnitSchedule(pack, afterWordReview, S1_TRANSLATION, { now: NOW })).toEqual(
      getUnitSchedule(pack, state, S1_TRANSLATION, { now: NOW }),
    );
  });

  it("从创作格式 CSV 转换出的词表通过同一接缝进入复习队列", () => {
    const converted = convertAuthoringPack({
      "manifest.json": JSON.stringify({
        schema: "study-app/pack@1",
        id: "english-only",
        name: "英语词表包",
        version: "1.0.0",
        license: "CC0-1.0",
        books: { yybx1: { subject: "english", name: "人教版必修一" } },
        units: { "yybx1/u1": { name: "Unit 1" } },
      }),
      "english/yybx1-words.csv":
        "id,word,phonetic,pos,meaning\r\n" +
        "english/yybx1/u1/w001,abandon,/əˈbændən/,v.,放弃；抛弃\r\n",
      "english/yybx1-phrases.csv":
        "id,phrase,meaning\nenglish/yybx1/u1/p001,take off,起飞；脱下\n",
    });

    const queue = buildReviewQueue(converted, createEmptyState(), {
      now: NOW,
      scope: { unitKinds: ["phrase"] },
    });
    expect(queue.items).toEqual([
      {
        unitId: P1,
        anchor: "p001",
        cue: { kind: "meaning", meaning: "起飞；脱下" },
        answer: "take off",
      },
    ]);
  });
});
