import { DEFAULT_DAILY_CAP, isValidExamDate } from "@study-app/core";

export { isValidExamDate };

export interface ResolvedStudySettings {
  readonly examDate: string | null;
  readonly dailyCap: number;
  readonly errorMarkingEnabled: boolean;
}

export const DEFAULT_STUDY_SETTINGS: ResolvedStudySettings = {
  examDate: null,
  dailyCap: DEFAULT_DAILY_CAP,
  errorMarkingEnabled: true,
};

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
  return { examDate, dailyCap, errorMarkingEnabled };
}

export interface SettingsFormInput {
  readonly examDate: string;
  readonly dailyCap: string;
  readonly errorMarkingEnabled: boolean;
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
    }),
  };
}

export function formatExamCountdown(days: number | null): string | null {
  if (days === null) return null;
  if (days > 0) return `距离考试还有 ${days} 天`;
  if (days === 0) return "今天考试（距离考试还有 0 天）";
  return `考试已结束（已过 ${-days} 天）`;
}
