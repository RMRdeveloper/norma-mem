export function compareQueryIds(
  left: { readonly id?: string; readonly query_id?: string },
  right: { readonly id?: string; readonly query_id?: string },
): number {
  const a = left.id ?? left.query_id ?? "";
  const b = right.id ?? right.query_id ?? "";
  return a < b ? -1 : a > b ? 1 : 0;
}

function nextRandom(state: { value: number }): number {
  state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
  return state.value / 4294967296;
}

export function seededShuffle<TItem>(items: readonly TItem[], seed: number): readonly TItem[] {
  const state = { value: seed >>> 0 };
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(nextRandom(state) * (index + 1));
    const current = shuffled[index];
    const chosen = shuffled[pick];
    if (current !== undefined && chosen !== undefined) {
      shuffled[index] = chosen;
      shuffled[pick] = current;
    }
  }
  return shuffled;
}
