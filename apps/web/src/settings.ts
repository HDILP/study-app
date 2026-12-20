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

export function formatExamCountdown(days: number | null): string | null {
  if (days === null) return null;
  if (days > 0) return `距离考试还有 ${days} 天`;
  if (days === 0) return "今天考试（距离考试还有 0 天）";
  return `考试已结束（已过 ${-days} 天）`;
}
