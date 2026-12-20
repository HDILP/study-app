import { useMemo, useState } from "react";
import {
  buildReviewQueue,
  checkClockSkew,
  daysUntilExam,
  enumerateErrorUnits,
  importContentPack,
  listWorks,
  mergeLearningStates,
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
import { SettingsPanel } from "./SettingsPanel";
import { StateTransfer, type StateImportResult } from "./StateTransfer";
import { WorksPage } from "./WorksPage";
import {
  formatExamCountdown,
  normalizeStudySettings,
  type ResolvedStudySettings,
} from "./settings.ts";
import {
  loadContentPack,
  loadLearningState,
  loadSettings,
  saveContentPack,
  saveImportedSettings,
  saveLearningState,
  saveSettings,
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
  const [settings, setSettings] = useState<ResolvedStudySettings>(() => loadSettings());
  const [view, setView] = useState<View>({ kind: "due" });
  const [dueScopeUnits, setDueScopeUnits] = useState<string[]>([]);

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);
  const examText = formatExamCountdown(daysUntilExam(new Date(), settings.examDate));
  const dueStatus = useMemo(() => {
    if (!pack) return null;
    const queue = buildReviewQueue(pack, state, {
      examDate: settings.examDate,
      dailyCap: settings.dailyCap,
    });
    return { backlog: queue.backlog ?? 0 };
  }, [pack, state, settings.examDate, settings.dailyCap]);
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
      setDueScopeUnits([]);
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

  function handleSaveSettings(next: ResolvedStudySettings) {
    saveSettings(next);
    setSettings(normalizeStudySettings(next));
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

  function handleStateImport(
    jsonText: string,
    options: { confirmSkew?: boolean } = {},
  ): StateImportResult {
    try {
      const parsed = parseLearningState(jsonText);
      const skew = checkClockSkew(parsed.state.reviews, new Date());
      if (skew.skewed && !options.confirmSkew) {
        return {
          ok: false,
          needsConfirmation: true,
          warning:
            skew.message ??
            "导入文件中的复习记录时间明显晚于本机时间，设备时钟可能不准确，请先校正时钟。",
        };
      }
      const merged = mergeLearningStates(state, parsed.state);
      saveLearningState(merged);
      setState(merged);
      saveImportedSettings(parsed.settings);
      setSettings(loadSettings());
      return skew.skewed
        ? { ok: true, warning: "已按你的确认导入，请检查设备时钟是否准确。" }
        : { ok: true };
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
          {examText && <span className="review-count">{examText}</span>}
          {pack && dueStatus && (
            <span className="review-count">当前积压 {dueStatus.backlog}</span>
          )}
          {pack && <span className="review-count">复习记录 {state.reviews.length} 条</span>}
          <StateTransfer
            canExport={pack !== null}
            onExport={handleStateExport}
            onImport={handleStateImport}
          />
        </div>
      </header>

      <SettingsPanel settings={settings} onSave={handleSaveSettings} />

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
              settings={settings}
              selectedUnits={dueScopeUnits}
              onSelectedUnitsChange={setDueScopeUnits}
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
