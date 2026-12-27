import { useEffect, useMemo, useRef, useState } from "react";
import {
  daysUntilExam,
  enumerateErrorUnits,
  listWorks,
  recordReview,
  serializeLearningState,
  type ContentPack,
  type LearningState,
  type Rating,
} from "@study-app/core";
import { CharacterErrorsPage } from "./CharacterErrorsPage";
import { ScenePreview, readScenePreview } from "./scene/ScenePreview";
import { toggleCharacterError } from "./characterErrors";
import { DueReview } from "./DueReview";
import { ImportPanel, type ImportResult } from "./ImportPanel";
import { ReviewLog } from "./ReviewLog";
import { SequentialWalk } from "./SequentialWalk";
import { SettingsPanel } from "./SettingsPanel";
import { StateTransfer, type StateImportResult } from "./StateTransfer";
import { WorksPage } from "./WorksPage";
import { buildDueQueue, type VocabKindSelection } from "./dueQueue";
import { preparePackImport } from "./packImport";
import {
  formatExamCountdown,
  normalizeStudySettings,
  type ResolvedStudySettings,
} from "./settings";
import { importLearningStateText } from "./stateImport";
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
  // 延迟回收，避免部分浏览器在下载开始前就丢失 blob URL
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function App() {
  const preview = readScenePreview(typeof window === "undefined" ? "" : window.location.search);
  if (preview) {
    return (
      <ScenePreview
        initial={preview.initial}
        quality={preview.quality}
        forceFallback={preview.forceFallback}
      />
    );
  }
  return <AppShell />;
}

function AppShell() {
  const [pack, setPack] = useState<ContentPack | null>(() => loadContentPack());
  const [state, setState] = useState<LearningState>(() => loadLearningState());
  const stateRef = useRef(state);
  const [settings, setSettings] = useState<ResolvedStudySettings>(() => loadSettings());
  const [view, setView] = useState<View>({ kind: "due" });
  const [dueScopeUnits, setDueScopeUnits] = useState<string[]>([]);
  const [vocabKind, setVocabKind] = useState<VocabKindSelection>("all");
  const [showImport, setShowImport] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  function commitState(nextState: LearningState) {
    stateRef.current = nextState;
    saveLearningState(nextState);
    setState(nextState);
  }

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);
  const examText = formatExamCountdown(daysUntilExam(new Date(), settings.examDate));
  const dueQueue = useMemo(() => {
    if (!pack) return null;
    return buildDueQueue(pack, state, settings, dueScopeUnits, vocabKind, new Date());
  }, [pack, state, settings, dueScopeUnits, vocabKind]);
  const errorCount = useMemo(
    () => (pack ? enumerateErrorUnits(pack, state).length : 0),
    [pack, state],
  );

  function handleImport(text: string): ImportResult {
    try {
      const prepared = preparePackImport(stateRef.current, text);
      saveContentPack(text);
      if (prepared.migrated) {
        commitState(prepared.state);
      }
      setPack(prepared.pack);
      setDueScopeUnits([]);
      setVocabKind("all");
      setShowImport(false);
      setView({ kind: "due" });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "导入失败" };
    }
  }

  function handleRate(unitId: string, rating: Rating) {
    if (!pack) return;
    // 使用同步更新的 stateRef，避免连续操作读到闭包里的过期状态
    const nextState = recordReview(pack, stateRef.current, unitId, rating, new Date());
    commitState(nextState);
  }

  function handleToggleCharacterError(sentenceUnitId: string, charIndex: number) {
    if (!pack) return;
    const nextState = toggleCharacterError(
      pack,
      stateRef.current,
      sentenceUnitId,
      charIndex,
      new Date(),
    );
    commitState(nextState);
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
      const json = serializeLearningState(stateRef.current, pack, {
        exportedAt: new Date(),
        settings,
      });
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
    const outcome = importLearningStateText(
      pack,
      stateRef.current,
      jsonText,
      new Date(),
      options,
    );
    if (!outcome.ok) {
      if ("needsConfirmation" in outcome) {
        return { ok: false, needsConfirmation: true, warning: outcome.warning };
      }
      return { ok: false, error: outcome.error };
    }
    commitState(outcome.state);
    saveImportedSettings(outcome.settings);
    setSettings(loadSettings());
    return outcome.warning !== undefined
      ? { ok: true, warning: outcome.warning }
      : { ok: true };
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
          {pack && dueQueue && (
            <span className="review-count">当前积压 {dueQueue.backlog ?? 0}</span>
          )}
          {pack && <span className="review-count">复习记录 {state.reviews.length} 条</span>}
          {pack && (
            <button
              type="button"
              className="button secondary small"
              aria-expanded={showImport}
              onClick={() => setShowImport((open) => !open)}
            >
              {showImport ? "收起内容包导入" : "导入 / 更新内容包"}
            </button>
          )}
          <StateTransfer
            canExport={pack !== null}
            onExport={handleStateExport}
            onImport={handleStateImport}
          />
        </div>
      </header>

      <SettingsPanel settings={settings} onSave={handleSaveSettings} />

      {pack && !showImport && (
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
        {!pack || showImport ? (
          <ImportPanel
            onImport={handleImport}
            onCancel={pack ? () => setShowImport(false) : undefined}
          />
        ) : view.kind === "due" ? (
          <>
            {dueQueue && (
              <DueReview
                pack={pack}
                state={state}
                settings={settings}
                queue={dueQueue}
                selectedUnits={dueScopeUnits}
                onSelectedUnitsChange={setDueScopeUnits}
                vocabKind={vocabKind}
                onVocabKindChange={setVocabKind}
                onRate={handleRate}
                onToggleCharacterError={handleToggleCharacterError}
                onOpenWorks={() => setView({ kind: "works" })}
              />
            )}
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
            examDate={settings.examDate}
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
