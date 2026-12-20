import { describe, expect, it } from "vitest";
import {
  ReviewError,
  buildReviewQueue,
  characterErrorUnitId,
  createEmptyState,
  enumerateErrorUnits,
  getUnitSchedule,
  importContentPack,
  listSchedules,
  recordCharacterErrors,
  recordReview,
  removeCharacterErrors,
} from "../src/index";
import { createPackJson } from "./fixtures";

const pack = importContentPack(createPackJson());
const WORK_ID = "chinese/bx1/u1/jing-ye-si";
const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const S2 = "chinese/bx1/u1/jing-ye-si/s2";
const S1_TEXT = "床前明月光，疑是地上霜。";
const T0 = "2026-01-01T00:00:00.000Z";
const T1 = "2026-01-02T00:00:00.000Z";

function packWithAnnotation() {
  return importContentPack(
    JSON.stringify({
      schema: "study-app/pack@1",
      id: "annotated",
      name: "带注释的内容包",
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
              annotations: [{ anchor: "s1.a1", term: "噫吁嚱", text: "惊叹声。" }],
              translation: "啊呀呀，多么高峻！",
            },
          ],
        },
      ],
    }),
  );
}

describe("错字标记", () => {
  it("在句子上标记错字：字符取自句子文本，保留已有复习记录且不修改原状态", () => {
    const initialState = recordReview(pack, createEmptyState(), S2, "remember", T0);

    const next = recordCharacterErrors(pack, initialState, S1, [2, 4, 10], T1);

    expect(characterErrorUnitId(S1, 2)).toBe(`${S1}.e2`);
    expect(next.characterErrors).toEqual([
      { sentenceUnitId: S1, charIndex: 2, char: "明", markedAt: T1 },
      { sentenceUnitId: S1, charIndex: 4, char: "光", markedAt: T1 },
      { sentenceUnitId: S1, charIndex: 10, char: "霜", markedAt: T1 },
    ]);
    expect(next.reviews).toEqual(initialState.reviews);
    expect(next.schema).toBe("study-app/state@1");
    expect(initialState.characterErrors).toBeUndefined();
    expect(initialState.reviews).toHaveLength(1);
  });

  it("按 Array.from 切分下标，能标记代理对字符", () => {
    const emojiPack = importContentPack(createPackJson([{ anchor: "s1", text: "a😀b" }]));
    const unitId = "chinese/bx1/u1/jing-ye-si/s1";

    const next = recordCharacterErrors(emojiPack, createEmptyState(), unitId, [1], T0);

    expect(next.characterErrors).toEqual([
      { sentenceUnitId: unitId, charIndex: 1, char: "😀", markedAt: T0 },
    ]);
  });

  it("重复标记幂等，保留最早的标记时间；空数组返回等值状态", () => {
    const once = recordCharacterErrors(pack, createEmptyState(), S1, [2], T0);
    const twice = recordCharacterErrors(pack, once, S1, [2], T1);
    expect(twice).toEqual(once);
    expect(twice.characterErrors).toEqual([
      { sentenceUnitId: S1, charIndex: 2, char: "明", markedAt: T0 },
    ]);

    const mixed = recordCharacterErrors(pack, once, S1, [2, 4], T1);
    expect(mixed.characterErrors).toEqual([
      { sentenceUnitId: S1, charIndex: 2, char: "明", markedAt: T0 },
      { sentenceUnitId: S1, charIndex: 4, char: "光", markedAt: T1 },
    ]);

    const empty = createEmptyState();
    expect(recordCharacterErrors(pack, empty, S1, [], T0)).toEqual(empty);
    expect(recordCharacterErrors(pack, once, S1, [], T1)).toEqual(once);
  });

  it("校验句子存在、单元类型是句子、下标合法与时间有效", () => {
    const state = createEmptyState();
    expect(() => recordCharacterErrors(pack, state, "chinese/bx1/u1/missing/s1", [0], T0)).toThrow(ReviewError);
    expect(() => recordCharacterErrors(pack, state, "not-a-unit", [], T0)).toThrow(ReviewError);

    const annotated = packWithAnnotation();
    const annotationUnitId = "chinese/bx1/u1/shu-dao-nan/s1.a1";
    const translationUnitId = "chinese/bx1/u1/shu-dao-nan/s1.t";
    expect(() => recordCharacterErrors(annotated, state, annotationUnitId, [0], T0)).toThrow(ReviewError);
    expect(() => recordCharacterErrors(annotated, state, translationUnitId, [0], T0)).toThrow(ReviewError);

    expect(() => recordCharacterErrors(pack, state, S1, [-1], T0)).toThrow(ReviewError);
    expect(() => recordCharacterErrors(pack, state, S1, [12], T0)).toThrow(ReviewError);
    expect(() => recordCharacterErrors(pack, state, S1, [1.5], T0)).toThrow(ReviewError);
    expect(() => recordCharacterErrors(pack, state, S1, [0], "not-a-date")).toThrow(ReviewError);
  });

  it("错字单元进入到期队列，cue/answer/charIndex 正确，并能被 recordReview 调度", () => {
    const state = recordCharacterErrors(pack, createEmptyState(), S1, [2], T0);
    const errorUnitId = characterErrorUnitId(S1, 2);

    expect(enumerateErrorUnits(pack, state).map((unit) => unit.unitId)).toEqual([errorUnitId]);
    expect(getUnitSchedule(pack, state, errorUnitId, { now: T0 })).toEqual({
      unitId: errorUnitId,
      dueAt: T0,
      lastReviewedAt: null,
      reviewCount: 0,
      isNew: true,
    });
    expect(listSchedules(pack, state, { now: T0 }).map((schedule) => schedule.unitId)).toEqual([
      S1,
      S2,
      errorUnitId,
    ]);

    const queue = buildReviewQueue(pack, state, {
      now: T0,
      scope: { unitKinds: ["character-error"] },
    });
    expect(queue.items).toEqual([
      {
        unitId: errorUnitId,
        anchor: "s1.e2",
        cue: { kind: "character-error-context", sentence: S1_TEXT, charIndex: 2 },
        answer: "明",
        charIndex: 2,
      },
    ]);

    const after = recordReview(pack, state, errorUnitId, "wrong", T0);
    expect(after.characterErrors).toEqual(state.characterErrors);
    expect(getUnitSchedule(pack, after, errorUnitId, { now: T0 })).toMatchObject({
      unitId: errorUnitId,
      lastReviewedAt: T0,
      reviewCount: 1,
      isNew: false,
    });

    const dueAgain = buildReviewQueue(pack, after, {
      now: T0,
      scope: { unitKinds: ["character-error"] },
    });
    expect(dueAgain.items.map((item) => item.unitId)).not.toContain(errorUnitId);
  });

  it("答错整句本身不会自动产生错字（关闭错字标记时的核心行为）", () => {
    const afterWrong = recordReview(pack, createEmptyState(), S1, "wrong", T0);

    expect(afterWrong.reviews).toEqual([{ unitId: S1, reviewedAt: T0, rating: "wrong" }]);
    expect(afterWrong.characterErrors).toBeUndefined();
    expect(enumerateErrorUnits(pack, afterWrong)).toEqual([]);
    const queue = buildReviewQueue(pack, afterWrong, { now: T0, scope: { unitKinds: ["character-error"] } });
    expect(queue.items).toEqual([]);
  });

  it("取消错字标记可幂等移除并保留其他错字与复习记录", () => {
    const reviewed = recordReview(pack, createEmptyState(), S2, "remember", T0);
    const marked = recordCharacterErrors(pack, reviewed, S1, [2, 4], T1);
    const errorUnitId = characterErrorUnitId(S1, 2);

    const removed = removeCharacterErrors(pack, marked, S1, [2]);

    expect(removed.characterErrors).toEqual([
      { sentenceUnitId: S1, charIndex: 4, char: "光", markedAt: T1 },
    ]);
    expect(removed.reviews).toEqual(reviewed.reviews);
    expect(marked.characterErrors).toHaveLength(2);
    expect(removeCharacterErrors(pack, removed, S1, [2])).toEqual(removed);
    expect(removeCharacterErrors(pack, marked, S1, [2, 4]).characterErrors).toEqual([]);
    expect(() => removeCharacterErrors(pack, marked, "missing", [0])).toThrow(ReviewError);
    expect(() => removeCharacterErrors(pack, marked, S1, [12])).toThrow(ReviewError);
    expect(getUnitSchedule(pack, removed, errorUnitId, { now: T0 })).toBeUndefined();
  });

  it("逐篇推进的句子条目也能作为错字标记目标", () => {
    const walk = buildReviewQueue(pack, createEmptyState(), { workId: WORK_ID });
    const item = walk.items.find((entry) => entry.unitId === S1)!;
    const state = recordCharacterErrors(pack, createEmptyState(), item.unitId, [0], T0);

    expect(enumerateErrorUnits(pack, state)).toEqual([
      expect.objectContaining({
        unitId: `${S1}.e0`,
        kind: "character-error",
        anchor: "s1.e0",
        error: { sentenceUnitId: S1, charIndex: 0, char: "床", markedAt: T0 },
      }),
    ]);
  });
});
