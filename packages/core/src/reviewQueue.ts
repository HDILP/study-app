import { listWorks } from "./contentPack.ts";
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

export function buildReviewQueue(
  pack: ContentPack,
  _state: LearningState,
  request: ReviewQueueRequest,
): ReviewQueue {
  const work = pack.works.find((candidate) => candidate.id === request.workId);
  if (!work) {
    throw new ReviewQueueError(`找不到作品：${request.workId}`);
  }
  const summary = listWorks(pack).find((candidate) => candidate.id === work.id)!;

  const items: ReviewItem[] = work.sentences.map((sentence, index) => {
    const previous = index > 0 ? work.sentences[index - 1] : undefined;
    const cue = previous
      ? ({ kind: "previous-sentence", text: previous.text } as const)
      : ({ kind: "title-author", title: work.title, author: work.author } as const);
    return {
      unitId: `${work.id}/${sentence.anchor}`,
      anchor: sentence.anchor,
      cue,
      answer: sentence.text,
    };
  });

  return { work: summary, items };
}
