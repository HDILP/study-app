import { describe, expect, it } from "vitest";
import { createEmptyState, importContentPack, recordReview } from "@study-app/core";
import { nextReviewLabel } from "../src/nextReview";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "next-review",
    name: "下次复习测试包",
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

describe("下次复习时间文案", () => {
  it("评分后按调度器到期时间格式化为本地日期时间", () => {
    const state = recordReview(pack, createEmptyState(), S1, "remember", T0);
    const label = nextReviewLabel(pack, state, S1, null, new Date(T0));
    expect(label).toMatch(/^下次复习：\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/);
  });

  it("未知单元返回 null", () => {
    expect(nextReviewLabel(pack, createEmptyState(), "chinese/bx1/u1/jing-ye-si/s9", null)).toBeNull();
  });
});
