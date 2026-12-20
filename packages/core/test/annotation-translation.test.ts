import { describe, expect, it } from "vitest";
import {
  buildReviewQueue,
  createEmptyState,
  getUnitSchedule,
  importContentPack,
  recordReview,
} from "../src/index";

function createPackJson(): string {
  return JSON.stringify({
    schema: "study-app/pack@1",
    id: "annotation-translation",
    name: "注释与翻译内容包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: { bx1: { subject: "chinese", name: "统编版必修上册" } },
    units: { "bx1/u1": { name: "第一单元" } },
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
            annotations: [
              { anchor: "s1.a1", term: "噫吁嚱", text: "惊叹声。" },
              { anchor: "s1.a2", term: "危", text: "高。" },
            ],
            translation: "啊呀呀，多么高峻！",
          },
          {
            anchor: "s2",
            text: "蜀道之难，难于上青天。",
            annotations: [{ anchor: "s2.a1", term: "难于", text: "比……还难。" }],
          },
        ],
      },
    ],
  });
}

const pack = importContentPack(createPackJson());
const WORK_ID = "chinese/bx1/u1/shu-dao-nan";
const S1 = `${WORK_ID}/s1`;
const S1_A1 = `${WORK_ID}/s1.a1`;
const S1_A2 = `${WORK_ID}/s1.a2`;
const S1_T = `${WORK_ID}/s1.t`;
const S2 = `${WORK_ID}/s2`;
const S2_A1 = `${WORK_ID}/s2.a1`;
const T0 = "2026-01-01T00:00:00.000Z";

function at(seconds: number): string {
  return new Date(Date.parse(T0) + seconds * 1000).toISOString();
}

describe("注释与翻译复习单元", () => {
  it("逐篇推进：同一句的多条注释各自是独立复习单元，提示被注释字词、答案是释义并关联所属句子", () => {
    const state = createEmptyState();
    const queue = buildReviewQueue(pack, state, { workId: WORK_ID });

    expect(queue.items.map((item) => item.unitId)).toEqual([
      S1,
      S1_A1,
      S1_A2,
      S1_T,
      S2,
      S2_A1,
    ]);

    expect(queue.items[1]).toEqual({
      unitId: S1_A1,
      anchor: "s1.a1",
      cue: { kind: "annotation-term", term: "噫吁嚱", sentence: "噫吁嚱，危乎高哉！" },
      answer: "惊叹声。",
    });
    expect(queue.items[2]).toEqual({
      unitId: S1_A2,
      anchor: "s1.a2",
      cue: { kind: "annotation-term", term: "危", sentence: "噫吁嚱，危乎高哉！" },
      answer: "高。",
    });
    expect(queue.items[5]).toEqual({
      unitId: S2_A1,
      anchor: "s2.a1",
      cue: { kind: "annotation-term", term: "难于", sentence: "蜀道之难，难于上青天。" },
      answer: "比……还难。",
    });
  });

  it("逐篇推进：有译文的句子产出独立翻译单元，提示原句、答案是译文，并关联所属句子", () => {
    const state = createEmptyState();
    const queue = buildReviewQueue(pack, state, { workId: WORK_ID });

    expect(queue.items[3]).toEqual({
      unitId: S1_T,
      anchor: "s1.t",
      cue: { kind: "sentence-text", text: "噫吁嚱，危乎高哉！" },
      answer: "啊呀呀，多么高峻！",
    });
    expect(queue.items.map((item) => item.unitId)).not.toContain(`${WORK_ID}/s2.t`);
    expect(queue.items[4]).toEqual({
      unitId: S2,
      anchor: "s2",
      cue: { kind: "previous-sentence", text: "噫吁嚱，危乎高哉！" },
      answer: "蜀道之难，难于上青天。",
    });
  });

  it("翻译可作为句子的提示参与轮换：既有复习次数为正的 3 的倍数时用译文提示原句", () => {
    let state = createEmptyState();
    const cueFor = (current: typeof state, unitId: string) =>
      buildReviewQueue(pack, current, { workId: WORK_ID }).items.find(
        (item) => item.unitId === unitId,
      )!.cue;

    expect(cueFor(state, S1)).toEqual({
      kind: "title-author",
      title: "蜀道难",
      author: "李白",
    });

    state = recordReview(pack, state, S1, "remember", at(1));
    state = recordReview(pack, state, S1, "remember", at(2));
    expect(cueFor(state, S1).kind).toBe("title-author");

    state = recordReview(pack, state, S1, "remember", at(3));
    expect(cueFor(state, S1)).toEqual({
      kind: "translation",
      text: "啊呀呀，多么高峻！",
    });
    const rotated = buildReviewQueue(pack, state, { workId: WORK_ID }).items.find(
      (item) => item.unitId === S1,
    )!;
    expect(rotated.answer).toBe("噫吁嚱，危乎高哉！");

    state = recordReview(pack, state, S1, "remember", at(4));
    expect(cueFor(state, S1).kind).toBe("title-author");

    state = recordReview(pack, state, S1, "remember", at(5));
    state = recordReview(pack, state, S1, "remember", at(6));
    expect(cueFor(state, S1)).toEqual({
      kind: "translation",
      text: "啊呀呀，多么高峻！",
    });
  });

  it("没有译文的句子不参与翻译提示轮换；注释的复习次数不影响句子提示", () => {
    let state = createEmptyState();
    state = recordReview(pack, state, S2, "remember", at(1));
    state = recordReview(pack, state, S2, "remember", at(2));
    state = recordReview(pack, state, S2, "remember", at(3));
    // 给没有译文的句子也写入 3 次复习：仍应使用上一句提示
    const s2Item = buildReviewQueue(pack, state, { workId: WORK_ID }).items.find(
      (item) => item.unitId === S2,
    )!;
    expect(s2Item.cue).toEqual({
      kind: "previous-sentence",
      text: "噫吁嚱，危乎高哉！",
    });

    let annotationState = createEmptyState();
    annotationState = recordReview(pack, annotationState, S1_A1, "remember", at(1));
    annotationState = recordReview(pack, annotationState, S1_A1, "remember", at(2));
    annotationState = recordReview(pack, annotationState, S1_A1, "remember", at(3));
    const s1Item = buildReviewQueue(pack, annotationState, {
      workId: WORK_ID,
    }).items.find((item) => item.unitId === S1)!;
    expect(s1Item.cue).toEqual({
      kind: "title-author",
      title: "蜀道难",
      author: "李白",
    });
  });

  it("注释与翻译进入到期队列，并可独立评分、更新调度而不影响其他单元", () => {
    const state = createEmptyState();
    const due = buildReviewQueue(pack, state, { now: T0 });

    expect(due.items.map((item) => item.unitId)).toEqual([
      S1,
      S1_A1,
      S1_A2,
      S1_T,
      S2,
      S2_A1,
    ]);
    expect(due.items[1]).toEqual({
      unitId: S1_A1,
      anchor: "s1.a1",
      cue: { kind: "annotation-term", term: "噫吁嚱", sentence: "噫吁嚱，危乎高哉！" },
      answer: "惊叹声。",
    });
    expect(due.items[3]).toEqual({
      unitId: S1_T,
      anchor: "s1.t",
      cue: { kind: "sentence-text", text: "噫吁嚱，危乎高哉！" },
      answer: "啊呀呀，多么高峻！",
    });

    const onlyAnnotationsAndTranslations = buildReviewQueue(pack, state, {
      now: T0,
      scope: { unitKinds: ["annotation", "translation"] },
    });
    expect(onlyAnnotationsAndTranslations.items.map((item) => item.unitId)).toEqual([
      S1_A1,
      S1_A2,
      S1_T,
      S2_A1,
    ]);

    const afterAnnotation = recordReview(pack, state, S1_A1, "remember", T0);
    expect(afterAnnotation.reviews).toEqual([
      { unitId: S1_A1, reviewedAt: T0, rating: "remember" },
    ]);
    expect(getUnitSchedule(pack, afterAnnotation, S1_A1, { now: T0 })).toMatchObject({
      unitId: S1_A1,
      lastReviewedAt: T0,
      reviewCount: 1,
      isNew: false,
    });
    expect(getUnitSchedule(pack, afterAnnotation, S1_T, { now: T0 })).toMatchObject({
      unitId: S1_T,
      lastReviewedAt: null,
      reviewCount: 0,
      isNew: true,
    });

    const afterTranslation = recordReview(
      pack,
      afterAnnotation,
      S1_T,
      "forgot",
      T0,
    );
    expect(afterTranslation.reviews.map((record) => record.unitId)).toEqual([
      S1_A1,
      S1_T,
    ]);
    const translationSchedule = getUnitSchedule(pack, afterTranslation, S1_T, {
      now: T0,
    });
    expect(translationSchedule).toMatchObject({
      unitId: S1_T,
      lastReviewedAt: T0,
      reviewCount: 1,
      isNew: false,
    });
    expect(getUnitSchedule(pack, afterTranslation, S1_A1, { now: T0 })).toEqual(
      getUnitSchedule(pack, afterAnnotation, S1_A1, { now: T0 }),
    );

    const notDueYet = buildReviewQueue(pack, afterTranslation, { now: T0 });
    expect(notDueYet.items.map((item) => item.unitId)).toEqual([
      S1,
      S1_A2,
      S2,
      S2_A1,
    ]);

    const annotationDueAt = getUnitSchedule(pack, afterTranslation, S1_A1, {
      now: T0,
    })!.dueAt;
    const translationDueAt = getUnitSchedule(pack, afterTranslation, S1_T, {
      now: T0,
    })!.dueAt;
    const bothDueAt = new Date(
      Math.max(Date.parse(annotationDueAt), Date.parse(translationDueAt)),
    ).toISOString();
    const dueAgain = buildReviewQueue(pack, afterTranslation, { now: bothDueAt });
    expect(dueAgain.backlog).toBe(2);
    // 同一 UTC 日内已复习过的注释与翻译不再补位，其余单元仍在队列
    expect(dueAgain.items.map((item) => item.unitId)).toEqual([
      S1,
      S1_A2,
      S2,
      S2_A1,
    ]);

    const nextDay = buildReviewQueue(pack, afterTranslation, {
      now: new Date(Date.parse(T0) + 24 * 60 * 60 * 1000).toISOString(),
    });
    expect(nextDay.backlog).toBe(2);
    expect(nextDay.items.map((item) => item.unitId)).toEqual([
      S1_A1,
      S1_T,
      S1,
      S1_A2,
      S2,
      S2_A1,
    ]);
  });
});
