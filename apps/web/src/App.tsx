import { useMemo, useState } from "react";
import {
  importContentPack,
  listWorks,
  recordReview,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { ImportPanel, type ImportResult } from "./ImportPanel";
import { ReviewLog } from "./ReviewLog";
import { SequentialWalk } from "./SequentialWalk";
import { WorksPage } from "./WorksPage";
import {
  loadContentPack,
  loadLearningState,
  saveContentPack,
  saveLearningState,
} from "./storage";

type View = { kind: "works" } | { kind: "walk"; workId: string };

export default function App() {
  const [pack, setPack] = useState<ContentPack | null>(() => loadContentPack());
  const [state, setState] = useState<LearningState>(() => loadLearningState());
  const [view, setView] = useState<View>({ kind: "works" });

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);

  function handleImport(text: string): ImportResult {
    try {
      const nextPack = importContentPack(text);
      saveContentPack(text);
      setPack(nextPack);
      setView({ kind: "works" });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "导入失败" };
    }
  }

  function handleRate(unitId: string, rating: Rating) {
    if (!pack) return;
    const reviewedAt = new Date();
    const nextState = recordReview(pack, state, unitId, rating, reviewedAt);
    saveLearningState(nextState);
    setState(nextState);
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

      <main className="app-main">
        {!pack ? (
          <ImportPanel onImport={handleImport} />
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
