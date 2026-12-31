import type { ContentPack } from "@study-app/core";
import type { StartPageData, StartWalkSummary } from "./startPage";

function walkDetail(walk: StartWalkSummary | null): string | null {
  if (!walk) return null;
  return `上次推进到 ${walk.workTitle} · ${walk.unitLabel}`;
}

/** 起始页：两扇等高门板，内容包名称版本与次级入口在门板之外。 */
export function StartPage({ pack, data }: { pack: ContentPack; data: StartPageData }) {
  const detail = walkDetail(data.walk);
  return (
    <div className="start-page">
      <p className="start-pack">
        {pack.name} · v{pack.version}
      </p>
      <nav className="start-doors" aria-label="主页">
        <a className="door" href="#/due">
          <span className="door-title">到期复习</span>
          <span className="door-count">{data.dueCount}</span>
        </a>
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
