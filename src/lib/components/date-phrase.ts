/*
 * Typed date entry for DatePicker and DateRangePicker.
 *
 * parseDatePhrase() turns text such as "tomorrow", "Sep 10 to Oct 20",
 * "last 30 days" or "since March" into a single date or an inclusive
 * from/to range of YYYY-MM-DD strings, the same convention as
 * date-range.ts.
 *
 * Hand-written and dependency-free on purpose: apps consume kit-ui as
 * source, so a parsing library would become every app's dependency.
 *
 * Month and weekday names come from Intl for the given locale, and English
 * names are always accepted too. Relative keywords ("today", "last",
 * "since", "ago", ...) are English only. Numeric dates ("10/9") take their
 * day/month order from the locale.
 *
 * Out of scope, and so no match rather than a wrong range: sets of
 * separate days ("last 3 Fridays"), times of day, and non-Gregorian
 * calendars.
 */

import { foldText } from "../utils/text-match.js";
import {
  addDays,
  capped,
  parseDate,
  periodBounds,
  shiftMonths,
  todayStr,
  type WeekStart,
} from "./date-range.js";

/** Longest text the parser looks at; a pasted wall of text is no match. */
export const DATE_PHRASE_MAX_LENGTH = 100;

/** Earliest year a phrase may name. */
const MIN_YEAR = 1900;

export interface DatePhraseOptions {
  /** "Today" as YYYY-MM-DD, for deterministic results. Defaults to the
   * local current date. */
  today?: string | undefined;
  /** BCP 47 tag for month/weekday names and numeric day/month order.
   * Omitted = the browser locale. */
  locale?: string | undefined;
  /** First weekday for "this week", "last Friday" and the like. */
  weekStart?: WeekStart | undefined;
  /** Latest allowed date (YYYY-MM-DD). A later single date is no match; a
   * range is cut off at it, and is no match when it starts after it. */
  maxDate?: string | null | undefined;
}

export type DatePhraseResult =
  | { kind: "date"; date: string }
  | {
      kind: "range";
      from: string;
      to: string;
      /** Set for a window of days or weeks ending today ("last 30 days",
       * "past 2 weeks"), when maxDate did not cut it short: its length in
       * days, today included, so a picker can match a relative preset. */
      rollingDays?: number;
    }
  | { kind: "none" };

const NONE: DatePhraseResult = { kind: "none" };

type Unit = "day" | "week" | "month" | "year";

/** An intermediate parse: a range plus whether it is one day, whether the
 * text named its year (the other end of a range can borrow it), and
 * whether it is a window of days or weeks ending today. */
interface Span {
  from: string;
  to: string;
  single: boolean;
  explicitYear: boolean;
  rolling?: boolean;
}

interface Ctx {
  today: string;
  year: number;
  weekStart: WeekStart;
  words: LocaleWords;
}

/* ---------- civil date arithmetic ---------- */

/** A valid calendar date as YYYY-MM-DD, or null (Feb 30, month 13, ...). */
function makeDate(year: number, month: number, day: number): string | null {
  if (year < MIN_YEAR || year > 9999 || month < 0 || month > 11 || day < 1 || day > 31) {
    return null;
  }
  const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return parseDate(iso).toISOString().slice(0, 10) === iso ? iso : null;
}

/** `iso` moved by `n` units, or null for a shift no picker could show. */
function shift(iso: string, unit: Unit, n: number): string | null {
  const months = unit === "month" ? n : unit === "year" ? 12 * n : 0;
  const days = unit === "day" ? n : unit === "week" ? 7 * n : 0;
  if (Math.abs(months) > 12 * 200 || Math.abs(days) > 366 * 200) return null;
  return months ? shiftMonths(iso, months) : addDays(iso, days);
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000) + 1;
}

/* ---------- locale word tables ---------- */

interface LocaleWords {
  /** Folded month name or abbreviation → month index (0–11). */
  months: Map<string, number>;
  /** Folded weekday name or abbreviation → getUTCDay() index (0 = Sunday). */
  weekdays: Map<string, number>;
  /** Short names that mean another day or month without their accents (Slovak
   * "št" is Thursday, "st" Wednesday) → the long name. */
  accented: Map<string, string>;
  /** How the locale writes each month in a date ("D de setembro de Y",
   * "Y年9月D日"; see datePattern) → month index. */
  written: Map<string, number>;
  /** Day before month in the locale's numeric dates. */
  dayFirst: boolean;
}

const WORD = /^[\p{L}\p{M}]+$/u;
const wordCache = new Map<string, LocaleWords>();

function localeWords(locale: string | undefined): LocaleWords {
  const key = locale ?? "";
  const cached = wordCache.get(key);
  if (cached) return cached;
  let words: LocaleWords;
  try {
    words = buildLocaleWords(locale);
  } catch {
    // A malformed tag makes Intl throw; fall back to English.
    words = buildLocaleWords("en");
  }
  return capped(wordCache, key, words);
}

function buildLocaleWords(locale: string | undefined): LocaleWords {
  const months = new Map<string, number>();
  const weekdays = new Map<string, number>();
  const accented = new Map<string, string>();
  const written = new Map<string, number>();
  const add = (map: Map<string, number>, name: string, value: number) => {
    const k = foldText(name).trim().replace(/\.$/, "");
    // Only words: a numeric "month name" such as "9月" adds nothing.
    if (WORD.test(k) && !map.has(k)) map.set(k, value);
  };
  for (const loc of [locale, "en"]) {
    for (const style of ["long", "short"] as const) {
      // Gregorian names: a Persian or Islamic default calendar would map
      // its own months onto Gregorian indexes.
      const standalone = new Intl.DateTimeFormat(loc, {
        month: style,
        calendar: "gregory",
        timeZone: "UTC",
      });
      // Some languages inflect month names inside a date (Russian "сентября").
      const inDate = new Intl.DateTimeFormat(loc, {
        month: style,
        day: "numeric",
        calendar: "gregory",
        timeZone: "UTC",
      });
      for (let m = 0; m < 12; m++) {
        const date = new Date(Date.UTC(2024, m, 1));
        add(months, standalone.format(date), m);
        const part = inDate.formatToParts(date).find((p) => p.type === "month")?.value;
        if (part) add(months, part, m);
      }
      const weekday = new Intl.DateTimeFormat(loc, { weekday: style, timeZone: "UTC" });
      // 2024-01-07 is a Sunday.
      for (let w = 0; w < 7; w++)
        add(weekdays, weekday.format(new Date(Date.UTC(2024, 0, 7 + w))), w);
    }
  }
  for (const [part, map, count] of [
    ["weekday", weekdays, 7],
    ["month", months, 12],
  ] as const) {
    const options = { calendar: "gregory", timeZone: "UTC" };
    const short = new Intl.DateTimeFormat(locale, { ...options, [part]: "short" });
    const long = new Intl.DateTimeFormat(locale, { ...options, [part]: "long" });
    for (let value = 0; value < count; value++) {
      // January 7, 2024 is a Sunday.
      const date = new Date(
        part === "month" ? Date.UTC(2024, value, 1) : Date.UTC(2024, 0, 7 + value),
      );
      const name = accentedWord(short.format(date).replace(/\.$/, ""));
      const taken = map.get(foldText(name));
      if (taken !== undefined && taken !== value) accented.set(name, long.format(date));
    }
  }
  for (const month of ["short", "long"] as const) {
    for (const year of ["numeric", undefined] as const) {
      const format = new Intl.DateTimeFormat(locale, {
        year,
        month,
        day: "numeric",
        calendar: "gregory",
        numberingSystem: "latn",
        timeZone: "UTC",
      });
      for (let m = 0; m < 12; m++) {
        // 23 can only be the day.
        const text = normalizePhrase(format.format(new Date(Date.UTC(2024, m, 23))));
        const pattern = datePattern(text, text.indexOf("23"));
        if (!written.has(pattern)) written.set(pattern, m);
      }
    }
  }
  add(months, "sept", 8);
  for (const [name, w] of [
    ["tues", 2],
    ["weds", 3],
    ["thur", 4],
    ["thurs", 4],
  ] as const) {
    add(weekdays, name, w);
  }
  const order = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    calendar: "gregory",
    numberingSystem: "latn",
  })
    .formatToParts(new Date(2026, 10, 23))
    .map((p) => p.type)
    .filter((t) => t === "day" || t === "month");
  return { months, weekdays, accented, written, dayFirst: order[0] === "day" };
}

function accentedWord(word: string): string {
  return word.normalize("NFC").toLowerCase();
}

/** `text` with the number at `dayIndex` as "D", a four-digit year as "Y", and
 * no leading zeros. */
function datePattern(text: string, dayIndex: number): string {
  return text.replace(/\d+/g, (digits, index: number) => {
    if (index === dayIndex) return "D";
    return digits.length === 4 ? "Y" : digits.replace(/^0/, "");
  });
}

/* ---------- tokens ---------- */

const UNITS = new Map<string, Unit>([
  ["day", "day"],
  ["days", "day"],
  ["week", "week"],
  ["weeks", "week"],
  ["wk", "week"],
  ["wks", "week"],
  ["month", "month"],
  ["months", "month"],
  ["mo", "month"],
  ["mos", "month"],
  ["year", "year"],
  ["years", "year"],
  ["yr", "year"],
  ["yrs", "year"],
]);

const NUMBER_WORDS = new Map<string, number>(
  [
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
  ].map((word, i) => [word, i + 1]),
);
NUMBER_WORDS.set("a", 1).set("an", 1);

/** A positive count: up to four digits, or a number word. */
function count(token: string | undefined): number | null {
  if (token === undefined) return null;
  if (/^\d{1,4}$/.test(token)) return Number(token) > 0 ? Number(token) : null;
  return NUMBER_WORDS.get(token) ?? null;
}

function dayNumber(token: string | undefined): number | null {
  if (token === undefined || !/^\d{1,2}$/.test(token)) return null;
  const n = Number(token);
  return n >= 1 && n <= 31 ? n : null;
}

/** A 4-digit year, or a 2-digit one: bare in numeric dates ("10/9/26"),
 * with an apostrophe after a month name ("Sep 10 '26"), so "Sep 10 15" (a
 * time, most likely) is no match. Two digits land within 20 years ahead of
 * today, otherwise in the past ("26" → 2026, "99" → 1999). */
function yearNumber(token: string, thisYear: number, bareTwoDigits: boolean): number | null {
  if (/^\d{4}$/.test(token)) return Number(token);
  const two = (bareTwoDigits ? /^(\d{2})$/ : /^'(\d{2})$/).exec(token);
  if (!two) return null;
  const year = thisYear - (thisYear % 100) + Number(two[1]);
  return year > thisYear + 20 ? year - 100 : year;
}

/** "15-aug-2025" or "15-aug-25", as spreadsheets write dates. */
const HYPHENATED_DATE = /(^|\s)(\d{1,2})-([\p{L}\p{M}]+)\.?-(\d{4}|\d{2})(?=\s|$)/gu;
/** The hyphen that joins two of them: "15-aug-2025-3-sep-2025". */
const HYPHENATED_RANGE =
  /(?<=(?:^|\s)\d{1,2}-[\p{L}\p{M}]+\.?-(?:\d{4}|\d{2}))-(?=\d{1,2}-[\p{L}\p{M}]+\.?-(?:\d{4}|\d{2})(?:\s|$))/gu;

/** Fold case and diacritics, drop commas, ordinals, filler words and
 * abbreviation periods, and space out dashes. "10. 9. 2026" becomes
 * "10.9.2026". Hyphenated dates become "15 aug 2025" here, because the
 * grammar would read their hyphens as range separators. */
function normalizePhrase(text: string, accented?: Map<string, string>): string {
  const plain = accented?.size
    ? text.replace(/[\p{L}\p{M}]+/gu, (word) => accented.get(accentedWord(word)) ?? word)
    : text;
  return foldText(plain)
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, " - ")
    .replace(/[,?!]/g, " ")
    .replace(HYPHENATED_RANGE, " - ")
    .replace(
      HYPHENATED_DATE,
      (_, before: string, day: string, month: string, year: string) =>
        `${before}${day} ${month} ${year.length === 2 ? `'${year}` : year}`,
    )
    .replace(/\b(\d{1,2})(st|nd|rd|th)\b/g, "$1")
    .replace(/(?<=^|\s)(\d{4}|\d{1,2})\.\s+(?=\d{1,2}\.)/g, "$1.")
    .replace(/(?<=^|\s)((?:\d{4}|\d{1,2})\.\d{1,2}\.)\s+(?=\d)/g, "$1")
    .replace(/\b(\d{4}|\d{1,2})\.(?=\s|$)/g, "$1")
    .split(/\s+/)
    .filter((t) => t !== "" && t !== "the" && t !== "of")
    .map((t) => (/^[\p{L}\p{M}]+\.$/u.test(t) ? t.slice(0, -1) : t))
    .join(" ");
}

/* ---------- grammar ---------- */

function single(date: string | null, explicitYear = false): Span | null {
  return date ? { from: date, to: date, single: true, explicitYear } : null;
}

function period(from: string, to: string, explicitYear = false): Span {
  return { from, to, single: false, explicitYear };
}

function monthSpan(year: number, month: number, explicitYear: boolean): Span | null {
  const from = makeDate(year, month, 1);
  return from ? { ...periodBounds("month", from), single: false, explicitYear } : null;
}

function weekdayIn(weekOf: string, weekday: number, ctx: Ctx): string {
  const start = periodBounds("week", weekOf, ctx.weekStart).from;
  const startDow = ctx.weekStart === "sunday" ? 0 : 1;
  return addDays(start, (weekday - startDow + 7) % 7);
}

function monthDay(
  month: number,
  day: number,
  yearToken: string | undefined,
  ctx: Ctx,
  yearHint: number | undefined,
  numeric = false,
): Span | null {
  if (yearToken === undefined) return single(makeDate(yearHint ?? ctx.year, month, day));
  const year = yearNumber(yearToken, ctx.year, numeric);
  return year === null ? null : single(makeDate(year, month, day), true);
}

/** One date or period, no range separators. `yearHint` is the year to
 * assume when the text names none (the other end of a range). A leading
 * weekday must agree with the date ("Fri Sep 11"), unless `checkWeekday`
 * is false while a range is still settling its year. */
function parseSpan(text: string, ctx: Ctx, yearHint?: number, checkWeekday = true): Span | null {
  const core = parseCore(text, ctx, yearHint) ?? parseWritten(text, ctx, yearHint);
  if (core) return core;
  const space = text.indexOf(" ");
  const weekday = space > 0 ? ctx.words.weekdays.get(text.slice(0, space)) : undefined;
  if (weekday === undefined) return null;
  const dateText = text.slice(space + 1);
  const rest = parseCore(dateText, ctx, yearHint) ?? parseWritten(dateText, ctx, yearHint);
  if (!rest?.single) return null;
  return !checkWeekday || parseDate(rest.from).getUTCDay() === weekday ? rest : null;
}

/** A date in the words and order the browser uses for the locale, as on the
 * picker's own button: "4 de março de 2026", "2026年3月4日". */
function parseWritten(text: string, ctx: Ctx, yearHint?: number): Span | null {
  for (const day of text.matchAll(/(?<!\d)\d{1,2}(?!\d)/g)) {
    const month = ctx.words.written.get(datePattern(text, day.index));
    if (month === undefined) continue;
    return monthDay(month, Number(day[0]), /\d{4}/.exec(text)?.[0], ctx, yearHint);
  }
  return null;
}

function parseCore(text: string, ctx: Ctx, yearHint?: number): Span | null {
  const toks = text.split(" ");
  const [a = "", b, c] = toks;
  const n = toks.length;
  const { months, weekdays } = ctx.words;

  if (n === 1) {
    if (a === "today" || a === "now") return single(ctx.today);
    if (a === "yesterday") return single(addDays(ctx.today, -1));
    if (a === "tomorrow") return single(addDays(ctx.today, 1));
    // A bare year is the whole year.
    if (/^\d{4}$/.test(a)) return period(`${a}-01-01`, `${a}-12-31`, true);
    const weekday = weekdays.get(a);
    if (weekday !== undefined) return single(weekdayIn(ctx.today, weekday, ctx));
  }

  // Year first: 2026-09-10, 2026/9/10.
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (m) return single(makeDate(Number(m[1]), Number(m[2]) - 1, Number(m[3])), true);

  // Numeric day and month in the locale's order, optional year.
  m = /^(\d{1,2})([-/.])(\d{1,2})(?:\2(\d{2}|\d{4}))?$/.exec(text);
  if (m) {
    const [first, second] = [Number(m[1]), Number(m[3])];
    const [day, month] = ctx.words.dayFirst ? [first, second] : [second, first];
    return monthDay(month - 1, day, m[4], ctx, yearHint, true);
  }

  // Month names: "September", "Sep 2026", "Sep 10", "Sep 10 2026", "10 Sep".
  const month = months.get(a);
  if (month !== undefined) {
    if (n === 1) return monthSpan(yearHint ?? ctx.year, month, false);
    if (n === 2 && /^\d{4}$/.test(b!)) return monthSpan(Number(b), month, true);
    const day = dayNumber(b);
    if (day === null || n > 3) return null;
    return monthDay(month, day, c, ctx, yearHint);
  }
  const dayFirst = dayNumber(a);
  const monthSecond = b === undefined ? undefined : months.get(b);
  if (n <= 3 && dayFirst !== null && monthSecond !== undefined) {
    return monthDay(monthSecond, dayFirst, c, ctx, yearHint);
  }

  // "3 days ago", "in 2 weeks".
  const agoUnit = UNITS.get(b ?? "");
  if (n === 3 && c === "ago" && agoUnit && count(a) !== null) {
    return single(shift(ctx.today, agoUnit, -count(a)!));
  }
  const inUnit = UNITS.get(c ?? "");
  if (n === 3 && a === "in" && inUnit && count(b) !== null) {
    return single(shift(ctx.today, inUnit, count(b)!));
  }

  if (n === 2 && /^(this|last|next)$/.test(a)) {
    const dir = a === "last" ? -1 : a === "next" ? 1 : 0;
    // "last Friday": that weekday in the previous week.
    const weekday = weekdays.get(b!);
    if (weekday !== undefined) return single(weekdayIn(addDays(ctx.today, 7 * dir), weekday, ctx));
    // "this week", "last month", "next year".
    if (b === "week" || b === "month") {
      const bounds = periodBounds(b, shift(ctx.today, b, dir)!, ctx.weekStart);
      return period(bounds.from, bounds.to);
    }
    if (b === "year") return period(`${ctx.year + dir}-01-01`, `${ctx.year + dir}-12-31`);
  }

  // Windows ending today, today included: "last 30 days", "past 2 weeks",
  // "past week".
  if (a === "last" || a === "past") {
    const amount = n === 3 ? count(b) : n === 2 && a === "past" ? 1 : null;
    const unit = UNITS.get((n === 3 ? c : b) ?? "");
    if (amount === null || !unit) return null;
    const start = shift(ctx.today, unit, -amount);
    if (!start) return null;
    return {
      ...period(addDays(start, 1), ctx.today),
      rolling: unit === "day" || unit === "week",
    };
  }
  // Windows starting today: "next 10 days".
  const nextUnit = UNITS.get(c ?? "");
  if (n === 3 && a === "next" && nextUnit && count(b) !== null) {
    const end = shift(ctx.today, nextUnit, count(b)!);
    return end ? period(ctx.today, addDays(end, -1)) : null;
  }
  return null;
}

const SEPARATORS = [" to ", " until ", " till ", " through ", " thru ", " - "];

/** Every split of `text` at `sep`, as [left, right]. */
function splits(text: string, sep: string): [string, string][] {
  const out: [string, string][] = [];
  for (let i = text.indexOf(sep); i > 0; i = text.indexOf(sep, i + 1)) {
    out.push([text.slice(0, i).trim(), text.slice(i + sep.length).trim()]);
  }
  return out;
}

const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** "<left> to <right>" as one range. A year written only on the right
 * applies to the left too ("Jan 5 to Mar 1 2025"), a year earlier when the
 * left would otherwise start after the right ("Dec 20 to Jan 5 2027"). */
function joinPair(leftText: string, rightText: string, ctx: Ctx): Span | null {
  if (rightText === "") return null;
  const right = parseSpan(rightText, ctx);
  let hint: number | undefined;
  if (right?.explicitYear) {
    hint = yearOf(right.from);
    // Settle the year before checking a weekday prefix against it.
    const same = parseSpan(leftText, ctx, hint, false);
    if (!same || (!same.explicitYear && same.from > right.to)) {
      // A start after the end either crosses New Year ("Dec 20 to Jan 5
      // 2027") or was typed backwards ("Oct 20 to Sep 10 2025"). Take the
      // year before only when that is the shorter range, or when the start
      // doesn't exist in the written year (Feb 29).
      const before = parseSpan(leftText, ctx, hint - 1, false);
      if (
        before &&
        !before.explicitYear &&
        before.from <= right.to &&
        (!same || daysBetween(before.from, right.to) < daysBetween(right.from, same.to))
      ) {
        hint--;
      }
    }
  }
  const left = parseSpan(leftText, ctx, hint);
  return left ? joinRange(left, rightText, ctx) : null;
}

function joinRange(left: Span, rightText: string, ctx: Ctx): Span | null {
  const startYear = yearOf(left.from);
  let year = left.explicitYear ? yearOf(left.to) : ctx.year;
  let right = parseSpan(rightText, ctx, year, false);
  // A relative start can be in an earlier year ("3 days ago to Dec 31" on
  // January 2). Then the end is the latest such date that has begun by today,
  // unless it is over before the start.
  let past = false;
  if (left.single && !left.explicitYear && !right?.explicitYear && startYear < year) {
    for (let y = year; y >= startYear && !past; y--) {
      const end = parseSpan(rightText, ctx, y);
      if (!end || end.from > ctx.today || end.to < left.from) continue;
      right = end;
      year = y;
      past = true;
    }
  }
  // "Sep 10 to 20": a bare day continues the left end's month.
  const day = right ? null : dayNumber(rightText);
  if (day !== null) {
    right = single(makeDate(yearOf(left.to), Number(left.to.slice(5, 7)) - 1, day));
  } else if (!past && (!right || (right.from < left.from && !right.explicitYear))) {
    // An end without a year that falls before the start (or doesn't exist,
    // Feb 29) either belongs to a later year ("Dec 20 to Jan 5", or "tomorrow
    // to Jan 5" on December 31) or was typed backwards ("Oct 20 to Sep 10").
    // Take the shortest reading in which a weekday prefix agrees.
    if (right && !parseSpan(rightText, ctx, year)) right = null;
    for (let later = startYear - 1; later <= yearOf(left.to) + 1; later++) {
      if (later <= year) continue;
      const rolled = parseSpan(rightText, ctx, later);
      if (!rolled || rolled.explicitYear) continue;
      if (!right || spanDays(left, rolled) < spanDays(left, right)) {
        right = rolled;
        year = later;
      }
    }
  }
  if (!right) return null;
  // A weekday prefix must agree in the year the range settled on.
  if (day === null && !parseSpan(rightText, ctx, year)) return null;
  return between(left, right);
}

/** Typed backwards ("Oct 20 to Sep 10", "today to yesterday") swaps ends. */
function between(left: Span, right: Span): Span {
  return left.from <= right.to ? period(left.from, right.to) : period(right.from, left.to);
}

function spanDays(left: Span, right: Span): number {
  const { from, to } = between(left, right);
  return daysBetween(from, to);
}

function parseExpr(text: string, ctx: Ctx): Span | null {
  const whole = parseSpan(text, ctx);
  if (whole) return whole;

  // "since March", "since Sep 10", "since Friday": from then through today.
  // A start without a year that lands after today means last year's (or,
  // for a weekday, last week's).
  const since = /^since (.+)$/.exec(text)?.[1];
  if (since !== undefined) {
    let start = parseSpan(since, ctx);
    if (start && !start.explicitYear && start.from > ctx.today) {
      start = ctx.words.weekdays.has(since)
        ? single(addDays(start.from, -7))
        : parseSpan(since, ctx, ctx.year - 1);
    }
    return start && start.from <= ctx.today ? period(start.from, ctx.today) : null;
  }

  // "X to Y", "from X to Y", "between X and Y", "X - Y", "Sep 10-20".
  let body = text;
  const seps = [...SEPARATORS];
  if (body.startsWith("from ")) body = body.slice(5);
  else if (body.startsWith("between ")) {
    body = body.slice(8);
    seps.unshift(" and ");
  }
  // An unspaced hyphen only with a word in the text, so an invalid numeric
  // date ("2026-13-01") never splits into a year and another date.
  if (/\p{L}/u.test(body)) seps.push("-");
  for (const sep of seps) {
    for (const [l, r] of splits(body, sep)) {
      const joined = joinPair(l, r, ctx);
      if (joined) return joined;
    }
  }
  return null;
}

/**
 * Parse typed text into a single date, an inclusive range, or no match.
 * Dates are YYYY-MM-DD strings.
 *
 * Accepted, case-insensitive, with month and weekday abbreviations:
 * - single dates: today, yesterday, tomorrow; Friday, this/last/next
 *   Friday (in the current/previous/next week); Sep 10, 10 Sep,
 *   Sep 10 2026, Sep 10 '26, 10th September, Fri Sep 11 (the weekday must
 *   agree); 10-Sep-2026, 10-Sep-26; 2026-09-10; 10/9 and 10/9/26 in the
 *   locale's day/month order, also as 10. 9. 2026; a date as the browser
 *   writes it for the locale (4 de março de 2026); 3 days ago, in 2 weeks.
 * - ranges: X to/until/through/- Y, from X to Y, between X and Y,
 *   Sep 10-20; since X (through today); this/last/next week/month/year;
 *   last/past N days/weeks/months/years (ending today); next N days
 *   (starting today); September, Sep 2026; 2026.
 *
 * A missing year is the current year. In a range, it is the year written on
 * the other end, if any. If the end would then come before the start, the end
 * moves to a later year ("Dec 20 to Jan 5"), or the start to the year before
 * the written one ("Dec 20 to Jan 5 2026"), when that gives the shorter range.
 * After a relative day in an earlier year ("3 days ago" on January 2), the end
 * is the latest such date up to today, if that is not before the start. Ends
 * typed out of order are swapped. Years before 1900 or more than 100 past
 * today's are no match.
 */
export function parseDatePhrase(text: string, options: DatePhraseOptions = {}): DatePhraseResult {
  if (text.length > DATE_PHRASE_MAX_LENGTH) return NONE;
  const words = localeWords(options.locale);
  const normalized = normalizePhrase(text, words.accented);
  if (normalized === "") return NONE;
  const today = options.today ?? todayStr();
  const ctx: Ctx = {
    today,
    year: yearOf(today),
    weekStart: options.weekStart ?? "monday",
    words,
  };
  const span = parseExpr(normalized, ctx);
  const maxYear = ctx.year + 100;
  if (!span || yearOf(span.from) < MIN_YEAR || yearOf(span.to) > maxYear) return NONE;

  const max = options.maxDate ? options.maxDate.slice(0, 10) : null;
  if (span.single) return max && span.from > max ? NONE : { kind: "date", date: span.from };
  if (max && span.from > max) return NONE;
  const to = max && span.to > max ? max : span.to;
  return span.rolling && to === span.to
    ? { kind: "range", from: span.from, to, rollingDays: daysBetween(span.from, to) }
    : { kind: "range", from: span.from, to };
}
