import { useMemo, useState } from "react";
import {
  buildReviewQueue,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { maskSentence } from "./cloze";
import { RATING_LABEL } from "./labels";

interface SequentialWalkProps {
  pack: ContentPack;
  state: LearningState;
  workId: string;
  onRate: (unitId: string, rating: Rating) => void;
  onExit: () => void;
}

export function SequentialWalk({ pack, state, workId, onRate, onExit }: SequentialWalkProps) {
  const queue = useMemo(() => buildReviewQueue(pack, state, { workId }), [pack, state, workId]);
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState<Rating | null>(null);

  const total = queue.items.length;
  const item = queue.items[index]!;
  const cue = item.cue;
  const shownRating = rating === null ? null : RATING_LABEL[rating];
  const revealed = shownRating !== null;
  const isLast = index + 1 === total;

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
        <span className="step-counter" aria-label="本句位置">
          第 {index + 1} 句 / 共 {total} 句
        </span>
      </header>

      <section className="cue-card" aria-label="提示">
        <p className="label">{cue.kind === "title-author" ? "首句提示" : "上一句"}</p>
        {cue.kind === "title-author" ? (
          <p className="cue-title">
            《{cue.title}》
            {cue.author && <span className="cue-author">{cue.author}</span>}
          </p>
        ) : (
          <p className="cue-text">{cue.text}</p>
        )}
      </section>

      <section className={`cloze-card${revealed ? " revealed" : ""}`} aria-label="当前句">
        <p className="label">{revealed ? "答案" : "当前句 · 整句挖空"}</p>
        {revealed ? (
          <p className="answer-text">{item.answer}</p>
        ) : (
          <p className="cloze-text" aria-label="整句挖空">
            {maskSentence(item.answer)}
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
        </div>
      ) : (
        <div className="after-rating">
          <p className="recorded" role="status">
            已记录：{shownRating}
          </p>
          <button type="button" className="button primary" onClick={goNext}>
            {isLast ? "完成本篇" : "下一句"}
          </button>
        </div>
      )}

      <p className="walk-hint">
        {revealed ? "核对答案后继续。" : "在脑中回忆整句，再选择你的评分。"}
      </p>
    </section>
  );
}
