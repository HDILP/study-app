import { describe, expect, it } from "vitest";
import type { ReviewItem } from "@study-app/core";
import { resolveWalkView } from "../src/walkView";

function item(unitId: string, cue: ReviewItem["cue"]): ReviewItem {
  return { unitId, anchor: "s1", cue, answer: "噫吁嚱，危乎高哉！" };
}

describe("逐篇推进展示快照", () => {
  it("未评分时按当前下标取队列条目", () => {
    const first = item("chinese/bx1/u1/shu-dao-nan/s1", { kind: "title-author", title: "蜀道难", author: "李白" });
    const second = item("chinese/bx1/u1/shu-dao-nan/s1.t", { kind: "sentence-text", text: "噫吁嚱，危乎高哉！" });
    const view = resolveWalkView([first, second], 1, null);
    expect(view.shownIndex).toBe(1);
    expect(view.item).toBe(second);
    expect(view.rating).toBeNull();
  });

  it("第 3 次复习评分后队列重算成译文提示，答案揭示期间仍展示评分时的条目", () => {
    const rated = item("chinese/bx1/u1/shu-dao-nan/s2", { kind: "title-author", title: "蜀道难", author: "李白" });
    const recomputed = item("chinese/bx1/u1/shu-dao-nan/s2.t", { kind: "translation", text: "蜀道难行，比登上青天还难。" });
    const view = resolveWalkView([recomputed], 0, { item: rated, index: 2, rating: "remember" });
    expect(view.shownIndex).toBe(2);
    expect(view.item).toBe(rated);
    expect(view.item.cue.kind).toBe("title-author");
    expect(view.rating).toBe("remember");
  });

  it("下一题后清除快照会采用新下标条目", () => {
    const next = item("chinese/bx1/u1/shu-dao-nan/s3", { kind: "previous-sentence", text: "蜀道之难，难于上青天。" });
    const view = resolveWalkView([next], 0, null);
    expect(view.shownIndex).toBe(0);
    expect(view.item).toBe(next);
    expect(view.rating).toBeNull();
  });
});
