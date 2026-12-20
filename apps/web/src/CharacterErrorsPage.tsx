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
    <section className="errors-page" aria-labelledby="errors-title">
      <header className="walk-header">
        <div>
          <p className="eyebrow">错字本</p>
          <h2 id="errors-title">积累的错字</h2>
        </div>
        <span className="step-counter">共 {errors.length} 个</span>
      </header>

      {errors.length === 0 ? (
        <p className="empty-state">
          还没有标记过错字。答错时可以在答案里点击写错的字进行标记，标记的字会单独安排复习。
        </p>
      ) : (
        <ul className="error-list">
          {errors.map((unit) => (
            <li key={unit.unitId} className="error-card">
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
