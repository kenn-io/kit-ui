// Deterministic data shaped like what the kenn-io apps render, so every run
// and every checkout measures the same work.

const WORDS =
  "fix review branch merge queue keep window height worker cache index token session retry limit filter stale scroll render update panel thread comment release schema config import export".split(
    " ",
  );
const PEOPLE = ["maria", "wes", "tobias", "ingrid", "renovate", "sam", "priya", "lee"];
const REPOS = ["acme/console", "acme/api", "acme/mobile", "acme/docs", "acme/infra"];

/** A repeatable number in [0, 1) for a seed. */
export function pseudo(seed: number): number {
  let x = Math.imul(seed + 1, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function pick<T>(values: readonly T[], seed: number): T {
  return values[Math.floor(pseudo(seed) * values.length)]!;
}

export function words(count: number, seed: number): string {
  return Array.from({ length: count }, (_, i) => pick(WORDS, seed * 31 + i)).join(" ");
}

export interface FeedItem {
  id: string;
  number: number;
  title: string;
  author: string;
  repo: string;
  state: "open" | "merged" | "closed";
  event: string;
  age: number;
}

export function feedItems(count: number): FeedItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `item-${i}`,
    number: 1000 + i,
    title: words(4 + Math.floor(pseudo(i) * 8), i),
    author: pick(PEOPLE, i * 3),
    repo: pick(REPOS, i * 5),
    state: pick(["open", "merged", "closed"] as const, i * 7),
    event: pick(["Comment", "Review", "Commit", "Opened", "Approved"], i * 11),
    age: Math.floor(pseudo(i * 13) * 5000),
  }));
}

/** Text of varying length, so rows measure to different heights. */
export function paragraphs(index: number): string {
  return words(6 + Math.floor(pseudo(index * 17) * 40), index);
}
