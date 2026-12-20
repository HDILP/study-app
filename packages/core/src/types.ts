export type Rating = "remember" | "forgot";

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

export interface BookInfo {
  readonly subject: string;
  readonly name: string;
}

export interface UnitInfo {
  readonly name: string;
}

export interface Annotation {
  /** 完整注释锚点，如 s1.a1 */
  readonly anchor: string;
  /** 被注释的字词 */
  readonly term: string;
  /** 释义 */
  readonly text: string;
}

export interface Sentence {
  readonly anchor: string;
  readonly text: string;
  readonly annotations?: readonly Annotation[];
  /** 可选白话译文 */
  readonly translation?: string;
}

export interface VocabularyEntry {
  /** w001 或 p001 */
  readonly anchor: string;
  /** 单词或短语原文 */
  readonly term: string;
  /** 中文释义 */
  readonly meaning: string;
  readonly phonetic?: string;
  readonly pos?: string;
}

export interface Work {
  /** 完整作品 id：<科目>/<教材>/<单元>/<作品代号>；英语为 .../words 或 .../phrases */
  readonly id: string;
  readonly subject: string;
  readonly book: string;
  readonly unit: string;
  readonly title: string;
  readonly author: string;
  readonly kind: string;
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
