import { useEffect, useMemo, useState } from "react";
import {
  buildReviewQueue,
  resolveWalkPositionIndex,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { answerLabel } from "./CueView";
import { ReviewStage } from "./ReviewStage";
import { nextReviewLabel } from "./nextReview";
import { resolveWalkView, type WalkAnswered } from "./walkView";

interface SequentialWalkProps {
  pack: ContentPack;
  state: LearningState;
  workId: string;
  /** 从搜索「查看」进入时定位到的复习单元；定位展示不写推进位置 */
  locateUnitId?: string;
  errorMarkingEnabled: boolean;
  examDate?: string | null;
  onRate: (unitId: string, rating: Rating) => void;
  onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  onShowUnit: (workId: string, unitId: string) => void;
  onExit: () => void;
}

export function SequentialWalk({
  pack,
  state,
  workId,
  locateUnitId,
  errorMarkingEnabled,
  examDate = null,
  onRate,
  onToggleCharacterError,
  onShowUnit,
  onExit,
}: SequentialWalkProps) {
  const queue = useMemo(
    () => buildReviewQueue(pack, state, { workId }),
    [pack, state, workId],
  );
  // 起点：搜索定位到的复习单元优先，否则是上次停留的复习单元（失效时按回退规则）
  const locatedIndex =
    locateUnitId === undefined
      ? -1
      : queue.items.findIndex((item) => item.unitId === locateUnitId);
  const [index, setIndex] = useState(() =>
    locatedIndex >= 0 ? locatedIndex : resolveWalkPositionIndex(pack, state, workId),
  );
  // 定位展示不写推进位置；之后翻页照常写
  const [positionWritable, setPositionWritable] = useState(locatedIndex < 0);
  // 评分时快照当前展示的条目与提示，答案揭示期间不因 state 更新导致提示翻转
  const [answered, setAnswered] = useState<WalkAnswered | null>(null);

  const total = queue.items.length;
  const view = total > 0 ? resolveWalkView(queue.items, index, answered) : null;
  const shownUnitId = view?.item.unitId ?? null;
  const revealed = view !== null && view.rating !== null;

  // 每次展示新单元时写入位置；评分不改变位置
  useEffect(() => {
    if (shownUnitId === null || revealed || !positionWritable) return;
    onShowUnit(workId, shownUnitId);
  }, [shownUnitId, revealed, positionWritable, workId, onShowUnit]);

  if (view === null) {
    return (
      <section className="walk-page" aria-labelledby="walk-title">
        <button type="button" className="back-link" onClick={onExit}>
          ← 返回作品列表
        </button>
        <p className="empty-state">这篇作品还没有复习单元。</p>
      </section>
    );
  }

  const { shownIndex, item, rating } = view;
  const cue = item.cue;
  const isLast = answered ? answered.index + 1 >= total : shownIndex + 1 >= total;
  const clozeLabel = revealed
    ? "答案"
    : cue.kind === "meaning" && queue.work?.kind === "phrase-list"
      ? "当前短语 · 挖空"
      : answerLabel(cue);
  const nextReviewText =
    revealed ? nextReviewLabel(pack, state, item.unitId, examDate) : null;

  function chooseRating(value: Rating) {
    if (revealed) return;
    onRate(item.unitId, value);
    setAnswered({ item, index: shownIndex, rating: value });
  }

  function goNext() {
    if (isLast) {
      onExit();
      return;
    }
    setPositionWritable(true);
    setIndex(shownIndex + 1);
    setAnswered(null);
  }

  return (
    <section className="walk-page" aria-labelledby="walk-title">
      <button type="button" className="back-link" onClick={onExit}>
        ← 返回作品列表
      </button>

      <header className="walk-header">
        <div>
          <h2 id="walk-title">{queue.work.title}</h2>
          {queue.work.author && <p className="work-author">{queue.work.author}</p>}
        </div>
        <span className="step-counter" aria-label="单元位置">
          第 {shownIndex + 1} 个 / 共 {total} 个
        </span>
      </header>

      <ReviewStage
        pack={pack}
        state={state}
        item={item}
        rating={rating}
        clozeLabel={clozeLabel}
        errorMarkingEnabled={errorMarkingEnabled}
        nextReviewText={nextReviewText}
        nextButtonLabel={isLast ? "完成本篇" : "下一个"}
        onChooseRating={chooseRating}
        onToggleCharacterError={onToggleCharacterError}
        onNext={goNext}
      />
    </section>
  );
}
