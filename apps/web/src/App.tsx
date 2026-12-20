import { useMemo, useState } from "react";
import {
  createEmptyState,
  importContentPack,
  listWorks,
  recordReview,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { DueReview } from "./DueReview";
import { ImportPanel, type ImportResult } from "./ImportPanel";
import { ReviewLog } from "./ReviewLog";
import { SequentialWalk } from "./SequentialWalk";
import { WorksPage } from "./WorksPage";

type View = { kind: "due" } | { kind: "works" } | { kind: "walk"; workId: string };

export default function App() {
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [state, setState] = useState<LearningState>(() => createEmptyState());
  const [view, setView] = useState<View>({ kind: "due" });

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);

  function handleImport(text: string): ImportResult {
    try {
      setPack(importContentPack(text));
      setView({ kind: "due" });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "导入失败" };
    }
  }

  function handleRate(unitId: string, rating: Rating) {
    if (!pack) return;
    const reviewedAt = new Date();
    setState((current) => recordReview(pack, current, unitId, rating, reviewedAt));
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <h1>复习</h1>
          {pack && (
            <p className="pack-meta">
              {pack.name} · v{pack.version} · {pack.license}
            </p>
          )}
        </div>
        {pack && <span className="review-count">复习记录 {state.reviews.length} 条</span>}
      </header>

      {pack && (
        <nav className="view-nav" aria-label="视图">
          <button
            type="button"
            className={`view-tab${view.kind === "due" ? " active" : ""}`}
            onClick={() => setView({ kind: "due" })}
          >
            到期复习
          </button>
          <button
            type="button"
            className={`view-tab${view.kind === "works" || view.kind === "walk" ? " active" : ""}`}
            onClick={() => setView({ kind: "works" })}
          >
            作品列表
          </button>
        </nav>
      )}

      <main className="app-main">
        {!pack ? (
          <ImportPanel onImport={handleImport} />
        ) : view.kind === "due" ? (
          <>
            <DueReview
              pack={pack}
              state={state}
              onRate={handleRate}
              onOpenWorks={() => setView({ kind: "works" })}
            />
            {state.reviews.length > 0 && <ReviewLog reviews={state.reviews} />}
          </>
        ) : view.kind === "works" ? (
          <>
            <WorksPage
              pack={pack}
              works={works}
              onOpenWork={(workId) => setView({ kind: "walk", workId })}
            />
            {state.reviews.length > 0 && <ReviewLog reviews={state.reviews} />}
          </>
        ) : (
          <SequentialWalk
            key={view.workId}
            pack={pack}
            state={state}
            workId={view.workId}
            onRate={handleRate}
            onExit={() => setView({ kind: "works" })}
          />
        )}
      </main>
    </div>
  );
}
