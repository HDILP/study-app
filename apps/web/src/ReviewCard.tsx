import { useEffect, useRef, useState } from "react";
import type { ContentPack, LearningState, Rating, ReviewItem } from "@study-app/core";
import { answerLabel } from "./CueView";
import { revealPoint, type RevealPoint } from "./dueReviewView";
import { nextReviewLabel } from "./nextReview";
import { ReviewStage } from "./ReviewStage";

export interface RatedItem {
  readonly item: ReviewItem;
  readonly rating: Rating;
}

/** 先评分后揭示：未评分时记下当前题与评分；揭示后评分锁定，不再改写。 */
export function chooseReviewRating(
  answered: RatedItem | null,
  item: ReviewItem | null,
  rating: Rating,
): RatedItem | null {
  if (answered !== null || item === null) return answered;
  return { item, rating };
}

export interface ReviewCardState {
  /** 眼前这一题：揭示后是评分时的快照，队列随之推进也不换成下一题 */
  readonly item: ReviewItem | null;
  readonly rating: Rating | null;
  readonly revealed: boolean;
  readonly chooseRating: (rating: Rating) => void;
  readonly next: () => void;
}

/** 到期复习与直接复习共用的卡片状态：一次一题、先评分后揭示、范围变化时复位。 */
export function useReviewCardState(
  item: ReviewItem | null,
  onRate: (unitId: string, rating: Rating) => void,
  resetKey?: string | number,
): ReviewCardState {
  const [answered, setAnswered] = useState<RatedItem | null>(null);
  const [activeKey, setActiveKey] = useState(resetKey);
  if (resetKey !== activeKey) {
    setActiveKey(resetKey);
    setAnswered(null);
  }

  function chooseRating(rating: Rating) {
    const next = chooseReviewRating(answered, item, rating);
    if (next === answered || next === null || item === null) return;
    onRate(item.unitId, rating);
    setAnswered(next);
  }

  return {
    item: answered?.item ?? item,
    rating: answered?.rating ?? null,
    revealed: answered !== null,
    chooseRating,
    next: () => setAnswered(null),
  };
}

export interface ReviewCardProps {
  readonly pack: ContentPack;
  readonly state: LearningState;
  readonly item: ReviewItem;
  readonly rating: Rating | null;
  readonly examDate: string | null | undefined;
  readonly errorMarkingEnabled: boolean;
  readonly nextButtonLabel: string;
  readonly onChooseRating: (rating: Rating) => void;
  readonly onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  readonly onNext: () => void;
  /** 揭示时报告答案位置（视口归一化坐标）；回到未揭示时报告 null */
  readonly onReveal?: (at: RevealPoint | null) => void;
}

/** 复习卡片：提示、挖空或答案、评分、揭示。到期复习与直接复习共用。 */
export function ReviewCard({
  pack,
  state,
  item,
  rating,
  examDate,
  errorMarkingEnabled,
  nextButtonLabel,
  onChooseRating,
  onToggleCharacterError,
  onNext,
  onReveal,
}: ReviewCardProps) {
  const revealed = rating !== null;
  const answerRef = useRef<HTMLElement | null>(null);
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  useEffect(() => {
    const report = onRevealRef.current;
    if (!report) return;
    if (!revealed) {
      report(null);
      return;
    }
    const element = answerRef.current;
    if (!element) return;
    report(
      revealPoint(element.getBoundingClientRect(), {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    );
    // 卡片消失（队列走完）或切到下一题时收起揭示状态
    return () => {
      onRevealRef.current?.(null);
    };
  }, [revealed, item.unitId]);

  const nextReviewText = revealed ? nextReviewLabel(pack, state, item.unitId, examDate) : null;

  return (
    <ReviewStage
      pack={pack}
      state={state}
      item={item}
      rating={rating}
      clozeLabel={answerLabel(item.cue)}
      errorMarkingEnabled={errorMarkingEnabled}
      nextReviewText={nextReviewText}
      nextButtonLabel={nextButtonLabel}
      answerRef={answerRef}
      onChooseRating={onChooseRating}
      onToggleCharacterError={onToggleCharacterError}
      onNext={onNext}
    />
  );
}
