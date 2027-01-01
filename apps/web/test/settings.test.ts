import { describe, expect, it } from "vitest";
import { DEFAULT_DAILY_CAP } from "@study-app/core";
import {
  DEFAULT_STUDY_SETTINGS,
  formatExamCountdown,
  normalizeReviewPlan,
  normalizeStudySettings,
  validateSettingsForm,
} from "../src/settings";

const EMPTY_PLAN = { units: [], unitKinds: [], deadline: null };
const base = { examDate: null, dailyCap: DEFAULT_DAILY_CAP, errorMarkingEnabled: true };

describe("学习设置", () => {
  it("默认每日上限 100、未设置考试日期、错字标记开启、计划为空", () => {
    const expected = { ...base, plan: EMPTY_PLAN };
    expect(DEFAULT_STUDY_SETTINGS).toEqual(expected);
    expect(normalizeStudySettings(undefined)).toEqual(expected);
    expect(normalizeStudySettings(null)).toEqual(expected);
    expect(normalizeStudySettings("bad")).toEqual(expected);
    expect(normalizeStudySettings([])).toEqual(expected);
  });

  it("规范化部分与完整设置，非法字段回退默认值", () => {
    expect(normalizeStudySettings({ examDate: "2026-06-07" })).toEqual({
      ...base,
      examDate: "2026-06-07",
      plan: EMPTY_PLAN,
    });
    expect(
      normalizeStudySettings({ examDate: null, dailyCap: 30, errorMarkingEnabled: false }),
    ).toEqual({ ...base, dailyCap: 30, errorMarkingEnabled: false, plan: EMPTY_PLAN });
    expect(
      normalizeStudySettings({ examDate: "2026-02-30", dailyCap: 0, errorMarkingEnabled: "yes" }),
    ).toEqual(DEFAULT_STUDY_SETTINGS);
    expect(normalizeStudySettings({ examDate: "2026/06/07", dailyCap: -5 })).toEqual(
      DEFAULT_STUDY_SETTINGS,
    );
    expect(normalizeStudySettings({ dailyCap: 2.5 })).toEqual(DEFAULT_STUDY_SETTINGS);
  });

  it("计划规范化：合法值保留，形状不对整体回落为空计划", () => {
    expect(
      normalizeReviewPlan({ units: ["bx1/u1"], unitKinds: ["word"], deadline: "2026-06-07" }),
    ).toEqual({ units: ["bx1/u1"], unitKinds: ["word"], deadline: "2026-06-07" });
    expect(normalizeReviewPlan({ deadline: null })).toEqual(EMPTY_PLAN);
    expect(normalizeReviewPlan(undefined)).toEqual(EMPTY_PLAN);
    expect(normalizeReviewPlan({ units: [1] })).toEqual(EMPTY_PLAN);
    expect(normalizeReviewPlan({ unitKinds: ["character-error"] })).toEqual(EMPTY_PLAN);
    expect(normalizeReviewPlan({ deadline: "2026-02-30" })).toEqual(EMPTY_PLAN);
    expect(
      normalizeStudySettings({
        dailyCap: 30,
        plan: { units: ["bx1/u1"], unitKinds: [], deadline: "2026-06-07" },
      }),
    ).toEqual({
      ...base,
      dailyCap: 30,
      plan: { units: ["bx1/u1"], unitKinds: [], deadline: "2026-06-07" },
    });
  });

  it("距考试文案：未设置不显示，考前显示剩余天数，考完显示已结束", () => {
    expect(formatExamCountdown(null)).toBeNull();
    expect(formatExamCountdown(12)).toBe("距离考试还有 12 天");
    expect(formatExamCountdown(0)).toContain("今天考试");
    expect(formatExamCountdown(-3)).toBe("考试已结束（已过 3 天）");
  });

  it("设置表单校验：合法输入返回规范化设置，非法输入返回错误", () => {
    expect(
      validateSettingsForm({
        examDate: " 2026-06-07 ",
        dailyCap: " 30 ",
        errorMarkingEnabled: false,
        plan: EMPTY_PLAN,
      }),
    ).toEqual({
      ok: true,
      settings: {
        examDate: "2026-06-07",
        dailyCap: 30,
        errorMarkingEnabled: false,
        plan: EMPTY_PLAN,
      },
    });
    expect(
      validateSettingsForm({
        examDate: "  ",
        dailyCap: "100",
        errorMarkingEnabled: true,
        plan: EMPTY_PLAN,
      }),
    ).toEqual({ ok: true, settings: { ...base, plan: EMPTY_PLAN } });
    expect(
      validateSettingsForm({
        examDate: "2026/06/07",
        dailyCap: "30",
        errorMarkingEnabled: true,
        plan: EMPTY_PLAN,
      }),
    ).toEqual({ ok: false, error: "考试日期格式不正确，应为 YYYY-MM-DD" });
    expect(
      validateSettingsForm({
        examDate: "",
        dailyCap: "0",
        errorMarkingEnabled: true,
        plan: EMPTY_PLAN,
      }),
    ).toEqual({ ok: false, error: "每日上限必须是正整数" });
    expect(
      validateSettingsForm({
        examDate: "",
        dailyCap: "2.5",
        errorMarkingEnabled: true,
        plan: EMPTY_PLAN,
      }),
    ).toEqual({ ok: false, error: "每日上限必须是正整数" });
    expect(
      validateSettingsForm({
        examDate: "",
        dailyCap: "  ",
        errorMarkingEnabled: true,
        plan: EMPTY_PLAN,
      }),
    ).toEqual({ ok: false, error: "每日上限必须是正整数" });
  });

  it("保存设置时计划原样带过，不被表单清掉", () => {
    const plan = { units: ["bx1/u1"], unitKinds: ["word" as const], deadline: "2026-06-07" };
    expect(
      validateSettingsForm({
        examDate: "2026-06-07",
        dailyCap: "40",
        errorMarkingEnabled: false,
        plan,
      }),
    ).toEqual({
      ok: true,
      settings: { examDate: "2026-06-07", dailyCap: 40, errorMarkingEnabled: false, plan },
    });
  });
});
