/** Keys for an `{#each}` over values that an app may repeat, where Svelte
 * would throw `each_key_duplicate` and stop rendering the list. A value
 * is its own key, so its row keeps its state when the list changes; a repeat
 * is keyed by its position. */
export function uniqueKeys(values: readonly unknown[]): unknown[] {
  const seen = new Set<unknown>();
  return values.map((value, index) => {
    if (seen.has(value)) return `kit-repeat-${index}`;
    seen.add(value);
    return value;
  });
}
