import type { VocabKindSelection } from "./dueQueue";

export type { VocabKindSelection };

interface VocabKindFilterProps {
  value: VocabKindSelection;
  onChange: (value: VocabKindSelection) => void;
}

const OPTIONS: readonly { value: VocabKindSelection; label: string }[] = [
  { value: "all", label: "两者都选" },
  { value: "word", label: "只复习单词" },
  { value: "phrase", label: "只复习短语" },
];

export function VocabKindFilter({ value, onChange }: VocabKindFilterProps) {
  return (
    <div className="vocab-filter" role="group" aria-label="英语复习范围">
      <span className="vocab-filter-label">英语</span>
      <div className="vocab-filter-options">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`vocab-filter-option${value === option.value ? " active" : ""}`}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
