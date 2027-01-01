export type Rating = "remember" | "forgot" | "wrong";

export type UnitKind =
  | "sentence"
  | "annotation"
  | "translation"
  | "word"
  | "phrase"
  | "character-error";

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

export interface WalkPosition {
  /** 完整作品 id */
  readonly workId: string;
  /** 停下的复习单元 id */
  readonly unitId: string;
  /** ISO 8601 时间戳，合并时用来比新旧 */
  readonly updatedAt: string;
}

export interface LearningState {
  readonly schema: "study-app/state@1";
  readonly reviews: readonly ReviewRecord[];
  /** 可省略；读取时按 [] 处理 */
  readonly characterErrors?: readonly CharacterError[];
  /** 可省略；每篇作品最多一条 */
  readonly walkPositions?: readonly WalkPosition[];
}

/** 复习计划：复习范围（单元键与题型）加期限。它只排「覆盖」的节奏，不改调度器。 */
export interface ReviewPlan {
  /** 单元键 "<book>/<unit>"；省略或空数组表示全部 */
  readonly units?: readonly string[];
  /** 只算这些题型；省略或空数组表示全部 */
  readonly unitKinds?: readonly UnitKind[];
  /** "YYYY-MM-DD"；null/undefined 表示不设期限 */
  readonly deadline?: string | null;
}

/** 学习者设置。不是复习记录，但随学习状态文件一起导出。所有字段可选，解析时补默认值。 */
export interface StudySettings {
  /** "YYYY-MM-DD"，null/undefined 表示未设置 */
  readonly examDate?: string | null;
  /** 默认 100 */
  readonly dailyCap?: number;
  /** 默认 true */
  readonly errorMarkingEnabled?: boolean;
  /** 复习计划；缺省表示全部范围且无期限 */
  readonly plan?: ReviewPlan;
}

export interface BookInfo {
  readonly subject: string;
  readonly name: string;
}

export interface UnitInfo {
  readonly name: string;
}

export interface Annotation {
  /** 完整注释锚点，如 "s1.a1" */
  readonly anchor: string;
  /** 被注释的字词，如 "噫吁嚱" */
  readonly term: string;
  /** 释义，如 "惊叹声。" */
  readonly text: string;
}

export interface Sentence {
  readonly anchor: string;
  readonly text: string;
  readonly annotations?: readonly Annotation[];
  /** 可选白话译文 */
  readonly translation?: string;
  /** 可选保留字段：情境默写式提示（预留不实现） */
  readonly prompt?: string;
}

export interface VocabularyEntry {
  /** "w001" 或 "p001" */
  readonly anchor: string;
  /** 单词或短语原文 */
  readonly term: string;
  /** 中文释义 */
  readonly meaning: string;
  readonly phonetic?: string;
  readonly pos?: string;
}

export interface Work {
  /** 完整作品 id：中文 <科目>/<教材>/<单元>/<作品代号>；英语 english/<教材>/<单元>/words 或 /phrases */
  readonly id: string;
  readonly subject: string;
  readonly book: string;
  readonly unit: string;
  readonly title: string;
  readonly author: string;
  readonly kind: string;
  /** 英语词表作品为 [] */
  readonly sentences: readonly Sentence[];
  /** 仅英语词表作品 */
  readonly vocabulary?: readonly VocabularyEntry[];
}

export interface Migration {
  readonly from: string;
  readonly to: string;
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
  readonly migrations: readonly Migration[];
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
  readonly kind: string;
  readonly sentences: readonly string[];
  /** 注释总数（仅中文作品） */
  readonly annotationCount: number;
  /** 带译文的句子数（仅中文作品） */
  readonly translationCount: number;
  readonly vocabulary?: readonly VocabularyEntry[];
}

export type ResolvedUnit =
  | {
      readonly kind: "sentence";
      readonly unitId: string;
      readonly anchor: string;
      readonly work: Work;
      readonly sentence: Sentence;
    }
  | {
      readonly kind: "annotation";
      readonly unitId: string;
      readonly anchor: string;
      readonly work: Work;
      readonly sentence: Sentence;
      readonly annotation: Annotation;
    }
  | {
      readonly kind: "translation";
      readonly unitId: string;
      readonly anchor: string;
      readonly work: Work;
      readonly sentence: Sentence;
    }
  | {
      readonly kind: "word" | "phrase";
      readonly unitId: string;
      readonly anchor: string;
      readonly work: Work;
      readonly entry: VocabularyEntry;
    };

export type Cue =
  | { readonly kind: "title-author"; readonly title: string; readonly author: string }
  | { readonly kind: "previous-sentence"; readonly text: string }
  | { readonly kind: "translation"; readonly text: string }
  | { readonly kind: "annotation-term"; readonly term: string; readonly sentence: string }
  | { readonly kind: "sentence-text"; readonly text: string }
  | { readonly kind: "character-error-context"; readonly sentence: string; readonly charIndex: number }
  | { readonly kind: "meaning"; readonly meaning: string };

export interface ReviewItem {
  readonly unitId: string;
  readonly anchor: string;
  readonly cue: Cue;
  readonly answer: string;
  /** 仅错字单元 */
  readonly charIndex?: number;
}

export interface ReviewScope {
  /** 教材代号 */
  readonly books?: readonly string[];
  /** 单元键 "<book>/<unit>" */
  readonly units?: readonly string[];
  /** 只保留这些类型 */
  readonly unitKinds?: readonly UnitKind[];
}

export interface SequentialQueueRequest {
  readonly mode?: "sequential";
  readonly workId: string;
  readonly now?: string | Date;
}

export interface DueQueueRequest {
  readonly mode?: "due";
  readonly now?: string | Date;
  readonly examDate?: string | null;
  /** 默认 DEFAULT_DAILY_CAP */
  readonly dailyCap?: number;
  readonly scope?: ReviewScope;
}

export type ReviewQueueRequest = SequentialQueueRequest | DueQueueRequest;

export interface ReviewQueue {
  readonly mode: "sequential" | "due";
  /** 仅逐篇推进 */
  readonly work?: WorkSummary;
  readonly items: readonly ReviewItem[];
  /** 仅到期复习：范围内已复习且已到期的单元数（不含新单元） */
  readonly backlog?: number;
  /** 仅到期复习 */
  readonly desiredRetention?: number;
  /** 仅到期复习，未设考试日期为 null */
  readonly daysUntilExam?: number | null;
  /** 仅到期复习：积压 > 每日上限时为 true，暂停引入新单元 */
  readonly pausedNew?: boolean;
}

export interface UnitSchedule {
  readonly unitId: string;
  /** ISO；新单元 dueAt = now */
  readonly dueAt: string;
  readonly lastReviewedAt: string | null;
  readonly reviewCount: number;
  readonly isNew: boolean;
}

export interface ScheduleOptions {
  readonly now?: string | Date;
  readonly examDate?: string | null;
}
