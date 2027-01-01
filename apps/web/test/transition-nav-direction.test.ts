import { describe, expect, it } from "vitest";
import {
  NAV_IDX_KEY,
  createNavTracker,
  directionBetween,
  readNavIdx,
  trackHashChange,
  trackPopState,
} from "../src/transition/navDirection";

/** 一个带序号的历史条目。 */
function entry(idx: number): unknown {
  return { [NAV_IDX_KEY]: idx };
}

describe("历史方向：history.state 里的递增序号", () => {
  it("popstate 比大小：序号变小是后退，其余是前进", () => {
    expect(directionBetween(3, 2)).toBe("back");
    expect(directionBetween(1, 0)).toBe("back");
    expect(directionBetween(0, 1)).toBe("forward");
    expect(directionBetween(2, 5)).toBe("forward");
    // 序号相同（同一序号被重复读到）不算后退
    expect(directionBetween(2, 2)).toBe("forward");
  });

  it("读序号：0 是有效序号；缺字段、不是数字、不是对象都认不出", () => {
    expect(readNavIdx(entry(0))).toBe(0);
    expect(readNavIdx(entry(7))).toBe(7);
    // 条目上别的状态字段不影响读序号
    expect(readNavIdx({ [NAV_IDX_KEY]: 4, other: "x" })).toBe(4);
    expect(readNavIdx(null)).toBeNull();
    expect(readNavIdx(undefined)).toBeNull();
    expect(readNavIdx("navIdx")).toBeNull();
    expect(readNavIdx(3)).toBeNull();
    expect(readNavIdx({})).toBeNull();
    expect(readNavIdx({ [NAV_IDX_KEY]: "3" })).toBeNull();
    expect(readNavIdx({ [NAV_IDX_KEY]: Number.NaN })).toBeNull();
  });
});

describe("历史方向：追踪器", () => {
  it("新推入的条目没有序号：按前进，并补上递增的序号", () => {
    const first = trackHashChange(createNavTracker(0), null);
    expect(first.tracker).toEqual({ idx: 1, direction: "forward" });
    expect(first.stampIdx).toBe(1);

    // 补过序号之后再推入：序号继续递增
    const second = trackHashChange(first.tracker, null);
    expect(second.tracker).toEqual({ idx: 2, direction: "forward" });
    expect(second.stampIdx).toBe(2);
  });

  it("后退：popstate 序号变小算出后退，随后的 hashchange 不改方向也不再补序号", () => {
    const popped = trackPopState(createNavTracker(2), entry(1));
    expect(popped).toEqual({ idx: 1, direction: "back" });

    const hashed = trackHashChange(popped, entry(1));
    expect(hashed.tracker).toEqual({ idx: 1, direction: "back" });
    expect(hashed.stampIdx).toBeNull();
  });

  it("前进：popstate 序号变大算出前进", () => {
    const popped = trackPopState(createNavTracker(1), entry(2));
    expect(popped).toEqual({ idx: 2, direction: "forward" });
    expect(trackHashChange(popped, entry(2)).tracker.direction).toBe("forward");
  });

  it("推入时浏览器也会先发 popstate（Chromium）：没有序号的 popstate 不改方向", () => {
    const tracker = createNavTracker(2);
    expect(trackPopState(tracker, null)).toEqual(tracker);
    expect(trackPopState(tracker, {})).toEqual(tracker);
    // 随后的 hashchange 才按新推入的条目处理
    expect(trackHashChange(trackPopState(tracker, null), null)).toEqual({
      tracker: { idx: 3, direction: "forward" },
      stampIdx: 3,
    });
  });

  it("已知局限：遍历到认不出序号的历史条目与新推入的条目无法区分，同样按前进补序号", () => {
    // 两者的事件序列一样（先 popstate 再 hashchange，state 都是 null），
    // 所以遍历到这类条目也会被当成新推入的条目；之后回到有序号的条目时方向可能失真一次
    const popped = trackPopState({ idx: 2, direction: "back" }, null);
    expect(popped).toEqual({ idx: 2, direction: "back" });
    expect(trackHashChange(popped, null).tracker).toEqual({ idx: 3, direction: "forward" });
  });
});
