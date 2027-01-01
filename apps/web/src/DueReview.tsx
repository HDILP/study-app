import { useMemo } from "react";
import type { ContentPack, LearningState, Rating, ReviewQueue } from "@study-app/core";
import { ReviewCard, useReviewCardState } from "./ReviewCard";
import type { VocabKindSelection } from "./VocabKindFilter";
import { scopeSummaryText, type RevealPoint } from "./dueReviewView";
import { formatExamCountdown, type ResolvedStudySettings } from "./settings";

interface DueReviewProps {
  pack: ContentPack;
  state: LearningState;
  settings: ResolvedStudySettings;
  /** 由 App 统一按相同范围与设置计算的到期队列 */
  queue: ReviewQueue & { mode: "due" };
  /** 计划的范围：只读，改范围去计划页 */
  selectedUnits: readonly string[];
  /** 计划里的题型：只读，改题型去计划页 */
  vocabKind: VocabKindSelection;
  onRate: (unitId: string, rating: Rating) => void;
  onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  /** 答案揭示时报告位置（视口归一化）；收起时报告 null */
  onReveal?: (at: RevealPoint | null) => void;
}

export function DueReview({
  pack,
  state,
  settings,
  queue,
  selectedUnits,
  vocabKind,
  onRate,
  onToggleCharacterError,
  onReveal,
}: DueReviewProps) {
  const activeSelectedUnits = useMemo(
    () => selectedUnits.filter((unitKey) => unitKey in pack.units),
    [pack, selectedUnits],
  );
  const examText = formatExamCountdown(queue.daysUntilExam ?? null);
  const remaining = queue.items.length;
  const backlog = queue.backlog ?? 0;
  const filtered = activeSelectedUnits.length > 0 || vocabKind !== "all";
  const resetKey = `${activeSelectedUnits.join(",")}|${vocabKind}`;
  const card = useReviewCardState(queue.items[0] ?? null, onRate, resetKey);

  return (
    <section className="review-page due-page" aria-labelledby="due-title">
      <header className="review-head">
        <h1 id="due-title" className="review-title">
          到期复习
        </h1>
        <div className="review-metrics">
          {examText && <span className="review-metric">{examText}</span>}
          <span className="review-metric">剩余 {remaining}</span>
          <span className="review-metric">积压 {backlog}</span>
          <a className="review-metric plan-scope-link" href="#/plan">
            范围：{scopeSummaryText(pack, activeSelectedUnits, vocabKind)}
          </a>
        </div>
      </header>

      {queue.pausedNew && (
        <p className="review-notice" role="status">
          积压超过每日上限（{settings.dailyCap}），暂停引入新内容
        </p>
      )}

      {card.item ? (
        <ReviewCard
          pack={pack}
          state={state}
          item={card.item}
          rating={card.rating}
          examDate={settings.examDate}
          errorMarkingEnabled={settings.errorMarkingEnabled}
          nextButtonLabel="下一题"
          onChooseRating={card.chooseRating}
          onToggleCharacterError={onToggleCharacterError}
          onNext={card.next}
          onReveal={onReveal}
        />
      ) : (
        <p className="review-empty">
          {filtered ? "所选范围内没有到期复习" : "今天没有到期复习"}
        </p>
      )}
    </section>
  );
}
