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
  const queue = useMemo(
    () => buildReviewQueue(pack, state, { mode: "sequential", workId }),
    [pack, state, workId],
  );
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState<Rating | null>(null);

  const total = queue.items.length;
  const item = queue.items[index];

  if (!item) {
    return (
      <section className="walk-page">
        <button type="button" className="back-link" onClick={onExit}>
          ← 返回作品列表
        </button>
        <p className="empty-state">这篇作品没有可复习的句子。</p>
      </section>
    );
  }

  function choose(value: Rating) {
    if (rating !== null || !item) return;
    onRate(item.unitId, value);
    setRating(value);
  }

  function goNext() {
    if (index + 1 < total) {
      setIndex(index + 1);
      setRating(null);
    } else {
      onExit();
    }
  }

  const isLast = index + 1 === total;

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
        <p className="label">{item.cue.kind === "title-author" ? "首句提示" : "上一句"}</p>
        {item.cue.kind === "title-author" ? (
          <p className="cue-title">
            《{item.cue.title}》
            {item.cue.author && <span className="cue-author">{item.cue.author}</span>}
          </p>
        ) : (
          <p className="cue-text">{item.cue.text}</p>
        )}
      </section>

      <section className={`cloze-card${rating !== null ? " revealed" : ""}`} aria-label="当前句">
        <p className="label">{rating === null ? "当前句 · 整句挖空" : "答案"}</p>
        {rating === null ? (
          <p className="cloze-text" aria-label="整句挖空">
            {maskSentence(item.answer)}
          </p>
        ) : (
          <p className="answer-text">{item.answer}</p>
        )}
      </section>

      {rating === null ? (
        <div className="rating-row" role="group" aria-label="评分">
          <button type="button" className="button rating remember" onClick={() => choose("remember")}>
            记得
          </button>
          <button type="button" className="button rating forgot" onClick={() => choose("forgot")}>
            不记得
          </button>
        </div>
      ) : (
        <div className="after-rating">
          <p className="recorded" role="status">
            已记录：{RATING_LABEL[rating]}
          </p>
          <button type="button" className="button primary" onClick={goNext}>
            {isLast ? "完成本篇" : "下一句"}
          </button>
        </div>
      )}

      <p className="walk-hint">
        {rating === null ? "在脑中回忆整句，再选择你的评分。" : "核对答案后继续。"}
      </p>
    </section>
  );
}
