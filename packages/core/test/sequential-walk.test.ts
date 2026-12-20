import { describe, expect, it } from "vitest";
import { buildReviewQueue, createEmptyState, importContentPack, recordReview } from "../src/index";
import { createPackJson } from "./fixtures";

const packJson = createPackJson();
const WORK_ID = "chinese/bx1/u1/jing-ye-si";

describe("逐篇推进", () => {
  it("导入运行时 JSON 内容包并按作品列出句子", () => {
    const pack = importContentPack(packJson);
    const queue = buildReviewQueue(pack, createEmptyState(), { workId: WORK_ID });

    expect(queue.work).toMatchObject({
      id: WORK_ID,
      title: "静夜思",
      author: "李白",
      bookName: "统编版必修上册",
      unitName: "第一单元",
    });
    expect(queue.work.sentences).toEqual([
      "床前明月光，疑是地上霜。",
      "举头望明月，低头思故乡。",
    ]);
  });

  it("逐篇推进从第一句开始：首句提示标题和作者，其余句提示上一句原文", () => {
    const pack = importContentPack(packJson);
    const state = createEmptyState();

    const queue = buildReviewQueue(pack, state, { workId: WORK_ID });

    expect(queue.work.title).toBe("静夜思");
    expect(queue.items).toHaveLength(2);
    expect(queue.items[0]).toEqual({
      unitId: "chinese/bx1/u1/jing-ye-si/s1",
      anchor: "s1",
      cue: { kind: "title-author", title: "静夜思", author: "李白" },
      answer: "床前明月光，疑是地上霜。",
    });
    expect(queue.items[1]).toEqual({
      unitId: "chinese/bx1/u1/jing-ye-si/s2",
      anchor: "s2",
      cue: { kind: "previous-sentence", text: "床前明月光，疑是地上霜。" },
      answer: "举头望明月，低头思故乡。",
    });
  });

  it("选“记得”和“不记得”都写入复习记录，记录包含复习单元 id、时间戳和评分", () => {
    const pack = importContentPack(packJson);
    const state = createEmptyState();
    const unitId = "chinese/bx1/u1/jing-ye-si/s1";

    const afterRemember = recordReview(
      pack,
      state,
      unitId,
      "remember",
      "2026-12-20T03:00:00.000Z",
    );
    expect(state.reviews).toEqual([]);
    expect(afterRemember.reviews).toEqual([
      { unitId, reviewedAt: "2026-12-20T03:00:00.000Z", rating: "remember" },
    ]);

    const afterForgot = recordReview(
      pack,
      afterRemember,
      unitId,
      "forgot",
      "2026-12-20T03:00:30.000Z",
    );
    expect(afterForgot.reviews).toEqual([
      { unitId, reviewedAt: "2026-12-20T03:00:00.000Z", rating: "remember" },
      { unitId, reviewedAt: "2026-12-20T03:00:30.000Z", rating: "forgot" },
    ]);
    expect(afterRemember.reviews).toHaveLength(1);
  });
});
