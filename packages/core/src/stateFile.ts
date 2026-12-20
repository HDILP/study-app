import type {
  CharacterError,
  ContentPack,
  LearningState,
  Rating,
  ReviewRecord,
  StudySettings,
} from "./types.ts";

export const LEARNING_STATE_FILE_SCHEMA = "study-app/learning-state@1";

export class LearningStateFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LearningStateFileError";
  }
}

export interface LearningStateFile {
  schema: "study-app/learning-state@1";
  exportedAt: string;
  pack: { id: string; version: string };
  reviews: ReviewRecord[];
  characterErrors?: CharacterError[];
  settings?: StudySettings;
}

type Dict = Record<string, unknown>;

const DEFAULT_SETTINGS = {
  examDate: null,
  dailyCap: 100,
  errorMarkingEnabled: true,
} as const;

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

const EXAM_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 0;
}

function requireNonEmptyString(source: Dict, key: string, where: string): string {
  const value = source[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new LearningStateFileError(`${where} 缺少非空字符串字段 ${key}`);
  }
  return value;
}

function normalizeIsoTimestamp(value: unknown, where: string): string {
  if (typeof value !== "string") {
    throw new LearningStateFileError(`${where} 必须是 ISO 8601 时间字符串`);
  }
  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (!match) {
    throw new LearningStateFileError(`${where} 必须是带时区的 ISO 8601 时间：${value}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const offset = match[7]!;
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new LearningStateFileError(`${where} 不是有效的日期时间：${value}`);
  }
  if (offset !== "Z") {
    const offsetHour = Number(offset.slice(1, 3));
    const offsetMinute = Number(offset.slice(4, 6));
    if (offsetHour > 23 || offsetMinute > 59) {
      throw new LearningStateFileError(`${where} 的时区偏移无效：${value}`);
    }
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new LearningStateFileError(`${where} 不是有效的 ISO 时间：${value}`);
  }
  return date.toISOString();
}

function normalizeTimestampInput(value: string | Date, where: string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new LearningStateFileError(`${where} 不是有效的时间`);
    }
    return value.toISOString();
  }
  return normalizeIsoTimestamp(value, where);
}

function parseRating(value: unknown, where: string): Rating {
  if (value === "remember" || value === "forgot" || value === "wrong") {
    return value;
  }
  throw new LearningStateFileError(`${where} 的评分必须是 remember、forgot 或 wrong`);
}

function parseReviewRecord(raw: unknown, where: string): ReviewRecord {
  if (!isDict(raw)) {
    throw new LearningStateFileError(`${where} 必须是对象`);
  }
  return {
    unitId: requireNonEmptyString(raw, "unitId", where),
    reviewedAt: normalizeIsoTimestamp(raw.reviewedAt, `${where}.reviewedAt`),
    rating: parseRating(raw.rating, where),
  };
}

function parseCharacterError(raw: unknown, where: string): CharacterError {
  if (!isDict(raw)) {
    throw new LearningStateFileError(`${where} 必须是对象`);
  }
  const sentenceUnitId = requireNonEmptyString(raw, "sentenceUnitId", where);
  const charIndex = raw.charIndex;
  if (typeof charIndex !== "number" || !Number.isInteger(charIndex) || charIndex < 0) {
    throw new LearningStateFileError(`${where}.charIndex 必须是非负整数`);
  }
  const char = raw.char;
  if (typeof char !== "string" || Array.from(char).length !== 1) {
    throw new LearningStateFileError(`${where}.char 必须是单个字符`);
  }
  return {
    sentenceUnitId,
    charIndex,
    char,
    markedAt: normalizeIsoTimestamp(raw.markedAt, `${where}.markedAt`),
  };
}

function parseExamDate(value: unknown, where: string): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new LearningStateFileError(`${where} 必须是 YYYY-MM-DD 字符串或 null`);
  }
  const match = EXAM_DATE_PATTERN.exec(value);
  if (!match) {
    throw new LearningStateFileError(`${where} 必须是 YYYY-MM-DD 格式：${value}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new LearningStateFileError(`${where} 不是有效的日期：${value}`);
  }
  return value;
}

function parseDailyCap(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new LearningStateFileError(`${where} 必须是正整数`);
  }
  return value;
}

function parseBoolean(value: unknown, where: string): boolean {
  if (typeof value !== "boolean") {
    throw new LearningStateFileError(`${where} 必须是布尔值`);
  }
  return value;
}

function normalizeSettings(raw: unknown, where: string): StudySettings {
  if (!isDict(raw)) {
    throw new LearningStateFileError(`${where} 必须是对象`);
  }
  const examDate =
    raw.examDate === undefined
      ? DEFAULT_SETTINGS.examDate
      : parseExamDate(raw.examDate, `${where}.examDate`);
  const dailyCap =
    raw.dailyCap === undefined
      ? DEFAULT_SETTINGS.dailyCap
      : parseDailyCap(raw.dailyCap, `${where}.dailyCap`);
  const errorMarkingEnabled =
    raw.errorMarkingEnabled === undefined
      ? DEFAULT_SETTINGS.errorMarkingEnabled
      : parseBoolean(raw.errorMarkingEnabled, `${where}.errorMarkingEnabled`);
  return { examDate, dailyCap, errorMarkingEnabled };
}

function normalizePack(raw: unknown): { id: string; version: string } {
  if (!isDict(raw)) {
    throw new LearningStateFileError("学习状态文件缺少 pack 信息");
  }
  return {
    id: requireNonEmptyString(raw, "id", "pack"),
    version: requireNonEmptyString(raw, "version", "pack"),
  };
}

export function serializeLearningState(
  state: LearningState,
  pack: Pick<ContentPack, "id" | "version">,
  options?: { exportedAt?: string | Date; settings?: StudySettings },
): string {
  if (!isDict(state) || !Array.isArray(state.reviews)) {
    throw new LearningStateFileError("学习状态缺少 reviews 数组");
  }
  const file: LearningStateFile = {
    schema: LEARNING_STATE_FILE_SCHEMA,
    exportedAt: normalizeTimestampInput(options?.exportedAt ?? new Date(), "exportedAt"),
    pack: normalizePack(pack),
    reviews: state.reviews.map((record, index) => parseReviewRecord(record, `reviews[${index}]`)),
  };
  if (state.characterErrors !== undefined) {
    if (!Array.isArray(state.characterErrors)) {
      throw new LearningStateFileError("characterErrors 必须是数组");
    }
    file.characterErrors = state.characterErrors.map((error, index) =>
      parseCharacterError(error, `characterErrors[${index}]`),
    );
  }
  if (options?.settings !== undefined) {
    file.settings = normalizeSettings(options.settings, "settings");
  }
  return JSON.stringify(file, null, 2);
}

export function parseLearningState(jsonText: string): {
  pack: { id: string; version: string };
  exportedAt: string;
  state: LearningState;
  settings?: StudySettings;
} {
  let value: unknown;
  try {
    value = JSON.parse(jsonText);
  } catch {
    throw new LearningStateFileError("学习状态文件不是有效的 JSON");
  }
  if (!isDict(value)) {
    throw new LearningStateFileError("学习状态文件必须是 JSON 对象");
  }
  if (value.schema !== LEARNING_STATE_FILE_SCHEMA) {
    throw new LearningStateFileError(`不支持的学习状态文件 schema：${String(value.schema)}`);
  }
  const exportedAt = normalizeIsoTimestamp(value.exportedAt, "exportedAt");
  const pack = normalizePack(value.pack);
  if (!Array.isArray(value.reviews)) {
    throw new LearningStateFileError("学习状态文件缺少 reviews 数组");
  }
  const reviews = value.reviews.map((item, index) => parseReviewRecord(item, `reviews[${index}]`));

  let characterErrors: CharacterError[] | undefined;
  if (value.characterErrors !== undefined) {
    if (!Array.isArray(value.characterErrors)) {
      throw new LearningStateFileError("characterErrors 必须是数组");
    }
    characterErrors = value.characterErrors.map((item, index) =>
      parseCharacterError(item, `characterErrors[${index}]`),
    );
  }

  let settings: StudySettings | undefined;
  if (value.settings !== undefined) {
    settings = normalizeSettings(value.settings, "settings");
  }

  const state: LearningState =
    characterErrors === undefined
      ? { schema: "study-app/state@1", reviews }
      : { schema: "study-app/state@1", reviews, characterErrors };

  const result: {
    pack: { id: string; version: string };
    exportedAt: string;
    state: LearningState;
    settings?: StudySettings;
  } = { pack, exportedAt, state };
  if (settings !== undefined) {
    result.settings = settings;
  }
  return result;
}
