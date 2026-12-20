import { describe, expect, it } from "vitest";
import { buildReviewQueue, createEmptyState, importContentPack, listWorks, recordReview } from "../src/index";

const packJson = JSON.stringify({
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
      sentences: [
        { anchor: "s1", text: "床前明月光，疑是地上霜。" },
        { anchor: "s2", text: "举头望明月，低头思故乡。" },
      ],
    },
  ],
});

describe("逐篇推进", () => {
  it("导入运行时 JSON 内容包并按作品列出句子", () => {
    const pack = importContentPack(packJson);
    const works = listWorks(pack);

    expect(works).toHaveLength(1);
    expect(works[0]).toMatchObject({
      id: "chinese/bx1/u1/jing-ye-si",
      title: "静夜思",
      author: "李白",
      bookName: "统编版必修上册",
      unitName: "第一单元",
    });
    expect(works[0]?.sentences).toEqual([
      "床前明月光，疑是地上霜。",
      "举头望明月，低头思故乡。",
    ]);
  });
  it("逐篇推进从第一句开始：首句提示标题和作者，其余句提示上一句原文", () => {
    const pack = importContentPack(packJson);
    const state = createEmptyState();

    const queue = buildReviewQueue(pack, state, {
      mode: "sequential",
      workId: "chinese/bx1/u1/jing-ye-si",
    });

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
