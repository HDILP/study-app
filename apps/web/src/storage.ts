import {
  DEFAULT_DAILY_CAP,
  createEmptyState,
  importContentPack,
  type ContentPack,
  type LearningState,
  type Rating,
  type ReviewRecord,
  type StudySettings,
} from "@study-app/core";

export const CONTENT_PACK_KEY = "study-app.pack";
export const LEARNING_STATE_KEY = "study-app.state";
export const SETTINGS_KEY = "study-app.settings";

export interface AppSettings {
  readonly examDate: string | null;
  readonly dailyCap: number;
  readonly errorMarkingEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  examDate: null,
  dailyCap: DEFAULT_DAILY_CAP,
  errorMarkingEnabled: true,
};

/** 浏览器 localStorage 的最小接口，便于在 Node 测试里注入替身。 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface StoredCharacterError {
  readonly sentenceUnitId: string;
  readonly charIndex: number;
  readonly char: string;
  readonly markedAt: string;
}

interface StoredLearningState extends LearningState {
  readonly characterErrors?: readonly StoredCharacterError[];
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
    return value as Rating;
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

function parseCharacterError(value: unknown): StoredCharacterError | null {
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

function normalizeSettings(value: unknown): AppSettings {
  if (!isRecord(value)) return DEFAULT_SETTINGS;
  const examDate =
    typeof value.examDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.examDate) && !Number.isNaN(Date.parse(value.examDate))
      ? value.examDate
      : null;
  const dailyCap =
    typeof value.dailyCap === "number" && Number.isInteger(value.dailyCap) && value.dailyCap >= 1
      ? value.dailyCap
      : DEFAULT_SETTINGS.dailyCap;
  const errorMarkingEnabled =
    typeof value.errorMarkingEnabled === "boolean"
      ? value.errorMarkingEnabled
      : DEFAULT_SETTINGS.errorMarkingEnabled;
  return { examDate, dailyCap, errorMarkingEnabled };
}

function parseLearningState(value: unknown): StoredLearningState | null {
  if (!isRecord(value) || value.schema !== "study-app/state@1") return null;
  if (!Array.isArray(value.reviews)) return null;

  const reviews: ReviewRecord[] = [];
  for (const item of value.reviews) {
    const review = parseReview(item);
    if (!review) return null;
    reviews.push(review);
  }

  if (value.characterErrors === undefined) {
    return { schema: "study-app/state@1", reviews };
  }
  if (!Array.isArray(value.characterErrors)) return null;
  const characterErrors: StoredCharacterError[] = [];
  for (const item of value.characterErrors) {
    const error = parseCharacterError(item);
    if (!error) return null;
    characterErrors.push(error);
  }
  return { schema: "study-app/state@1", reviews, characterErrors };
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
    return parseLearningState(JSON.parse(raw)) ?? createEmptyState();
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

export function loadSettings(storage?: KeyValueStorage | null): AppSettings {
  const target = resolveStorage(storage);
  if (!target) return DEFAULT_SETTINGS;
  try {
    const raw = target.getItem(SETTINGS_KEY);
    if (raw === null) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: StudySettings, storage?: KeyValueStorage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch {
    // 存储不可用（隐私模式、配额已满等）时忽略，不影响当前会话继续使用。
  }
}
