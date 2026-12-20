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
