import { describe, expect, it } from "vitest";
import { createEmptyState, recordReview } from "@study-app/core";
import { recordWalkPosition } from "../src/walkPosition";

const NOW = new Date("2026-12-31T10:00:00Z");
const LATER = new Date("2026-12-31T11:00:00Z");

describe("推进位置写入", () => {
  it("没有位置时写入当前展示的单元", () => {
    const next = recordWalkPosition(createEmptyState(), "chinese/bx1/u1/jing-ye-si", "chinese/bx1/u1/jing-ye-si/s1", NOW);
    expect(next.walkPositions).toEqual([
      {
        workId: "chinese/bx1/u1/jing-ye-si",
        unitId: "chinese/bx1/u1/jing-ye-si/s1",
        updatedAt: NOW.toISOString(),
      },
    ]);
  });

  it("停在同一单元不重写时间戳，返回原状态", () => {
    const once = recordWalkPosition(createEmptyState(), "w", "w/s1", NOW);
    const twice = recordWalkPosition(once, "w", "w/s1", LATER);
    expect(twice).toBe(once);
    expect(twice.walkPositions?.[0]?.updatedAt).toBe(NOW.toISOString());
  });

  it("换单元时替换该作品位置并保留其他作品", () => {
    const first = recordWalkPosition(createEmptyState(), "a", "a/s1", NOW);
    const second = recordWalkPosition(first, "b", "b/s1", NOW);
    const moved = recordWalkPosition(second, "a", "a/s2", LATER);
    expect(moved.walkPositions).toHaveLength(2);
    expect(moved.walkPositions?.find((p) => p.workId === "a")).toEqual({
      workId: "a",
      unitId: "a/s2",
      updatedAt: LATER.toISOString(),
    });
    expect(moved.walkPositions?.find((p) => p.workId === "b")?.unitId).toBe("b/s1");
  });
});
