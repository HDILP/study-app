import type { ContentPack } from "@study-app/core";
import { toggleBookUnits } from "./scopeSelection";

interface ScopeFilterProps {
  pack: ContentPack;
  selectedUnits: readonly string[];
  onChange: (units: string[]) => void;
}

interface UnitOption {
  readonly key: string;
  readonly name: string;
}

interface BookGroup {
  readonly book: string;
  readonly bookName: string;
  readonly units: readonly UnitOption[];
}

function groupUnitsByBook(pack: ContentPack): BookGroup[] {
  const unitKeys = Object.keys(pack.units);
  const groups: BookGroup[] = [];
  for (const [book, info] of Object.entries(pack.books)) {
    const prefix = `${book}/`;
    const units = unitKeys
      .filter((key) => key.startsWith(prefix))
      .map((key) => ({ key, name: pack.units[key]?.name ?? key }));
    if (units.length > 0) {
      groups.push({ book, bookName: info.name, units });
    }
  }
  return groups;
}

function formatScopeSummary(pack: ContentPack, selectedUnits: readonly string[]): string {
  if (selectedUnits.length === 0) return "全部";
  const selected = new Set(selectedUnits);
  const names: string[] = [];
  for (const group of groupUnitsByBook(pack)) {
    for (const unit of group.units) {
      if (selected.has(unit.key)) {
        names.push(`${group.bookName} · ${unit.name}`);
      }
    }
  }
  return names.length > 0 ? names.join("、") : "全部";
}

export function ScopeFilter({ pack, selectedUnits, onChange }: ScopeFilterProps) {
  const groups = groupUnitsByBook(pack);
  const selected = new Set(selectedUnits);

  function toggleUnit(key: string) {
    const next = new Set(selected);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    onChange([...next]);
  }

  return (
    <section className="scope-filter" aria-labelledby="scope-filter-title">
      <div className="scope-filter-header">
        <div>
          <p className="label" id="scope-filter-title">
            复习范围
          </p>
          <p className="scope-summary" role="status">
            当前范围：{formatScopeSummary(pack, selectedUnits)}
          </p>
        </div>
        <button type="button" className="button ghost small" onClick={() => onChange([])}>
          全部
        </button>
      </div>

      {groups.length > 0 && (
        <div className="scope-groups">
          {groups.map((group) => {
            const unitKeys = group.units.map((unit) => unit.key);
            const selectedCount = unitKeys.filter((key) => selected.has(key)).length;
            const allSelected = unitKeys.length > 0 && selectedCount === unitKeys.length;
            const someSelected = selectedCount > 0 && !allSelected;
            return (
              <fieldset className="scope-book" key={group.book}>
                <legend className="scope-book-name">{group.bookName}</legend>
                <label className={`scope-book-toggle${allSelected ? " selected" : ""}`}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    aria-checked={allSelected ? "true" : someSelected ? "mixed" : "false"}
                    aria-label={`整本教材：${group.bookName}`}
                    ref={(element) => {
                      if (element) element.indeterminate = someSelected;
                    }}
                    onChange={() => onChange(toggleBookUnits(selectedUnits, unitKeys))}
                  />
                  <span>{allSelected ? "已选整本教材" : "整本教材"}</span>
                </label>
                <div className="scope-unit-list">
                  {group.units.map((unit) => (
                    <label
                      className={`scope-unit${selected.has(unit.key) ? " selected" : ""}`}
                      key={unit.key}
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(unit.key)}
                        aria-label={`${group.bookName} ${unit.name}`}
                        onChange={() => toggleUnit(unit.key)}
                      />
                      <span>{unit.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      )}
    </section>
  );
}
