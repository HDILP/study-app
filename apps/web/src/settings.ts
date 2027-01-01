import { DEFAULT_DAILY_CAP, isValidExamDate, type UnitKind } from "@study-app/core";

export { isValidExamDate };

/** 复习计划：范围（单元键与题型）+ 期限；全部为空表示「全部 + 无期限」。 */
export interface ResolvedReviewPlan {
  readonly units: readonly string[];
  readonly unitKinds: readonly UnitKind[];
  readonly deadline: string | null;
}

export interface ResolvedStudySettings {
  readonly examDate: string | null;
  readonly dailyCap: number;
  readonly errorMarkingEnabled: boolean;
  readonly plan: ResolvedReviewPlan;
}

const EMPTY_PLAN: ResolvedReviewPlan = { units: [], unitKinds: [], deadline: null };

/** 计划能筛的题型：内容包里的五类，错字单元由复习派生，不算进计划范围。 */
const PLAN_UNIT_KINDS: readonly UnitKind[] = [
  "sentence",
  "annotation",
  "translation",
  "word",
  "phrase",
];

export const DEFAULT_STUDY_SETTINGS: ResolvedStudySettings = {
  examDate: null,
  dailyCap: DEFAULT_DAILY_CAP,
  errorMarkingEnabled: true,
  plan: EMPTY_PLAN,
};

/** 计划形状不对时整体回落为「全部 + 无期限」，与核心库口径一致。 */
export function normalizeReviewPlan(value: unknown): ResolvedReviewPlan {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return EMPTY_PLAN;
  const raw = value as Record<string, unknown>;
  const units: string[] = [];
  if (raw.units !== undefined) {
    if (!Array.isArray(raw.units)) return EMPTY_PLAN;
    for (const unit of raw.units) {
      if (typeof unit !== "string" || unit.trim() === "") return EMPTY_PLAN;
      units.push(unit);
    }
  }
  const unitKinds: UnitKind[] = [];
  if (raw.unitKinds !== undefined) {
    if (!Array.isArray(raw.unitKinds)) return EMPTY_PLAN;
    for (const kind of raw.unitKinds) {
      if (typeof kind !== "string" || !PLAN_UNIT_KINDS.includes(kind as UnitKind)) {
        return EMPTY_PLAN;
      }
      unitKinds.push(kind as UnitKind);
    }
  }
  let deadline: string | null = null;
  if (raw.deadline !== undefined && raw.deadline !== null) {
    if (typeof raw.deadline !== "string" || !isValidExamDate(raw.deadline.trim())) {
      return EMPTY_PLAN;
    }
    deadline = raw.deadline.trim();
  }
  return { units, unitKinds, deadline };
}

export function normalizeStudySettings(value: unknown): ResolvedStudySettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return DEFAULT_STUDY_SETTINGS;
  }
  const raw = value as Record<string, unknown>;
  const examDate =
    typeof raw.examDate === "string" && isValidExamDate(raw.examDate) ? raw.examDate : null;
  const dailyCap =
    typeof raw.dailyCap === "number" && Number.isInteger(raw.dailyCap) && raw.dailyCap >= 1
      ? raw.dailyCap
      : DEFAULT_STUDY_SETTINGS.dailyCap;
  const errorMarkingEnabled =
    typeof raw.errorMarkingEnabled === "boolean"
      ? raw.errorMarkingEnabled
      : DEFAULT_STUDY_SETTINGS.errorMarkingEnabled;
  return { examDate, dailyCap, errorMarkingEnabled, plan: normalizeReviewPlan(raw.plan) };
}

export interface SettingsFormInput {
  readonly examDate: string;
  readonly dailyCap: string;
  readonly errorMarkingEnabled: boolean;
  /** 设置页不管计划，保存时把当前计划原样带过去 */
  readonly plan: ResolvedReviewPlan;
}

export type SettingsFormResult =
  | { readonly ok: true; readonly settings: ResolvedStudySettings }
  | { readonly ok: false; readonly error: string };

/** 校验设置表单的原始输入；合法时返回规范化后的设置。 */
export function validateSettingsForm(input: SettingsFormInput): SettingsFormResult {
  const trimmedExamDate = input.examDate.trim();
  if (trimmedExamDate !== "" && !isValidExamDate(trimmedExamDate)) {
    return { ok: false, error: "考试日期格式不正确，应为 YYYY-MM-DD" };
  }
  const parsedCap = Number(input.dailyCap);
  if (input.dailyCap.trim() === "" || !Number.isInteger(parsedCap) || parsedCap < 1) {
    return { ok: false, error: "每日上限必须是正整数" };
  }
  return {
    ok: true,
    settings: normalizeStudySettings({
      examDate: trimmedExamDate === "" ? null : trimmedExamDate,
      dailyCap: parsedCap,
      errorMarkingEnabled: input.errorMarkingEnabled,
      plan: input.plan,
    }),
  };
}

export function formatExamCountdown(days: number | null): string | null {
  if (days === null) return null;
  if (days > 0) return `距离考试还有 ${days} 天`;
  if (days === 0) return `今天考试（距离考试还有 0 天）`;
  return `考试已结束（已过 ${-days} 天）`;
}
