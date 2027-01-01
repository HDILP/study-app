import { daysInMonth, isValidExamDate, parseExamDateParts } from "./examDate.ts";
import { characterErrorUnitId } from "./units.ts";
import type {
  CharacterError,
  ContentPack,
  LearningState,
  Rating,
  ReviewPlan,
  ReviewRecord,
  StudySettings,
  UnitKind,
  WalkPosition,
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
  walkPositions?: WalkPosition[];
  settings?: StudySettings;
}

type Dict = Record<string, unknown>;

const DEFAULT_SETTINGS = {
  examDate: null,
  dailyCap: 100,
  errorMarkingEnabled: true,
} as const;

/** 计划能筛的题型：内容包里的五类，错字单元由复习派生，不算进计划范围。 */
const PLAN_UNIT_KINDS: readonly UnitKind[] = [
  "sentence",
  "annotation",
  "translation",
  "word",
  "phrase",
];

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function parseWalkPosition(raw: unknown, where: string): WalkPosition {
  if (!isDict(raw)) {
    throw new LearningStateFileError(`${where} 必须是对象`);
  }
  return {
    workId: requireNonEmptyString(raw, "workId", where),
    unitId: requireNonEmptyString(raw, "unitId", where),
    updatedAt: normalizeIsoTimestamp(raw.updatedAt, `${where}.updatedAt`),
  };
}

function parseExamDate(value: unknown, where: string): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new LearningStateFileError(`${where} 必须是 YYYY-MM-DD 字符串或 null`);
  }
  if (parseExamDateParts(value) === null) {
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

/**
 * 计划是后加的字段：形状不对时整体忽略，回落到「全部范围 + 无期限」，
 * 不因为一个坏字段拒绝整份学习状态。单元键不在当前内容包里的情形留给计算时过滤。
 */
function parsePlan(value: unknown): ReviewPlan | undefined {
  if (!isDict(value)) return undefined;
  const units: string[] = [];
  if (value.units !== undefined) {
    if (!Array.isArray(value.units)) return undefined;
    for (const unit of value.units) {
      if (typeof unit !== "string" || unit.trim() === "") return undefined;
      units.push(unit);
    }
  }
  const unitKinds: UnitKind[] = [];
  if (value.unitKinds !== undefined) {
    if (!Array.isArray(value.unitKinds)) return undefined;
    for (const kind of value.unitKinds) {
      if (typeof kind !== "string" || !PLAN_UNIT_KINDS.includes(kind as UnitKind)) {
        return undefined;
      }
      unitKinds.push(kind as UnitKind);
    }
  }
  let deadline: string | null = null;
  if (value.deadline !== undefined && value.deadline !== null) {
    if (typeof value.deadline !== "string" || !isValidExamDate(value.deadline.trim())) {
      return undefined;
    }
    deadline = value.deadline.trim();
  }
  return { units, unitKinds, deadline };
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
  const plan = parsePlan(raw.plan);
  return {
    examDate,
    dailyCap,
    errorMarkingEnabled,
    ...(plan !== undefined ? { plan } : {}),
  };
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function timeOfTimestamp(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

interface TaggedReview {
  readonly record: ReviewRecord;
  readonly time: number;
  readonly source: number;
  readonly index: number;
}

function compareTaggedReviews(a: TaggedReview, b: TaggedReview): number {
  return (
    compareText(a.record.unitId, b.record.unitId) ||
    a.time - b.time ||
    a.source - b.source ||
    a.index - b.index
  );
}

function mergeWalkPositions(
  a: readonly WalkPosition[] | undefined,
  b: readonly WalkPosition[] | undefined,
): WalkPosition[] | undefined {
  if (a === undefined && b === undefined) return undefined;
  const byWork = new Map<string, { position: WalkPosition; time: number }>();
  const consider = (position: WalkPosition, fromSecond: boolean) => {
    const time = timeOfTimestamp(position.updatedAt);
    const existing = byWork.get(position.workId);
    if (existing === undefined) {
      byWork.set(position.workId, { position, time });
      return;
    }
    if (time > existing.time || (time === existing.time && fromSecond)) {
      byWork.set(position.workId, { position, time });
    }
  };
  for (const position of a ?? []) consider(position, false);
  for (const position of b ?? []) consider(position, true);
  return [...byWork.entries()]
    .sort(([left], [right]) => compareText(left, right))
    .map(([, value]) => value.position);
}

/** 合并两台设备的学习状态：复习记录按单元与时间排序，错字记录去重，位置按作品取最新；不修改输入。 */
export function mergeLearningStates(a: LearningState, b: LearningState): LearningState {
  const tagged: TaggedReview[] = [
    ...a.reviews.map((record, index) => ({ record, time: timeOfTimestamp(record.reviewedAt), source: 0, index })),
    ...b.reviews.map((record, index) => ({ record, time: timeOfTimestamp(record.reviewedAt), source: 1, index })),
  ];
  tagged.sort(compareTaggedReviews);
  const latestPerDay = new Map<string, TaggedReview>();
  for (const item of tagged) {
    const dayKey = `${item.record.unitId}\u0000${item.record.reviewedAt.slice(0, 10)}`;
    latestPerDay.set(dayKey, item);
  }
  const kept = [...latestPerDay.values()].sort(compareTaggedReviews);

  const errorsByUnit = new Map<string, { error: CharacterError; time: number }>();
  for (const error of [...(a.characterErrors ?? []), ...(b.characterErrors ?? [])]) {
    const unitId = characterErrorUnitId(error.sentenceUnitId, error.charIndex);
    const time = timeOfTimestamp(error.markedAt);
    const existing = errorsByUnit.get(unitId);
    if (existing === undefined || time < existing.time) {
      errorsByUnit.set(unitId, { error, time });
    }
  }
  const characterErrors = [...errorsByUnit.entries()]
    .sort(([left], [right]) => compareText(left, right))
    .map(([, value]) => value.error);
  const hasCharacterErrors = a.characterErrors !== undefined || b.characterErrors !== undefined;
  const walkPositions = mergeWalkPositions(a.walkPositions, b.walkPositions);

  return {
    schema: "study-app/state@1",
    reviews: kept.map((item) => item.record),
    ...(hasCharacterErrors ? { characterErrors } : {}),
    ...(walkPositions !== undefined ? { walkPositions } : {}),
  };
}

export interface ClockSkewResult {
  readonly skewed: boolean;
  readonly maxFutureSkewMs: number;
  readonly futureRecordCount: number;
  readonly message: string | null;
}

const DEFAULT_CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * 以 now（默认当前时间）为基准检查设备时钟偏离：
 * - 任一 reviewedAt 比 now 超前超过 toleranceMs（默认 5 分钟）即 skewed=true；
 * - 若提供 exportedAt，且它与 now 的绝对差超过 toleranceMs（本机时钟过慢或过快）也判 skewed=true。
 */
export function checkClockSkew(
  reviews: readonly ReviewRecord[],
  now: string | Date = new Date(),
  options: { toleranceMs?: number; exportedAt?: string | Date } = {},
): ClockSkewResult {
  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(nowDate.getTime())) {
    throw new LearningStateFileError(`无效的当前时间：${String(now)}`);
  }
  const toleranceMs = options.toleranceMs ?? DEFAULT_CLOCK_SKEW_TOLERANCE_MS;
  const nowTime = nowDate.getTime();
  let maxFutureSkewMs = 0;
  let futureRecordCount = 0;
  for (const record of reviews) {
    const time = Date.parse(record.reviewedAt);
    if (Number.isNaN(time)) continue;
    const skew = time - nowTime;
    if (skew > toleranceMs) {
      futureRecordCount += 1;
      if (skew > maxFutureSkewMs) maxFutureSkewMs = skew;
    }
  }
  let exportedSkewMs = 0;
  if (options.exportedAt !== undefined) {
    const exportedDate =
      options.exportedAt instanceof Date ? options.exportedAt : new Date(options.exportedAt);
    if (Number.isNaN(exportedDate.getTime())) {
      throw new LearningStateFileError(`无效的导出时间：${String(options.exportedAt)}`);
    }
    const diff = exportedDate.getTime() - nowTime;
    if (Math.abs(diff) > toleranceMs) {
      exportedSkewMs = diff;
    }
  }
  if (futureRecordCount === 0 && exportedSkewMs === 0) {
    return { skewed: false, maxFutureSkewMs: 0, futureRecordCount: 0, message: null };
  }
  const messages: string[] = [];
  if (futureRecordCount > 0) {
    const minutes = Math.ceil(maxFutureSkewMs / 60_000);
    messages.push(
      `检测到 ${futureRecordCount} 条复习记录的时间晚于本机时间（最多约 ${minutes} 分钟），设备时钟可能不准确，请先校正设备时钟。`,
    );
  }
  if (exportedSkewMs !== 0) {
    const minutes = Math.ceil(Math.abs(exportedSkewMs) / 60_000);
    const direction = exportedSkewMs > 0 ? "晚于" : "早于";
    messages.push(
      `学习状态文件的导出时间${direction}本机时间约 ${minutes} 分钟（本机时钟可能过慢或过快），请先校正设备时钟。`,
    );
  }
  return {
    skewed: true,
    maxFutureSkewMs,
    futureRecordCount,
    message: messages.join(" "),
  };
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
  if (state.walkPositions !== undefined) {
    if (!Array.isArray(state.walkPositions)) {
      throw new LearningStateFileError("walkPositions 必须是数组");
    }
    file.walkPositions = state.walkPositions.map((position, index) =>
      parseWalkPosition(position, `walkPositions[${index}]`),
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

  let walkPositions: WalkPosition[] | undefined;
  if (value.walkPositions !== undefined) {
    if (!Array.isArray(value.walkPositions)) {
      throw new LearningStateFileError("walkPositions 必须是数组");
    }
    walkPositions = value.walkPositions.map((item, index) =>
      parseWalkPosition(item, `walkPositions[${index}]`),
    );
  }

  let settings: StudySettings | undefined;
  if (value.settings !== undefined) {
    settings = normalizeSettings(value.settings, "settings");
  }

  const state: LearningState = {
    schema: "study-app/state@1",
    reviews,
    ...(characterErrors !== undefined ? { characterErrors } : {}),
    ...(walkPositions !== undefined ? { walkPositions } : {}),
  };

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
