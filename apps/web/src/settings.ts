import { DEFAULT_DAILY_CAP } from "@study-app/core";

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

const EXAM_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function daysInMonth(year: number, month: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 0;
}

export function isValidExamDate(value: string): boolean {
  const match = EXAM_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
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
  return { examDate, dailyCap, errorMarkingEnabled };
}

export function formatExamCountdown(days: number | null): string | null {
  if (days === null) return null;
  if (days > 0) return `距离考试还有 ${days} 天`;
  if (days === 0) return "今天考试（距离考试还有 0 天）";
  return `考试已结束（已过 ${-days} 天）`;
}
