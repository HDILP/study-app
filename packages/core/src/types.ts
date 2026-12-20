export type Rating = "remember" | "forgot";

export interface ReviewRecord {
  /** 复习单元 id，形如 chinese/bx1/u1/jing-ye-si/s1 */
  unitId: string;
  /** ISO 8601 时间戳 */
  reviewedAt: string;
  rating: Rating;
}

export interface LearningState {
  schema: "study-app/state@1";
  reviews: ReviewRecord[];
}

export interface BookInfo {
  subject: string;
  name: string;
}

export interface UnitInfo {
  name: string;
}

export interface Sentence {
  anchor: string;
  text: string;
}

export interface Work {
  /** 完整作品 id：<科目>/<教材>/<单元>/<作品代号> */
  id: string;
  slug: string;
  subject: string;
  book: string;
  unit: string;
  title: string;
  author: string;
  kind: string;
  sentences: Sentence[];
}

export interface ContentPack {
  schema: "study-app/pack@1";
  id: string;
  name: string;
  version: string;
  license: string;
  books: Record<string, BookInfo>;
  units: Record<string, UnitInfo>;
  works: Work[];
}

export interface WorkSummary {
  id: string;
  title: string;
  author: string;
  kind: string;
  subject: string;
  book: string;
  unit: string;
  bookName: string;
  unitName: string;
  sentences: string[];
}

export type Cue =
  | { kind: "title-author"; title: string; author: string }
  | { kind: "previous-sentence"; text: string };

export interface ReviewItem {
  unitId: string;
  anchor: string;
  cue: Cue;
  answer: string;
}

export interface ReviewQueue {
  work: WorkSummary;
  items: ReviewItem[];
}

export interface SequentialWalkRequest {
  mode: "sequential";
  workId: string;
}

export type ReviewQueueRequest = SequentialWalkRequest;
