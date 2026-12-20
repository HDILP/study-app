import { describe, expect, it } from "vitest";
import {
  createEmptyState,
  importContentPack,
  recordReview,
} from "@study-app/core";
import { toggleCharacterError } from "../src/characterErrors.ts";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "minimal",
    name: "最小内容包",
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
const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const T0 = "2026-01-01T00:00:00.000Z";
const T1 = "2026-01-02T00:00:00.000Z";

describe("错字标记切换", () => {
  it("点击未标记的字会标记，再次点击同一字会取消，复习记录保持不变", () => {
    const reviewed = recordReview(pack, createEmptyState(), S1, "wrong", T0);

    const marked = toggleCharacterError(pack, reviewed, S1, 2, T1);
    expect(marked.characterErrors).toEqual([
      { sentenceUnitId: S1, charIndex: 2, char: "明", markedAt: T1 },
    ]);
    expect(marked.reviews).toEqual(reviewed.reviews);

    const unmarked = toggleCharacterError(pack, marked, S1, 2, T1);
    expect(unmarked.characterErrors).toEqual([]);
    expect(unmarked.reviews).toEqual(reviewed.reviews);
    expect(reviewed.characterErrors).toBeUndefined();
  });

  it("连续切换两次回到原标记集合", () => {
    const reviewed = recordReview(pack, createEmptyState(), S1, "wrong", T0);
    const once = toggleCharacterError(pack, reviewed, S1, 4, T1);
    const twice = toggleCharacterError(pack, once, S1, 4, T1);

    expect(twice.characterErrors).toEqual([]);
    expect(twice).not.toEqual(once);
  });
});
