/**
 * Fold both labels and queries for substring search. Compare only with other
 * foldText results: Cherokee folds to lowercase here and uppercase in kit.
 * See kit's search/AGENTS.md for the shared matching rules.
 */
export function foldText(text: string): string {
  const stripped = text
    .normalize("NFD")
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/(?=\p{L})([\p{sc=Latin}\p{sc=Greek}])\p{Mn}+/gu, "$1")
    .replace(/[еЕ]\p{Mn}+/gu, (run) => run.replaceAll("\u0308", ""));

  // Lowercase first for ẞ, then expand ß and ligatures without merging ı with i.
  return stripped
    .toLowerCase()
    .replace(/[^ı]+/gu, (s) => s.toUpperCase().toLowerCase())
    .replaceAll("ø", "o")
    .replaceAll("đ", "d")
    .replaceAll("ł", "l")
    .replaceAll("ς", "σ")
    .normalize("NFC");
}

/** Prepare a search once, then test each item's fields for every query word in any order. */
export function matchesWords(
  query: string,
): (fields: readonly (string | null | undefined)[]) => boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return () => true;
  return (fields) => {
    // A word can't include a newline, so it can't span fields.
    const text = foldText(fields.join("\n"));
    return words.every((word) => text.includes(word));
  };
}
