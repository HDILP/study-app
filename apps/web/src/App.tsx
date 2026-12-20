import { useEffect, useMemo, useState } from "react";
import {
  createEmptyState,
  importContentPack,
  listWorks,
  recordReview,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { ImportPanel } from "./ImportPanel";
import { RATING_LABEL } from "./labels";
import { SequentialWalk } from "./SequentialWalk";
import { loadSession, saveSession } from "./storage";
import { WorksPage } from "./WorksPage";

type View = { kind: "works" } | { kind: "walk"; workId: string };

export default function App() {
  const [packText, setPackText] = useState<string | null>(null);
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [state, setState] = useState<LearningState>(() => createEmptyState());
  const [view, setView] = useState<View>({ kind: "works" });
  const [showImport, setShowImport] = useState(false);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const session = loadSession();
    if (session) {
      try {
        const parsed = importContentPack(session.packJson);
        setPackText(session.packJson);
        setPack(parsed);
        setState(session.state);
      } catch {
        // 本地内容包损坏时回到导入页。
      }
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored || !pack || packText === null) return;
    saveSession({ packJson: packText, state });
  }, [restored, pack, packText, state]);

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);

  function handleImport(text: string): string | null {
    try {
      const parsed = importContentPack(text);
      setPackText(text);
      setPack(parsed);
      setView({ kind: "works" });
      setShowImport(false);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "导入失败";
    }
  }

  function handleRate(unitId: string, rating: Rating) {
    if (!pack) return;
    setState(recordReview(pack, state, unitId, rating, new Date()));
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
        {pack && (
          <div className="header-actions">
            <span className="review-count">复习记录 {state.reviews.length} 条</span>
            <button type="button" className="button ghost small" onClick={() => setShowImport(true)}>
              更换内容包
            </button>
          </div>
        )}
      </header>

      <main className="app-main">
        {!pack || showImport ? (
          <ImportPanel
            onImport={handleImport}
            onCancel={pack ? () => setShowImport(false) : undefined}
          />
        ) : view.kind === "works" ? (
          <>
            <WorksPage
              pack={pack}
              works={works}
              onOpenWork={(workId) => setView({ kind: "walk", workId })}
            />
            {state.reviews.length > 0 && (
              <details className="review-log">
                <summary>查看复习记录（{state.reviews.length}）</summary>
                <ul>
                  {[...state.reviews]
                    .reverse()
                    .slice(0, 20)
                    .map((record, index) => (
                      <li key={`${record.unitId}-${record.reviewedAt}-${index}`}>
                        <span className={`rating-pill ${record.rating}`}>
                          {RATING_LABEL[record.rating]}
                        </span>
                        <code className="log-unit">{record.unitId}</code>
                        <time dateTime={record.reviewedAt}>
                          {new Date(record.reviewedAt).toLocaleString("zh-CN")}
                        </time>
                      </li>
                    ))}
                </ul>
              </details>
            )}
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
