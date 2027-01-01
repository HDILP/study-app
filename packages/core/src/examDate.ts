const EXAM_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ExamDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 0;
}

/** 解析 YYYY-MM-DD；格式错误或日期不存在返回 null。 */
export function parseExamDateParts(value: string): ExamDateParts | null {
  const match = EXAM_DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null;
  }
  return { year, month, day };
}

export function isValidExamDate(value: string): boolean {
  return parseExamDateParts(value) !== null;
}

/** 距某日期（YYYY-MM-DD，按 UTC 零点）的天数：向上取整；未设置返回 null；已过为负。 */
export function daysUntilDate(now: string | Date, date?: string | null): number | null {
  const normalized = normalizeExamDate(date);
  if (normalized === null) return null;
  const parts = parseExamDateParts(normalized)!;
  const target = Date.UTC(parts.year, parts.month - 1, parts.day);
  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(nowDate.getTime())) {
    throw new Error(`无效的时间：${String(now)}`);
  }
  const days = Math.ceil((target - nowDate.getTime()) / MS_PER_DAY);
  return days === 0 ? 0 : days;
}

/** null/undefined/空串视为未设置（null）；非法值抛错。 */
export function normalizeExamDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new Error(`无效的考试日期：${String(value)}`);
  }
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!isValidExamDate(trimmed)) {
    throw new Error(`无效的考试日期：${value}`);
  }
  return trimmed;
}
