import { useMemo } from "react";
import type { ContentPack, LearningState, WorkSummary } from "@study-app/core";
import { buildWorkCards } from "./worksView";

interface WorksPageProps {
  pack: ContentPack;
  state: LearningState;
  works: WorkSummary[];
  onOpenWork: (workId: string) => void;
}

export function WorksPage({ pack, state, works, onOpenWork }: WorksPageProps) {
  const cards = useMemo(() => buildWorkCards(pack, state, works), [pack, state, works]);
  return (
    <section className="works-page" aria-labelledby="works-title">
      <header className="works-head">
        <h2 id="works-title" className="works-title">
          作品
        </h2>
        <a className="search-entry" href="#/search">
          搜索
        </a>
      </header>

      {cards.length === 0 && <p className="works-empty">这个内容包里还没有作品。</p>}

      <div className="work-list">
        {cards.map((card) => {
          const { work } = card;
          return (
            <article className="work-card scene-plate" key={work.id}>
              <header className="work-header">
                <div>
                  <h3>{work.title}</h3>
                  {work.author && <p className="work-author">{work.author}</p>}
                </div>
                <p className="work-meta">
                  {work.bookName} · {work.unitName}
                </p>
              </header>

              {card.isVocabulary ? (
                <ol className="work-preview entries" aria-label={`${work.title}的词条`}>
                  {card.entries.map((entry) => (
                    <li key={entry.anchor}>
                      <span className="term">{entry.term}</span>
                      <span className="meaning">{entry.meaning}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <ol className="work-preview" aria-label={`${work.title}的句子`}>
                  {card.sentences.map((sentence, index) => (
                    <li key={index}>{sentence}</li>
                  ))}
                </ol>
              )}

              <div className="work-actions">
                {card.positionLabel && (
                  <p className="work-position">上次推进到 {card.positionLabel}</p>
                )}
                <button
                  type="button"
                  className="button primary"
                  onClick={() => onOpenWork(work.id)}
                >
                  {card.positionLabel ? "继续" : "开始"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
