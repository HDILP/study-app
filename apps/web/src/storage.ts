import {
  createEmptyState,
  importContentPack,
  type CharacterError,
  type ContentPack,
  type LearningState,
  type Rating,
  type ReviewRecord,
  type StudySettings,
  type WalkPosition,
} from "@study-app/core";
import {
  DEFAULT_STUDY_SETTINGS,
  normalizeStudySettings,
  type ResolvedStudySettings,
} from "./settings";

export const CONTENT_PACK_KEY = "study-app.pack";
export const LEARNING_STATE_KEY = "study-app.state";
export const SETTINGS_KEY = "study-app.settings";

/** 浏览器 localStorage 的最小接口，便于在 Node 测试里注入替身。 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function resolveStorage(storage?: KeyValueStorage | null): KeyValueStorage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function parseRating(value: unknown): Rating | null {
  if (value === "remember" || value === "forgot" || value === "wrong") {
    return value;
  }
  return null;
}

function parseReview(value: unknown): ReviewRecord | null {
  if (!isRecord(value)) return null;
  const rating = parseRating(value.rating);
  if (!isNonEmptyString(value.unitId) || !isTimestamp(value.reviewedAt) || rating === null) {
    return null;
  }
  return { unitId: value.unitId, reviewedAt: value.reviewedAt, rating };
}

function parseCharacterError(value: unknown): CharacterError | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.sentenceUnitId) ||
    typeof value.charIndex !== "number" ||
    !Number.isInteger(value.charIndex) ||
    value.charIndex < 0 ||
    !isNonEmptyString(value.char) ||
    !isTimestamp(value.markedAt)
  ) {
    return null;
  }
  return {
    sentenceUnitId: value.sentenceUnitId,
    charIndex: value.charIndex,
    char: value.char,
    markedAt: value.markedAt,
  };
}

function parseWalkPosition(value: unknown): WalkPosition | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.workId) ||
    !isNonEmptyString(value.unitId) ||
    !isTimestamp(value.updatedAt)
  ) {
    return null;
  }
  return { workId: value.workId, unitId: value.unitId, updatedAt: value.updatedAt };
}

/** 推进位置是后加的可选字段：宽容保留，坏条目丢弃，整个字段形状不对时忽略。 */
function parseWalkPositions(value: unknown): WalkPosition[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const walkPositions: WalkPosition[] = [];
  for (const item of value) {
    const position = parseWalkPosition(item);
    if (position) walkPositions.push(position);
  }
  return walkPositions;
}

/** 宽容解析 localStorage 里缓存的学习状态；坏数据返回 null。 */
function deserializeCachedState(value: unknown): LearningState | null {
  if (!isRecord(value) || value.schema !== "study-app/state@1") return null;
  if (!Array.isArray(value.reviews)) return null;

  const reviews: ReviewRecord[] = [];
  for (const item of value.reviews) {
    const review = parseReview(item);
    if (!review) return null;
    reviews.push(review);
  }

  const walkPositions = parseWalkPositions(value.walkPositions);

  if (value.characterErrors === undefined) {
    return {
      schema: "study-app/state@1",
      reviews,
      ...(walkPositions !== undefined ? { walkPositions } : {}),
    };
  }
  if (!Array.isArray(value.characterErrors)) return null;
  const characterErrors: CharacterError[] = [];
  for (const item of value.characterErrors) {
    const error = parseCharacterError(item);
    if (!error) return null;
    characterErrors.push(error);
  }
  return {
    schema: "study-app/state@1",
    reviews,
    characterErrors,
    ...(walkPositions !== undefined ? { walkPositions } : {}),
  };
}

export function loadContentPack(storage?: KeyValueStorage | null): ContentPack | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(CONTENT_PACK_KEY);
    if (raw === null) return null;
    return importContentPack(raw);
  } catch {
    return null;
  }
}

export function saveContentPack(jsonText: string, storage?: KeyValueStorage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(CONTENT_PACK_KEY, jsonText);
  } catch {
    // 存储不可用（隐私模式、配额已满等）时忽略，不影响当前会话继续使用。
  }
}

export function loadLearningState(storage?: KeyValueStorage | null): LearningState {
  const target = resolveStorage(storage);
  if (!target) return createEmptyState();
  try {
    const raw = target.getItem(LEARNING_STATE_KEY);
    if (raw === null) return createEmptyState();
    return deserializeCachedState(JSON.parse(raw)) ?? createEmptyState();
  } catch {
    return createEmptyState();
  }
}

export function saveLearningState(state: LearningState, storage?: KeyValueStorage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(LEARNING_STATE_KEY, JSON.stringify(state));
  } catch {
    // 存储不可用（隐私模式、配额已满等）时忽略，不影响当前会话继续使用。
  }
}

/** 导入学习状态时采用文件里的设置，但仅在本地尚未保存设置时写入，本地设置优先。 */
export function saveImportedSettings(
  settings: StudySettings | undefined,
  storage?: KeyValueStorage | null,
): void {
  if (settings === undefined) return;
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    if (target.getItem(SETTINGS_KEY) === null) {
      target.setItem(SETTINGS_KEY, JSON.stringify(normalizeStudySettings(settings)));
    }
  } catch {
    // 存储不可用（隐私模式、配额已满等）时忽略，不影响当前会话继续使用。
  }
}

export function loadSettings(storage?: KeyValueStorage | null): ResolvedStudySettings {
  const target = resolveStorage(storage);
  if (!target) return DEFAULT_STUDY_SETTINGS;
  try {
    const raw = target.getItem(SETTINGS_KEY);
    if (raw === null) return DEFAULT_STUDY_SETTINGS;
    return normalizeStudySettings(JSON.parse(raw));
  } catch {
    return DEFAULT_STUDY_SETTINGS;
  }
}

export function saveSettings(
  settings: StudySettings | ResolvedStudySettings,
  storage?: KeyValueStorage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(SETTINGS_KEY, JSON.stringify(normalizeStudySettings(settings)));
  } catch {
    // 存储不可用（隐私模式、配额已满等）时忽略，不影响当前会话继续使用。
  }
}
