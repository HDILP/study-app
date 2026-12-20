const EXAM_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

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
