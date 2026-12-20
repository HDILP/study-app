import { describe, expect, it } from "vitest";
import { toggleBookUnits } from "../src/scopeSelection";

describe("教材级多选", () => {
  it("未全选时勾选整本教材会加入该教材全部单元", () => {
    expect(toggleBookUnits([], ["bx1/u1", "bx1/u2"])).toEqual(["bx1/u1", "bx1/u2"]);
    expect(toggleBookUnits(["bx1/u1"], ["bx1/u1", "bx1/u2"])).toEqual(["bx1/u1", "bx1/u2"]);
    expect(toggleBookUnits(["bx2/u1"], ["bx1/u1", "bx1/u2"])).toEqual([
      "bx2/u1",
      "bx1/u1",
      "bx1/u2",
    ]);
  });

  it("已全选时取消整本教材只移除该教材的单元", () => {
    expect(toggleBookUnits(["bx1/u1", "bx1/u2", "bx2/u1"], ["bx1/u1", "bx1/u2"])).toEqual([
      "bx2/u1",
    ]);
  });
});
