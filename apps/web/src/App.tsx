import { useMemo, useState } from "react";
import {
  enumerateErrorUnits,
  importContentPack,
  listWorks,
  parseLearningState,
  reconcileLearningState,
  recordReview,
  serializeLearningState,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { CharacterErrorsPage } from "./CharacterErrorsPage";
import { toggleCharacterError } from "./characterErrors";
import { DueReview } from "./DueReview";
import { ImportPanel, type ImportResult } from "./ImportPanel";
import { ReviewLog } from "./ReviewLog";
import { SequentialWalk } from "./SequentialWalk";
import { StateTransfer } from "./StateTransfer";
import { WorksPage } from "./WorksPage";
import {
  DEFAULT_SETTINGS,
  loadContentPack,
  loadLearningState,
  loadSettings,
  saveContentPack,
  saveLearningState,
  saveSettings,
  type AppSettings,
} from "./storage";

type View =
  | { kind: "due" }
  | { kind: "works" }
  | { kind: "walk"; workId: string }
  | { kind: "errors" };

function downloadJson(fileName: string, content: string) {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [pack, setPack] = useState<ContentPack | null>(() => loadContentPack());
  const [state, setState] = useState<LearningState>(() => loadLearningState());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [view, setView] = useState<View>({ kind: "due" });

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);
  const errorCount = useMemo(
    () => (pack ? enumerateErrorUnits(pack, state).length : 0),
    [pack, state],
  );

  function handleImport(text: string): ImportResult {
    try {
      const nextPack = importContentPack(text);
      const reconciled = reconcileLearningState(nextPack, state);
      saveContentPack(text);
      if (reconciled.migrated) {
        saveLearningState(reconciled.state);
        setState(reconciled.state);
      }
      setPack(nextPack);
      setView({ kind: "due" });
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

  function handleToggleCharacterError(sentenceUnitId: string, charIndex: number) {
    if (!pack) return;
    const nextState = toggleCharacterError(pack, state, sentenceUnitId, charIndex, new Date());
    saveLearningState(nextState);
    setState(nextState);
  }

  function updateSettings(patch: Partial<AppSettings>) {
    const nextSettings = { ...settings, ...patch };
    saveSettings(nextSettings);
    setSettings(nextSettings);
  }

  function handleStateExport(): ImportResult {
    if (!pack) {
      return { ok: false, error: "请先导入内容包再导出学习状态" };
    }
    try {
      const json = serializeLearningState(state, pack, { exportedAt: new Date(), settings });
      downloadJson("learning-state.json", json);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "导出学习状态失败" };
    }
  }

  function handleStateImport(jsonText: string): ImportResult {
    try {
      const parsed = parseLearningState(jsonText);
      saveLearningState(parsed.state);
      setState(parsed.state);
      if (parsed.settings !== undefined) {
        const nextSettings: AppSettings = {
          examDate: parsed.settings.examDate ?? DEFAULT_SETTINGS.examDate,
          dailyCap: parsed.settings.dailyCap ?? DEFAULT_SETTINGS.dailyCap,
          errorMarkingEnabled:
            parsed.settings.errorMarkingEnabled ?? DEFAULT_SETTINGS.errorMarkingEnabled,
        };
        saveSettings(nextSettings);
        setSettings(nextSettings);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "导入学习状态失败" };
    }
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
        <div className="header-actions">
          {pack && <span className="review-count">复习记录 {state.reviews.length} 条</span>}
          <StateTransfer
            canExport={pack !== null}
            onExport={handleStateExport}
            onImport={handleStateImport}
          />
        </div>
      </header>

      <div className="settings-bar" role="group" aria-label="设置">
        <span className="settings-title">设置</span>
        <label className="settings-toggle">
          <input
            type="checkbox"
            checked={settings.errorMarkingEnabled}
            onChange={(event) => updateSettings({ errorMarkingEnabled: event.target.checked })}
          />
          <span>错字标记</span>
        </label>
        <span className="settings-note">
          {settings.errorMarkingEnabled
            ? "答错后可点击答案中的字标记错字"
            : "关闭后答错只重新安排整句复习"}
        </span>
      </div>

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
          <button
            type="button"
            className={`view-tab${view.kind === "errors" ? " active" : ""}`}
            onClick={() => setView({ kind: "errors" })}
          >
            错字{errorCount > 0 ? ` ${errorCount}` : ""}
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
              errorMarkingEnabled={settings.errorMarkingEnabled}
              onRate={handleRate}
              onToggleCharacterError={handleToggleCharacterError}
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
        ) : view.kind === "walk" ? (
          <SequentialWalk
            key={view.workId}
            pack={pack}
            state={state}
            workId={view.workId}
            errorMarkingEnabled={settings.errorMarkingEnabled}
            onRate={handleRate}
            onToggleCharacterError={handleToggleCharacterError}
            onExit={() => setView({ kind: "works" })}
          />
        ) : (
          <CharacterErrorsPage pack={pack} state={state} />
        )}
      </main>
    </div>
  );
}
