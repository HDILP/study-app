import { useMemo, useState } from "react";
import {
  buildReviewQueue,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { MarkableAnswer } from "./MarkableAnswer";
import { maskEnglishAnswer, maskSentence } from "./cloze";
import { sentenceUnitIdForItem } from "./characterErrors";
import { CueBody, answerLabel, cueLabel } from "./CueView";
import { RATING_LABEL } from "./labels";

interface SequentialWalkProps {
  pack: ContentPack;
  state: LearningState;
  workId: string;
  errorMarkingEnabled: boolean;
  onRate: (unitId: string, rating: Rating) => void;
  onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  onExit: () => void;
}

export function SequentialWalk({
  pack,
  state,
  workId,
  errorMarkingEnabled,
  onRate,
  onToggleCharacterError,
  onExit,
}: SequentialWalkProps) {
  const queue = useMemo(
    () => buildReviewQueue(pack, state, { workId }),
    [pack, state, workId],
  );
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState<Rating | null>(null);

  const total = queue.items.length;
  if (total === 0) {
    return (
      <section className="walk-page" aria-labelledby="walk-title">
        <button type="button" className="back-link" onClick={onExit}>
          ← 返回作品列表
        </button>
        <p className="empty-state">这篇作品还没有复习单元。</p>
      </section>
    );
  }
  const item = queue.items[Math.min(index, total - 1)]!;
  const cue = item.cue;
  const shownRating = rating === null ? null : RATING_LABEL[rating];
  const revealed = shownRating !== null;
  const isLast = index + 1 >= total;
  const sentenceUnitId = sentenceUnitIdForItem(pack, item.unitId);
  const canMarkErrors = rating === "wrong" && errorMarkingEnabled && sentenceUnitId !== null;
  const clozeLabel = revealed
    ? "答案"
    : cue.kind === "meaning" && queue.work?.kind === "phrase-list"
      ? "当前短语 · 挖空"
      : answerLabel(cue);

  function chooseRating(value: Rating) {
    if (revealed) return;
    onRate(item.unitId, value);
    setRating(value);
  }

  function goNext() {
    if (isLast) {
      onExit();
      return;
    }
    setIndex(index + 1);
    setRating(null);
  }

  return (
    <section className="walk-page" aria-labelledby="walk-title">
      <button type="button" className="back-link" onClick={onExit}>
        ← 返回作品列表
      </button>

      <header className="walk-header">
        <div>
          <p className="eyebrow">逐篇推进</p>
          <h2 id="walk-title">{queue.work.title}</h2>
          {queue.work.author && <p className="work-author">{queue.work.author}</p>}
        </div>
        <span className="step-counter" aria-label="单元位置">
          第 {index + 1} 个 / 共 {total} 个
        </span>
      </header>

      <section className="cue-card" aria-label="提示">
        <p className="label">{cueLabel(cue)}</p>
        <CueBody cue={cue} />
      </section>

      <section className={`cloze-card${revealed ? " revealed" : ""}`} aria-label="当前内容">
        <p className="label">{clozeLabel}</p>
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
            {cue.kind === "meaning" ? maskEnglishAnswer(item.answer) : maskSentence(item.answer)}
          </p>
        )}
      </section>

      {shownRating === null ? (
        <div className="rating-row" role="group" aria-label="评分">
          <button type="button" className="button rating remember" onClick={() => chooseRating("remember")}>
            记得
          </button>
          <button type="button" className="button rating forgot" onClick={() => chooseRating("forgot")}>
            不记得
          </button>
          <button type="button" className="button rating wrong" onClick={() => chooseRating("wrong")}>
            答错
          </button>
        </div>
      ) : (
        <div className="after-rating">
          <p className="recorded" role="status">
            已记录：{shownRating}
          </p>
          <button type="button" className="button primary" onClick={goNext}>
            {isLast ? "完成本篇" : "下一个"}
          </button>
        </div>
      )}

      <p className="walk-hint">
        {revealed ? "核对答案后继续。" : "在脑中回忆，再选择你的评分。"}
      </p>
    </section>
  );
}
