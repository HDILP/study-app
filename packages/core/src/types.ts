export type Rating = "remember" | "forgot" | "wrong";

export interface ReviewRecord {
  /** 复习单元 id，形如 chinese/bx1/u1/jing-ye-si/s1 */
  readonly unitId: string;
  /** ISO 8601 时间戳 */
  readonly reviewedAt: string;
  readonly rating: Rating;
}

export interface CharacterError {
  /** 所属句子的复习单元 id */
  readonly sentenceUnitId: string;
  /** 句子 text 按 Array.from 切分后的 0 基下标 */
  readonly charIndex: number;
  readonly char: string;
  /** ISO 8601 时间戳 */
  readonly markedAt: string;
}

export interface LearningState {
  readonly schema: "study-app/state@1";
  readonly reviews: readonly ReviewRecord[];
  readonly characterErrors?: readonly CharacterError[];
}

/** 学习者设置。不是复习记录，但随学习状态文件一起导出。 */
export interface StudySettings {
  /** "YYYY-MM-DD"，null/undefined 表示未设置 */
  readonly examDate?: string | null;
  /** 默认 100 */
  readonly dailyCap?: number;
  /** 默认 true */
  readonly errorMarkingEnabled?: boolean;
}

export interface BookInfo {
  readonly subject: string;
  readonly name: string;
}

export interface UnitInfo {
  readonly name: string;
}

export interface Sentence {
  readonly anchor: string;
  readonly text: string;
}

export interface Work {
  /** 完整作品 id：<科目>/<教材>/<单元>/<作品代号> */
  readonly id: string;
  readonly subject: string;
  readonly book: string;
  readonly unit: string;
  readonly title: string;
  readonly author: string;
  readonly kind: string;
  readonly sentences: readonly Sentence[];
}

export interface ContentPack {
  readonly schema: "study-app/pack@1";
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly books: Readonly<Record<string, BookInfo>>;
  readonly units: Readonly<Record<string, UnitInfo>>;
  readonly works: readonly Work[];
}

export interface WorkSummary {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly subject: string;
  readonly book: string;
  readonly unit: string;
  readonly bookName: string;
  readonly unitName: string;
  readonly sentences: readonly string[];
}

export type Cue =
  | { kind: "title-author"; title: string; author: string }
  | { kind: "previous-sentence"; text: string };

export interface ReviewItem {
  readonly unitId: string;
  readonly anchor: string;
  readonly cue: Cue;
  readonly answer: string;
}

export interface ReviewQueue {
  readonly work: WorkSummary;
  readonly items: readonly ReviewItem[];
}

export interface ReviewQueueRequest {
  readonly workId: string;
}
