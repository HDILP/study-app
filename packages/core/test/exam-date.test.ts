import { describe, expect, it } from "vitest";
import { isValidExamDate, normalizeExamDate } from "../src/index";

describe("考试日期校验与归一化", () => {
  it("接受合法 YYYY-MM-DD，拒绝格式错误与不存在的日期", () => {
    expect(isValidExamDate("2026-06-07")).toBe(true);
    expect(isValidExamDate("2024-02-29")).toBe(true);
    expect(isValidExamDate("2026-02-29")).toBe(false);
    expect(isValidExamDate("2026-02-30")).toBe(false);
    expect(isValidExamDate("2026-13-01")).toBe(false);
    expect(isValidExamDate("2026-6-7")).toBe(false);
    expect(isValidExamDate("2026/06/07")).toBe(false);
    expect(isValidExamDate("")).toBe(false);
  });

  it("归一化：null/undefined/空串为 null，非法值抛错", () => {
    expect(normalizeExamDate(null)).toBeNull();
    expect(normalizeExamDate(undefined)).toBeNull();
    expect(normalizeExamDate("  ")).toBeNull();
    expect(normalizeExamDate("2026-06-07")).toBe("2026-06-07");
    expect(() => normalizeExamDate("2026-02-30")).toThrow();
    expect(() => normalizeExamDate(123)).toThrow();
  });
});
