export type DiffOp<T> =
  | { kind: "equal"; oldItem: T; newItem: T }
  | { kind: "delete"; oldItem: T }
  | { kind: "insert"; newItem: T };

/** Align two lists by their longest common subsequence. Items are equal when
 * `key` gives the same string. Past `maxCells` comparisons (old length times
 * new length) everything counts as replaced. */
export function diffSequence<T>(
  oldItems: readonly T[],
  newItems: readonly T[],
  key: (item: T) => string,
  maxCells: number,
): DiffOp<T>[] {
  const remove = (oldItem: T): DiffOp<T> => ({ kind: "delete", oldItem });
  const insert = (newItem: T): DiffOp<T> => ({ kind: "insert", newItem });
  if (oldItems.length * newItems.length > maxCells) {
    return [...oldItems.map(remove), ...newItems.map(insert)];
  }

  // Number the keys, so the table below compares integers.
  const ids = new Map<string, number>();
  const identify = (item: T): number => {
    const itemKey = key(item);
    const id = ids.get(itemKey) ?? ids.size;
    ids.set(itemKey, id);
    return id;
  };
  const oldIds = oldItems.map(identify);
  const newIds = newItems.map(identify);

  // lengths[i * width + j]: longest common subsequence of the items from
  // old index i and new index j on.
  const width = newItems.length + 1;
  const lengths = new Uint32Array((oldItems.length + 1) * width);
  for (let i = oldItems.length - 1; i >= 0; i--) {
    for (let j = newItems.length - 1; j >= 0; j--) {
      const at = i * width + j;
      lengths[at] =
        oldIds[i] === newIds[j]
          ? lengths[at + width + 1]! + 1
          : Math.max(lengths[at + width]!, lengths[at + 1]!);
    }
  }

  const ops: DiffOp<T>[] = [];
  let i = 0;
  let j = 0;
  while (i < oldItems.length && j < newItems.length) {
    if (oldIds[i] === newIds[j]) {
      ops.push({ kind: "equal", oldItem: oldItems[i++]!, newItem: newItems[j++]! });
    } else if (lengths[(i + 1) * width + j]! >= lengths[i * width + j + 1]!) {
      ops.push(remove(oldItems[i++]!));
    } else {
      ops.push(insert(newItems[j++]!));
    }
  }
  return [...ops, ...oldItems.slice(i).map(remove), ...newItems.slice(j).map(insert)];
}
