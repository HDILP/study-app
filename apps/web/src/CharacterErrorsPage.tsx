import { enumerateErrorUnits, type ContentPack, type LearningState } from "@study-app/core";

function formatMarkedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderSentence(text: string, charIndex: number) {
  return Array.from(text).map((char, index) =>
    index === charIndex ? (
      <mark key={index} className="error-char-mark">
        {char}
      </mark>
    ) : (
      <span key={index}>{char}</span>
    ),
  );
}

interface CharacterErrorsPageProps {
  readonly pack: ContentPack;
  readonly state: LearningState;
}

export function CharacterErrorsPage({ pack, state }: CharacterErrorsPageProps) {
  const errors = enumerateErrorUnits(pack, state);

  return (
    <section className="typos-page" aria-labelledby="errors-title">
      <header className="page-heading">
        <h2 id="errors-title" className="page-title">
          错字
        </h2>
        {errors.length > 0 && <span className="page-count">共 {errors.length} 个</span>}
      </header>

      {errors.length === 0 ? (
        <p className="empty-state">还没有标记过错字。</p>
      ) : (
        <ul className="error-list">
          {errors.map((unit) => (
            <li key={unit.unitId} className="error-card scene-plate">
              <div className="error-char" aria-label={`错字：${unit.error.char}`}>
                {unit.error.char}
              </div>
              <div className="error-context">
                <p className="error-sentence">
                  {renderSentence(unit.sentence.text, unit.error.charIndex)}
                </p>
                <p className="error-meta">
                  {unit.work.title}
                  {unit.work.author ? ` · ${unit.work.author}` : ""} · 标记于{" "}
                  <time dateTime={unit.error.markedAt}>{formatMarkedAt(unit.error.markedAt)}</time>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
