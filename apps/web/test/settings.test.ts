import { describe, expect, it } from "vitest";
import { DEFAULT_DAILY_CAP } from "@study-app/core";
import {
  DEFAULT_STUDY_SETTINGS,
  formatExamCountdown,
  normalizeStudySettings,
} from "../src/settings.ts";

describe("学习设置", () => {
  it("默认每日上限 100、未设置考试日期、错字标记开启", () => {
    const expected = { examDate: null, dailyCap: DEFAULT_DAILY_CAP, errorMarkingEnabled: true };
    expect(DEFAULT_STUDY_SETTINGS).toEqual(expected);
    expect(normalizeStudySettings(undefined)).toEqual(expected);
    expect(normalizeStudySettings(null)).toEqual(expected);
    expect(normalizeStudySettings("bad")).toEqual(expected);
    expect(normalizeStudySettings([])).toEqual(expected);
  });

  it("规范化部分与完整设置，非法字段回退默认值", () => {
    expect(normalizeStudySettings({ examDate: "2026-06-07" })).toEqual({
      examDate: "2026-06-07",
      dailyCap: 100,
      errorMarkingEnabled: true,
    });
    expect(
      normalizeStudySettings({ examDate: null, dailyCap: 30, errorMarkingEnabled: false }),
    ).toEqual({ examDate: null, dailyCap: 30, errorMarkingEnabled: false });
    expect(
      normalizeStudySettings({ examDate: "2026-02-30", dailyCap: 0, errorMarkingEnabled: "yes" }),
    ).toEqual(DEFAULT_STUDY_SETTINGS);
    expect(normalizeStudySettings({ examDate: "2026/06/07", dailyCap: -5 })).toEqual(
      DEFAULT_STUDY_SETTINGS,
    );
    expect(normalizeStudySettings({ dailyCap: 2.5 })).toEqual(DEFAULT_STUDY_SETTINGS);
  });

  it("距考试文案：未设置不显示，考前显示剩余天数，考完显示已结束", () => {
    expect(formatExamCountdown(null)).toBeNull();
    expect(formatExamCountdown(12)).toBe("距离考试还有 12 天");
    expect(formatExamCountdown(0)).toContain("今天考试");
    expect(formatExamCountdown(-3)).toBe("考试已结束（已过 3 天）");
  });
});
