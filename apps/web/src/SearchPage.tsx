import { useMemo, useState } from "react";
import type { ContentPack, LearningState, Rating, ReviewItem } from "@study-app/core";
import { ReviewCard, useReviewCardState } from "./ReviewCard";
import {
  emptySearchMessage,
  filterSearchHitsByBook,
  findReviewItem,
  groupSearchHits,
  searchBookOptions,
  searchHitMeta,
  searchPack,
  type SearchHit,
} from "./search";

interface SearchPageProps {
  pack: ContentPack;
  state: LearningState;
  errorMarkingEnabled: boolean;
  examDate?: string | null;
  onRate: (unitId: string, rating: Rating) => void;
  onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
  /** 跳到作品；unitId 命中时定位到该复习单元，null 时按作品自身起点进入 */
  onView: (workId: string, unitId: string | null) => void;
}

interface DirectReview {
  readonly item: ReviewItem;
  readonly unitId: string;
}

export function SearchPage({
  pack,
  state,
  errorMarkingEnabled,
  examDate = null,
  onRate,
  onToggleCharacterError,
  onView,
}: SearchPageProps) {
  const [query, setQuery] = useState("");
  const [book, setBook] = useState("");
  const [reviewing, setReviewing] = useState<DirectReview | null>(null);

  const books = useMemo(() => searchBookOptions(pack), [pack]);
  const hits = useMemo(() => searchPack(pack, query), [pack, query]);
  const filtered = useMemo(
    () => filterSearchHitsByBook(hits, book || null),
    [hits, book],
  );
  const groups = useMemo(() => groupSearchHits(filtered), [filtered]);
  const emptyMessage = emptySearchMessage(query, book !== "" && hits.length > 0);
  const card = useReviewCardState(reviewing?.item ?? null, onRate, reviewing?.unitId ?? "");

  function startDirectReview(hit: SearchHit) {
    if (hit.unitId === null) return;
    const item = findReviewItem(pack, state, hit.unitId);
    if (!item) return;
    setReviewing({ item, unitId: hit.unitId });
  }

  function finishReview() {
    card.next();
    setReviewing(null);
  }

  return (
    <section className="review-page search-page" aria-labelledby="search-title">
      <header className="review-head">
        <h1 id="search-title" className="review-title">
          {reviewing ? "直接复习" : "搜索"}
        </h1>
      </header>

      {reviewing ? (
        <div className="search-review">
          <button type="button" className="back-link" onClick={() => setReviewing(null)}>
            ← 返回结果
          </button>
          <ReviewCard
            pack={pack}
            state={state}
            item={card.item ?? reviewing.item}
            rating={card.rating}
            examDate={examDate}
            errorMarkingEnabled={errorMarkingEnabled}
            nextButtonLabel="完成"
            onChooseRating={card.chooseRating}
            onToggleCharacterError={onToggleCharacterError}
            onNext={finishReview}
          />
        </div>
      ) : (
        <>
          <div className="search-controls">
            <input
              className="search-input scene-plate"
              type="search"
              value={query}
              aria-label="搜索内容"
              placeholder="搜索"
              onChange={(event) => setQuery(event.target.value)}
            />
            <label className="search-filter">
              <span>教材</span>
              <select value={book} onChange={(event) => setBook(event.target.value)}>
                <option value="">全部</option>
                {books.map((option) => (
                  <option key={option.book} value={option.book}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {groups.length === 0 ? (
            emptyMessage !== null && <p className="review-empty">{emptyMessage}</p>
          ) : (
            groups.map((group) => (
              <section
                key={group.kind}
                className="search-group"
                aria-labelledby={`search-group-${group.kind}`}
              >
                <h2 id={`search-group-${group.kind}`} className="search-group-title">
                  {group.label}
                </h2>
                <ul className="search-hit-list">
                  {group.hits.map((hit, index) => (
                    <li
                      key={`${hit.workId}-${hit.unitId ?? "work"}-${index}`}
                      className="search-hit scene-plate"
                    >
                      <p className="search-hit-text">{hit.text}</p>
                      {hit.context !== null && (
                        <p className="search-hit-context">{hit.context}</p>
                      )}
                      <p className="search-hit-meta">{searchHitMeta(hit)}</p>
                      <div className="search-hit-actions">
                        <button
                          type="button"
                          className="button ghost"
                          onClick={() => onView(hit.workId, hit.unitId)}
                        >
                          查看
                        </button>
                        <button
                          type="button"
                          className="button ghost"
                          disabled={hit.unitId === null}
                          onClick={() => startDirectReview(hit)}
                        >
                          直接复习
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </section>
  );
}
