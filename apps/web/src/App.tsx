import { useEffect, useMemo, useRef, useState } from "react";
import {
  listWorks,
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
import { PlanPage } from "./PlanPage";
import { ReviewLog } from "./ReviewLog";
import { SceneLayer } from "./scene/SceneLayer";
import { SearchPage } from "./SearchPage";
import { SequentialWalk } from "./SequentialWalk";
import { SettingsPanel } from "./SettingsPanel";
import { StartEmpty, StartPage } from "./StartPage";
import { StateTransfer, type StateImportResult } from "./StateTransfer";
import { WorksPage } from "./WorksPage";
import { buildDueQueue } from "./dueQueue";
import type { RevealPoint } from "./dueReviewView";
import { planWithUnits, planWithVocabKind, vocabKindForPlan } from "./planView";
import { preparePackImport } from "./packImport";
import { START_ROUTE, parseRoute, routeHref, routeScene, type Route } from "./route";
import {
  normalizeStudySettings,
  type ResolvedStudySettings,
} from "./settings";
import { importLearningStateText } from "./stateImport";
import { buildStartPageData } from "./startPage";
import { installNavDirection, type NavDirection } from "./transition/navDirection";
import { PageTransitionStage } from "./transition/PageTransitionStage";
import { createTimeline, type TransitionTimeline } from "./transition/timeline";
import { recordWalkPosition } from "./walkPosition";
import {
  loadContentPack,
  loadLearningState,
  loadSettings,
  saveContentPack,
  saveImportedSettings,
  saveLearningState,
  saveSettings,
} from "./storage";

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

function readHash(): string {
  return typeof window === "undefined" ? "" : window.location.hash;
}

export default function App() {
  const [pack, setPack] = useState<ContentPack | null>(() => loadContentPack());
  const [state, setState] = useState<LearningState>(() => loadLearningState());
  const stateRef = useRef(state);
  const [settings, setSettings] = useState<ResolvedStudySettings>(() => loadSettings());
  const [route, setRoute] = useState<Route>(() => parseRoute(readHash()));
  // 这次导航是前进还是后退：镜头不动的路由对（设置 ↔ 导入导出）据此决定位移方向
  const [navDirection, setNavDirection] = useState<NavDirection>("forward");
  // 到期复习揭示答案时亮一下场景：seq 每次揭示自增，作为 SceneLayer 的 revealKey
  const [reviewReveal, setReviewReveal] = useState<{ seq: number; at: RevealPoint } | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    // 打开应用默认到起始页：空 hash 或认不出的 hash 规范成 #/
    const initial = readHash();
    const normalized = routeHref(parseRoute(initial));
    if (initial !== normalized) {
      // 条目上已有的状态原样保留：历史方向的序号就存在里面
      window.history.replaceState(window.history.state, "", normalized);
    }
    // 历史方向追踪器先装上：它的监听先于下面的 hashchange，方向在换页前就备好了
    const tracker = installNavDirection();
    const onHashChange = () => {
      setNavDirection(tracker.direction());
      setRoute(parseRoute(readHash()));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      tracker.dispose();
    };
  }, []);

  function navigate(next: Route) {
    const href = routeHref(next);
    if (window.location.hash !== href) {
      window.location.hash = href;
    }
    // 推入新条目：按前进。过渡在这次渲染里就规划，hashchange 随后才到
    setNavDirection("forward");
    setRoute(next);
  }

  function commitState(nextState: LearningState) {
    stateRef.current = nextState;
    saveLearningState(nextState);
    setState(nextState);
  }

  const works = useMemo(() => (pack ? listWorks(pack) : []), [pack]);
  const routeKey = routeHref(route);
  // 每次路由变化建一条时间线：页面图层与场景镜头共用同一个起点、时长与进度函数
  const [transition, setTransition] = useState<TransitionTimeline | null>(null);
  const plannedRouteKeyRef = useRef(routeKey);
  if (plannedRouteKeyRef.current !== routeKey) {
    plannedRouteKeyRef.current = routeKey;
    setTransition((prev) => createTimeline((prev?.id ?? 0) + 1));
  }
  useEffect(() => {
    setReviewReveal(null);
  }, [routeKey]);
  const dueQueue = useMemo(() => {
    if (!pack) return null;
    return buildDueQueue(
      pack,
      state,
      settings,
      settings.plan.units,
      vocabKindForPlan(settings.plan.unitKinds),
      new Date(),
    );
  }, [pack, state, settings]);
  const startData = useMemo(
    () => (pack ? buildStartPageData(pack, state, settings, new Date()) : null),
    [pack, state, settings],
  );

  function handleImport(text: string): ImportResult {
    try {
      const prepared = preparePackImport(stateRef.current, text);
      saveContentPack(text);
      if (prepared.migrated) {
        commitState(prepared.state);
      }
      setPack(prepared.pack);
      navigate(START_ROUTE);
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

  function handleReviewReveal(at: RevealPoint | null) {
    setReviewReveal((prev) =>
      at === null
        ? prev === null
          ? prev
          : null
        : { seq: (prev?.seq ?? 0) + 1, at },
    );
  }

  function handleShowUnit(workId: string, unitId: string) {
    const nextState = recordWalkPosition(stateRef.current, workId, unitId, new Date());
    if (nextState !== stateRef.current) {
      commitState(nextState);
    }
  }

  function handleSaveSettings(next: ResolvedStudySettings) {
    saveSettings(next);
    setSettings(normalizeStudySettings(next));
  }

  function handlePlanChange(plan: ResolvedStudySettings["plan"]) {
    const next = normalizeStudySettings({ ...settings, plan });
    saveSettings(next);
    setSettings(next);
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

  const stateTransfer = (
    <StateTransfer
      canExport={pack !== null}
      onExport={handleStateExport}
      onImport={handleStateImport}
    />
  );
  const reviewLog = state.reviews.length > 0 && <ReviewLog reviews={state.reviews} />;

  /** 一页的内容。过渡期间退场页与进场页各渲染一次，各用各的路由。 */
  function renderPage(pageRoute: Route) {
    return pageRoute.kind === "start" ? (
      pack && startData ? (
        <StartPage pack={pack} data={startData} />
      ) : (
        <StartEmpty />
      )
    ) : (
      <div className="app-shell">
        <div className="page-bar">
          {/* 逐篇推进从作品列表进来，返回也回作品列表；其余页面回起始页。单一一处返回。 */}
          {pageRoute.kind === "walk" ? (
            <a className="back-link" href="#/works">
              ← 作品列表
            </a>
          ) : (
            <a className="back-link" href="#/">
              ← 起始页
            </a>
          )}
        </div>
        {/* 到期复习走深色场景样式；其余页面直接落在深色场景里 */}
        <main className={pageRoute.kind === "due" ? "due-main" : "page-main"}>
          {pageRoute.kind === "due" && pack && dueQueue && (
            <>
              <DueReview
                pack={pack}
                state={state}
                settings={settings}
                queue={dueQueue}
                selectedUnits={settings.plan.units}
                onSelectedUnitsChange={(units) => handlePlanChange(planWithUnits(settings.plan, units))}
                vocabKind={vocabKindForPlan(settings.plan.unitKinds)}
                onVocabKindChange={(kind) => handlePlanChange(planWithVocabKind(settings.plan, kind))}
                onRate={handleRate}
                onToggleCharacterError={handleToggleCharacterError}
                onReveal={handleReviewReveal}
              />
              {reviewLog}
            </>
          )}
          {pageRoute.kind === "works" && pack && (
            <WorksPage
              pack={pack}
              state={state}
              works={works}
              onOpenWork={(workId) => navigate({ kind: "walk", workId })}
            />
          )}
          {pageRoute.kind === "search" && pack && (
            <SearchPage
              pack={pack}
              state={state}
              errorMarkingEnabled={settings.errorMarkingEnabled}
              examDate={settings.examDate}
              onRate={handleRate}
              onToggleCharacterError={handleToggleCharacterError}
              onView={(workId, unitId) =>
                navigate(
                  unitId === null
                    ? { kind: "walk", workId }
                    : { kind: "walk", workId, locateUnitId: unitId },
                )
              }
            />
          )}
          {pageRoute.kind === "walk" && pack && (
            <SequentialWalk
              key={pageRoute.workId}
              pack={pack}
              state={state}
              workId={pageRoute.workId}
              locateUnitId={pageRoute.locateUnitId}
              errorMarkingEnabled={settings.errorMarkingEnabled}
              examDate={settings.examDate}
              onRate={handleRate}
              onToggleCharacterError={handleToggleCharacterError}
              onShowUnit={handleShowUnit}
              onExit={() => navigate({ kind: "works" })}
            />
          )}
          {pageRoute.kind === "typos" && pack && (
            <CharacterErrorsPage pack={pack} state={state} />
          )}
          {pageRoute.kind === "settings" && (
            <SettingsPanel settings={settings} onSave={handleSaveSettings} />
          )}
          {pageRoute.kind === "plan" && pack && (
            <PlanPage
              pack={pack}
              state={state}
              plan={settings.plan}
              onPlanChange={handlePlanChange}
            />
          )}
          {pageRoute.kind === "import" && (
            <>
              <ImportPanel
                onImport={handleImport}
                onCancel={pack ? () => navigate(START_ROUTE) : undefined}
              />
              {stateTransfer}
            </>
          )}
          {!pack &&
            (pageRoute.kind === "due" ||
              pageRoute.kind === "works" ||
              pageRoute.kind === "search" ||
              pageRoute.kind === "walk" ||
              pageRoute.kind === "plan" ||
              pageRoute.kind === "typos") && <ImportPanel onImport={handleImport} />}
        </main>
      </div>
    );
  }

  return (
    <>
      <SceneLayer
        state={route.kind === "due" && reviewReveal ? "revealed" : routeScene(route)}
        revealKey={reviewReveal?.seq}
        revealAt={reviewReveal?.at}
        transition={transition}
      />
      <PageTransitionStage
        route={route}
        routeKey={routeKey}
        transition={transition}
        navDirection={navDirection}
        renderPage={renderPage}
      />
    </>
  );
}
