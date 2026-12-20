import { useMemo, useState } from "react";
import {
  buildReviewQueue,
  isVocabularyWork,
  type ContentPack,
  type LearningState,
  type Rating,
  type ReviewItem,
  type UnitKind,
} from "@study-app/core";
import { maskEnglishAnswer, maskSentence } from "./cloze";
import { CueBody, cueLabel } from "./CueView";
import { RATING_LABEL } from "./labels";
import { VocabKindFilter, type VocabKindSelection } from "./VocabKindFilter";

// 英语筛选只影响英语词条：选择单词或短语时仍保留中文句子、注释、翻译与错字单元。
const NON_VOCABULARY_KINDS: readonly UnitKind[] = [
  "sentence",
  "annotation",
  "translation",
  "character-error",
];

interface DueReviewProps {
  pack: ContentPack;
  state: LearningState;
  onRate: (unitId: string, rating: Rating) => void;
  onOpenWorks: () => void;
}

function maskAnswer(item: ReviewItem): string {
  return item.cue.kind === "meaning" ? maskEnglishAnswer(item.answer) : maskSentence(item.answer);
}

export function DueReview({ pack, state, onRate, onOpenWorks }: DueReviewProps) {
  const [vocabKind, setVocabKind] = useState<VocabKindSelection>("all");
  const hasEnglishVocabulary = useMemo(
    () => pack.works.some((work) => isVocabularyWork(work)),
    [pack],
  );
  const queue = useMemo(() => {
    if (vocabKind === "all") return buildReviewQueue(pack, state, {});
    return buildReviewQueue(pack, state, {
      scope: { unitKinds: [vocabKind, ...NON_VOCABULARY_KINDS] },
    });
  }, [pack, state, vocabKind]);
  const [answered, setAnswered] = useState<{ item: ReviewItem; rating: Rating } | null>(null);
  const item = queue.items[0];
  const revealed = answered !== null;
  const shown = answered?.item ?? item;
  const shownRating = answered === null ? null : RATING_LABEL[answered.rating];

  if (!shown) {
    return (
      <section className="due-page" aria-labelledby="due-title">
        <header className="walk-header">
          <div>
            <p className="eyebrow">到期复习</p>
            <h2 id="due-title">今天没有到期复习</h2>
          </div>
          <span className="step-counter">积压 {queue.backlog ?? 0}</span>
        </header>
        {hasEnglishVocabulary && (
          <VocabKindFilter value={vocabKind} onChange={changeVocabKind} />
        )}
        <p className="empty-state">所有到期的复习单元都已完成。可以去作品列表开始新的逐篇推进。</p>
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

  function changeVocabKind(next: VocabKindSelection) {
    setVocabKind(next);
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
          <span className="step-counter">队列 {remaining} 个</span>
          <span className="step-counter">积压 {queue.backlog ?? 0}</span>
        </div>
      </header>

      {hasEnglishVocabulary && <VocabKindFilter value={vocabKind} onChange={changeVocabKind} />}

      {queue.pausedNew && (
        <p className="due-notice" role="status">
          积压超过每日上限，先不引入新内容。
        </p>
      )}

      <section className="cue-card" aria-label="提示">
        <p className="label">{cueLabel(shown.cue)}</p>
        <CueBody cue={shown.cue} />
      </section>

      <section className={`cloze-card${revealed ? " revealed" : ""}`} aria-label="答案">
        <p className="label">{revealed ? "答案" : "回忆后自评"}</p>
        {revealed ? (
          <p className="answer-text">{shown.answer}</p>
        ) : (
          <p className="cloze-text" aria-label="答案挖空">
            {maskAnswer(shown)}
          </p>
        )}
      </section>

      {shownRating === null ? (
        <div className="rating-row" role="group" aria-label="评分">
          <button
            type="button"
            className="button rating remember"
            onClick={() => chooseRating("remember")}
          >
            记得
          </button>
          <button
            type="button"
            className="button rating forgot"
            onClick={() => chooseRating("forgot")}
          >
            不记得
          </button>
          <button
            type="button"
            className="button rating wrong"
            onClick={() => chooseRating("wrong")}
          >
            答错
          </button>
        </div>
      ) : (
        <div className="after-rating">
          <p className="recorded" role="status">
            已记录：{shownRating}
          </p>
          <button type="button" className="button primary" onClick={goNext}>
            下一题
          </button>
        </div>
      )}

      <p className="walk-hint">
        {revealed ? "核对答案后继续。" : "在脑中回忆，再选择你的评分。"}
      </p>
    </section>
  );
}
