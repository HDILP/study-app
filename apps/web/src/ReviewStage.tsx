import type { ContentPack, LearningState, Rating, ReviewItem } from "@study-app/core";
import { MarkableAnswer } from "./MarkableAnswer";
import { maskEnglishAnswer, maskSentence } from "./cloze";
import { sentenceUnitIdForItem } from "./characterErrors";
import { CueBody, cueLabel } from "./CueView";
import { RATING_LABEL } from "./labels";

export function maskedAnswerFor(item: ReviewItem): string {
  return item.cue.kind === "meaning" ? maskEnglishAnswer(item.answer) : maskSentence(item.answer);
}

interface ReviewStageProps {
  readonly pack: ContentPack;
  readonly state: LearningState;
  readonly item: ReviewItem;
  /** 评分后揭示答案；揭示期间应传入评分时的 item 快照 */
  readonly rating: Rating | null;
  /** 未揭示时答案卡片的标签 */
  readonly clozeLabel: string;
  readonly errorMarkingEnabled: boolean;
  readonly nextReviewText: string | null;
  readonly nextButtonLabel: string;
  readonly onChooseRating: (rating: Rating) => void;
  readonly onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  readonly onNext: () => void;
}

/** 到期复习与逐篇推进共用的复习卡片：提示、挖空/答案、评分与下次复习时间。 */
export function ReviewStage({
  pack,
  state,
  item,
  rating,
  clozeLabel,
  errorMarkingEnabled,
  nextReviewText,
  nextButtonLabel,
  onChooseRating,
  onToggleCharacterError,
  onNext,
}: ReviewStageProps) {
  const revealed = rating !== null;
  const shownRating = rating === null ? null : RATING_LABEL[rating];
  const sentenceUnitId = sentenceUnitIdForItem(pack, item.unitId);
  const canMarkErrors =
    revealed &&
    rating === "wrong" &&
    errorMarkingEnabled &&
    sentenceUnitId !== null;

  return (
    <>
      <section className="cue-card" aria-label="提示">
        <p className="label">{cueLabel(item.cue)}</p>
        <CueBody cue={item.cue} />
      </section>

      <section className={`cloze-card${revealed ? " revealed" : ""}`} aria-label="答案">
        <p className="label">{revealed ? "答案" : clozeLabel}</p>
        {revealed ? (
          canMarkErrors && sentenceUnitId ? (
            <MarkableAnswer
              text={item.answer}
              sentenceUnitId={sentenceUnitId}
              state={state}
              onToggleCharacterError={onToggleCharacterError}
            />
          ) : (
            <p className="answer-text">{item.answer}</p>
          )
        ) : (
          <p className="cloze-text" aria-label="答案挖空">
            {maskedAnswerFor(item)}
          </p>
        )}
      </section>

      {shownRating === null ? (
        <div className="rating-row" role="group" aria-label="评分">
          <button
            type="button"
            className="button rating remember"
            onClick={() => onChooseRating("remember")}
          >
            记得
          </button>
          <button
            type="button"
            className="button rating forgot"
            onClick={() => onChooseRating("forgot")}
          >
            不记得
          </button>
          <button
            type="button"
            className="button rating wrong"
            onClick={() => onChooseRating("wrong")}
          >
            答错
          </button>
        </div>
      ) : (
        <div className="after-rating">
          <div className="after-rating-info">
            <p className="recorded" role="status">
              已记录：{shownRating}
            </p>
            {nextReviewText && <p className="next-review">{nextReviewText}</p>}
          </div>
          <button type="button" className="button primary" onClick={onNext}>
            {nextButtonLabel}
          </button>
        </div>
      )}

      <p className="walk-hint">
        {revealed ? "核对答案后继续。" : "在脑中回忆，再选择你的评分。"}
      </p>
    </>
  );
}
