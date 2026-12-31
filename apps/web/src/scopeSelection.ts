import type { ContentPack } from "@study-app/core";

/** 勾选/取消整本教材下的全部单元；未全选则补齐，已全选则只移除该教材的单元。 */
export function toggleBookUnits(
  selectedUnits: readonly string[],
  bookUnitKeys: readonly string[],
): string[] {
  const selected = new Set(selectedUnits);
  const allSelected =
    bookUnitKeys.length > 0 && bookUnitKeys.every((unitKey) => selected.has(unitKey));
  if (allSelected) {
    const bookSet = new Set(bookUnitKeys);
    return selectedUnits.filter((unitKey) => !bookSet.has(unitKey));
  }
  const next = [...selectedUnits];
  for (const unitKey of bookUnitKeys) {
    if (!selected.has(unitKey)) {
      selected.add(unitKey);
      next.push(unitKey);
    }
  }
  return next;
}

export interface UnitOption {
  readonly key: string;
  readonly name: string;
}

export interface BookGroup {
  readonly book: string;
  readonly bookName: string;
  readonly units: readonly UnitOption[];
}

/** 按教材分组列出内容包里的复习单元，顺序跟内容包里的教材一致。 */
export function groupUnitsByBook(pack: ContentPack): BookGroup[] {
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

/** 范围的一句话说明：未选时是「全部」，否则按教材顺序列出「教材 · 单元」。 */
export function formatScopeSummary(pack: ContentPack, selectedUnits: readonly string[]): string {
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
