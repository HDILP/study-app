import { useMemo, useState } from "react";
import {
  isVocabularyWork,
  type ContentPack,
  type LearningState,
  type Rating,
  type ReviewItem,
  type ReviewQueue,
} from "@study-app/core";
import { answerLabel } from "./CueView";
import { ReviewStage } from "./ReviewStage";
import { ScopeFilter } from "./ScopeFilter";
import { nextReviewLabel } from "./nextReview";
import { formatExamCountdown, type ResolvedStudySettings } from "./settings";
import { VocabKindFilter, type VocabKindSelection } from "./VocabKindFilter";

interface DueReviewProps {
  pack: ContentPack;
  state: LearningState;
  settings: ResolvedStudySettings;
  /** 由 App 统一按相同范围与设置计算的到期队列（header 积压与到期页共用） */
  queue: ReviewQueue & { mode: "due" };
  selectedUnits: readonly string[];
  onSelectedUnitsChange: (units: string[]) => void;
  vocabKind: VocabKindSelection;
  onVocabKindChange: (kind: VocabKindSelection) => void;
  onRate: (unitId: string, rating: Rating) => void;
  onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  onOpenWorks: () => void;
}

export function DueReview({
  pack,
  state,
  settings,
  queue,
  selectedUnits,
  onSelectedUnitsChange,
  vocabKind,
  onVocabKindChange,
  onRate,
  onToggleCharacterError,
  onOpenWorks,
}: DueReviewProps) {
  const activeSelectedUnits = useMemo(
    () => selectedUnits.filter((unitKey) => unitKey in pack.units),
    [pack, selectedUnits],
  );
  const hasEnglishVocabulary = useMemo(
    () => pack.works.some((work) => isVocabularyWork(work)),
    [pack],
  );
  const examText = formatExamCountdown(queue.daysUntilExam ?? null);
  const [answered, setAnswered] = useState<{ item: ReviewItem; rating: Rating } | null>(null);
  const item = queue.items[0];
  const revealed = answered !== null;
  const shown = answered?.item ?? item;
  const clozeLabel = shown ? answerLabel(shown.cue) : "";
  const nextReviewText =
    answered !== null && shown
      ? nextReviewLabel(pack, state, shown.unitId, settings.examDate)
      : null;

  function handleScopeChange(units: string[]) {
    setAnswered(null);
    onSelectedUnitsChange(units);
  }

  function handleVocabKindChange(next: VocabKindSelection) {
    setAnswered(null);
    onVocabKindChange(next);
  }

  if (!shown) {
    const filtered = activeSelectedUnits.length > 0 || vocabKind !== "all";
    return (
      <section className="due-page" aria-labelledby="due-title">
        <header className="walk-header">
          <div>
            <p className="eyebrow">到期复习</p>
            <h2 id="due-title">{filtered ? "当前范围没有到期复习" : "今天没有到期复习"}</h2>
          </div>
          <div className="due-summary">
            {examText && <span className="step-counter">{examText}</span>}
            <span className="step-counter">当前积压 {queue.backlog ?? 0}</span>
          </div>
        </header>
        <ScopeFilter
          pack={pack}
          selectedUnits={activeSelectedUnits}
          onChange={handleScopeChange}
        />
        {hasEnglishVocabulary && (
          <VocabKindFilter value={vocabKind} onChange={handleVocabKindChange} />
        )}
        <p className="empty-state">
          {filtered
            ? "所选复习范围内没有到期复习。可以调整范围或点「全部」清除筛选。"
            : "所有到期的复习单元都已完成。可以去作品列表开始新的逐篇推进。"}
        </p>
        <button type="button" className="button primary" onClick={onOpenWorks}>
          查看作品列表
        </button>
      </section>
    );
  }

  function chooseRating(value: Rating) {
    if (revealed || !item) return;
    onRate(item.unitId, value);
    setAnswered({ item, rating: value });
  }

  function goNext() {
    setAnswered(null);
  }

  const remaining = queue.items.length;
  return (
    <section className="due-page" aria-labelledby="due-title">
      <header className="walk-header">
        <div>
          <p className="eyebrow">到期复习</p>
          <h2 id="due-title">今日到期</h2>
        </div>
        <div className="due-summary">
          {examText && <span className="step-counter">{examText}</span>}
          <span className="step-counter">队列 {remaining} 个</span>
          <span className="step-counter">当前积压 {queue.backlog ?? 0}</span>
        </div>
      </header>

      <ScopeFilter
        pack={pack}
        selectedUnits={activeSelectedUnits}
        onChange={handleScopeChange}
      />
      {hasEnglishVocabulary && (
        <VocabKindFilter value={vocabKind} onChange={handleVocabKindChange} />
      )}

      {queue.pausedNew && (
        <p className="due-notice" role="status">
          积压超过每日上限（{settings.dailyCap}），先不引入新内容。
        </p>
      )}

      <ReviewStage
        pack={pack}
        state={state}
        item={shown}
        rating={answered?.rating ?? null}
        clozeLabel={clozeLabel}
        errorMarkingEnabled={settings.errorMarkingEnabled}
        nextReviewText={nextReviewText}
        nextButtonLabel="下一题"
        onChooseRating={chooseRating}
        onToggleCharacterError={onToggleCharacterError}
        onNext={goNext}
      />
    </section>
  );
}
