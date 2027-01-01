import type { ContentPack } from "@study-app/core";
import type { StartPageData, StartWalkSummary } from "./startPage";

function walkDetail(walk: StartWalkSummary | null): string | null {
  if (!walk) return null;
  return `上次推进到 ${walk.workTitle} · ${walk.unitLabel}`;
}

/** 起始页：两扇等高门板，内容包名称版本与次级入口在门板之外。 */
export function StartPage({ pack, data }: { pack: ContentPack; data: StartPageData }) {
  const detail = walkDetail(data.walk);
  const paceValue = data.plan.hasDeadline ? (data.plan.perDay ?? 0) : data.plan.remaining;
  const paceLabel = data.plan.hasDeadline ? "该推进" : "还剩";
  return (
    <div className="start-page">
      <p className="start-pack">
        {pack.name} · v{pack.version}
      </p>
      <nav className="start-doors" aria-label="主页">
        <section className="door door-today" aria-label="今日">
          <a className="today-plan" href="#/plan">
            计划
          </a>
          <div className="today-stats">
            <a className="today-stat" href="#/due">
              <span className="today-value">{data.dueCount}</span>
              <span className="today-label">到期</span>
            </a>
            <a className="today-stat" href="#/works">
              <span className="today-value">{paceValue}</span>
              <span className="today-label">{paceLabel}</span>
            </a>
          </div>
          <p className="today-detail">
            {data.plan.hasDeadline
              ? `计划还剩 ${data.plan.remaining} 个 · 共 ${data.plan.total} 个`
              : "未设期限"}
          </p>
        </section>
        <a className="door" href="#/works">
          <span className="door-title">逐篇推进</span>
          {detail && <span className="door-detail">{detail}</span>}
        </a>
      </nav>
      <nav className="start-secondary" aria-label="其他入口">
        <a href="#/search">搜索</a>
        <a href="#/typos">错字{data.errorCount > 0 ? ` ${data.errorCount}` : ""}</a>
        <a href="#/settings">设置</a>
        <a href="#/import">导入导出</a>
      </nav>
    </div>
  );
}

/** 没有内容包时的起始页：一句实情与导入入口，其余不占位。 */
export function StartEmpty() {
  return (
    <div className="start-page start-page-empty">
      <p className="start-fact">还没有内容包。</p>
      <a className="door door-import" href="#/import">
        <span className="door-title">导入内容包</span>
      </a>
    </div>
  );
}
