/** Keys for an `{#each}` over values that an app may repeat, where Svelte
 * would throw `each_key_duplicate` and stop rendering the list. A value
 * is its own key, so its row keeps its state when the list changes; a repeat
 * is keyed by its position. */
export declare function uniqueKeys(values: readonly unknown[]): unknown[];
