import type { LearningState } from "@study-app/core";
import { isCharacterMarked } from "./characterErrors";

interface MarkableAnswerProps {
  readonly text: string;
  readonly sentenceUnitId: string;
  readonly state: LearningState;
  readonly onToggleCharacterError: (sentenceUnitId: string, charIndex: number) => void;
}

export function MarkableAnswer({
  text,
  sentenceUnitId,
  state,
  onToggleCharacterError,
}: MarkableAnswerProps) {
  const characters = Array.from(text);
  const markedCount = (state.characterErrors ?? []).filter(
    (error) => error.sentenceUnitId === sentenceUnitId && error.charIndex < characters.length,
  ).length;

  return (
    <div className="markable-answer" role="group" aria-label="答案，可点击标记错字">
      <p className="answer-text markable-text">
        {characters.map((char, charIndex) => {
          const marked = isCharacterMarked(state, sentenceUnitId, charIndex);
          return (
            <button
              key={charIndex}
              type="button"
              className={`char-toggle${marked ? " marked" : ""}`}
              aria-pressed={marked}
              aria-label={`第 ${charIndex + 1} 个字「${char}」${marked ? "，已标记错字" : ""}`}
              onClick={() => onToggleCharacterError(sentenceUnitId, charIndex)}
            >
              {char}
            </button>
          );
        })}
      </p>
      <p className="marking-hint">
        点击写错的字进行标记，再次点击可取消。
        {markedCount > 0 ? ` 本句已标记 ${markedCount} 个错字。` : ""}
      </p>
    </div>
  );
}
