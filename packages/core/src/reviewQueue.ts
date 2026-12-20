import { findWork, summarizeWork, unitIdFor } from "./contentPack.ts";
import type {
  ContentPack,
  LearningState,
  ReviewItem,
  ReviewQueue,
  ReviewQueueRequest,
} from "./types.ts";

export class ReviewQueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewQueueError";
  }
}

// 逐篇推进固定从第一句开始，因此当前队列不读取学习状态；
// 到期复习接入后会复用同一接缝，从学习状态选出队列。
export function buildReviewQueue(
  pack: ContentPack,
  _state: LearningState,
  request: ReviewQueueRequest,
): ReviewQueue {
  const work = findWork(pack, request.workId);
  if (!work) {
    throw new ReviewQueueError(`找不到作品：${request.workId}`);
  }

  const items: ReviewItem[] = work.sentences.map((sentence, index) => {
    const previous = index > 0 ? work.sentences[index - 1] : undefined;
    const cue = previous
      ? ({ kind: "previous-sentence", text: previous.text } as const)
      : ({ kind: "title-author", title: work.title, author: work.author } as const);
    return {
      unitId: unitIdFor(work, sentence.anchor),
      anchor: sentence.anchor,
      cue,
      answer: sentence.text,
    };
  });

  return { work: summarizeWork(pack, work), items };
}
