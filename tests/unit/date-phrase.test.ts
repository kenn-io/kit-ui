import { describe, expect, setSystemTime, test } from "bun:test";
import {
  completeDatePhrase,
  DATE_PHRASE_MAX_LENGTH,
  DATE_SET_MAX_DAYS,
  datePhraseRange,
  parseDatePhrase,
  type DatePhraseOptions,
} from "../../src/lib/components/date-phrase.js";

// "Today" is injected: Thursday 2026-11-12. Nothing here reads the clock.
const base: DatePhraseOptions = { today: "2026-11-12", locale: "en-US" };

function parse(text: string, options: DatePhraseOptions = {}) {
  return parseDatePhrase(text, { ...base, ...options });
}

function date(d: string) {
  return { kind: "date", date: d };
}

function range(from: string, to: string) {
  return { kind: "range", from, to };
}

/** A rolling window ending today, which a picker can match to a preset. */
function rolling(from: string, to: string, days: number) {
  return { kind: "range", from, to, rollingDays: days };
}

const none = { kind: "none" };

test("range years are resolved before date and weekday validation", () => {
  expect(parse("Feb 29 to Mar 1 2028")).toEqual(range("2028-02-29", "2028-03-01"));
  expect(parse("Feb 29 to Jan 5 2025")).toEqual(range("2024-02-29", "2025-01-05"));
  expect(parse("Dec 31 2027 to Feb 29")).toEqual(range("2027-12-31", "2028-02-29"));
  expect(parse("Dec 31 2027 to Sat Jan 1")).toEqual(range("2027-12-31", "2028-01-01"));
  expect(parse("Thu Sep 10 to Oct 20 2025")).toEqual(none);
  expect(parse("Thu Dec 31 to Jan 5 2027")).toEqual(range("2026-12-31", "2027-01-05"));
});

describe("single dates", () => {
  test("today is a rolling one-day window", () => {
    expect(parse("today")).toEqual({ kind: "date", date: "2026-11-12", rollingDays: 1 });
  });

  test.each([
    ["Yesterday", "2026-11-11"],
    ["  TOMORROW  ", "2026-11-13"],
  ])("%p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test("weekday names pick that day of the current, previous or next week", () => {
    // Monday-first: the week of 2026-11-12 runs Nov 9 – Nov 15.
    expect(parse("friday")).toEqual(date("2026-11-13"));
    expect(parse("this Friday")).toEqual(date("2026-11-13"));
    expect(parse("last friday")).toEqual(date("2026-11-06"));
    expect(parse("next fri")).toEqual(date("2026-11-20"));
    expect(parse("monday")).toEqual(date("2026-11-09"));
    expect(parse("sunday")).toEqual(date("2026-11-15"));
    expect(parse("tues")).toEqual(date("2026-11-10"));
    expect(parse("thurs")).toEqual(date("2026-11-12"));
  });

  test("weekStart changes which week a weekday belongs to", () => {
    // Sunday-first: the week of 2026-11-12 runs Nov 8 – Nov 14.
    expect(parse("sunday", { weekStart: "sunday" })).toEqual(date("2026-11-08"));
    expect(parse("sunday", { weekStart: "monday" })).toEqual(date("2026-11-15"));
  });

  test.each([
    ["Sep 10", "2026-09-10"],
    ["September 10", "2026-09-10"],
    ["sept 10", "2026-09-10"],
    ["Sept. 10", "2026-09-10"],
    ["10 Sep", "2026-09-10"],
    ["10th September", "2026-09-10"],
    ["the 1st of March", "2026-03-01"],
    ["September 10, 2025", "2025-09-10"],
    ["10 Sep 2027", "2027-09-10"],
    ["Sep 10 ’25", "2025-09-10"],
    ["10 Sep '27", "2027-09-10"],
    ["sep    10", "2026-09-10"],
  ])("month names: %p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test.each([
    ["2026-09-10", "2026-09-10"],
    ["2024/2/29", "2024-02-29"],
  ])("ISO: %p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test.each([
    ["3 days ago", "2026-11-09"],
    ["a week ago", "2026-11-05"],
    ["two months ago", "2026-09-12"],
    ["1 year ago", "2025-11-12"],
    ["in 3 days", "2026-11-15"],
    ["in 2 weeks", "2026-11-26"],
    ["in a month", "2026-12-12"],
  ])("relative: %p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test("a month shift clamps to the end of a shorter month", () => {
    expect(parse("1 month ago", { today: "2026-03-31" })).toEqual(date("2026-02-28"));
    expect(parse("in 1 month", { today: "2024-01-31" })).toEqual(date("2024-02-29"));
  });

  test("a leading weekday must agree with the date", () => {
    expect(parse("mon sep 10", { today: "2026-06-15" })).toEqual(none); // a Thursday in 2026
    expect(parse("thu sep 10", { today: "2026-06-15" })).toEqual(date("2026-09-10"));
    expect(parse("Fri Sep 11", { today: "2026-06-15" })).toEqual(date("2026-09-11"));
    expect(parse("sat yesterday", { today: "2026-06-15" })).toEqual(none); // Jun 14 is a Sunday
    expect(parse("thu 3 days ago", { today: "2026-06-15" })).toEqual(none); // Jun 12 is a Friday
    expect(parse("fri 3 days ago", { today: "2026-11-12" })).toEqual(none); // Nov 9 is a Monday
    expect(parse("sun mon", { today: "2026-06-15" })).toEqual(none);
    expect(parse("fri fri fri sep 10", { today: "2026-06-15" })).toEqual(none);
    expect(parse("fri fri sep 11", { today: "2026-06-15" })).toEqual(none);
  });
});

describe("numeric dates follow the locale's day/month order", () => {
  test("en-US is month first", () => {
    expect(parse("10/9", { locale: "en-US" })).toEqual(date("2026-10-09"));
    expect(parse("10-9-2025", { locale: "en-US" })).toEqual(date("2025-10-09"));
    expect(parse("12/25/26", { locale: "en-US" })).toEqual(date("2026-12-25"));
    expect(parse("25/12", { locale: "en-US" })).toEqual(none);
  });

  test("en-GB is day first", () => {
    expect(parse("10/9", { locale: "en-GB" })).toEqual(date("2026-09-10"));
    expect(parse("25/12/2026", { locale: "en-GB" })).toEqual(date("2026-12-25"));
    expect(parse("12/25", { locale: "en-GB" })).toEqual(none);
  });

  test("German dotted dates, with and without the trailing dot", () => {
    expect(parse("10.09.", { locale: "de-DE" })).toEqual(date("2026-09-10"));
    expect(parse("10.9.2026", { locale: "de-DE" })).toEqual(date("2026-09-10"));
  });

  test("year-first locales keep day/month order without a year", () => {
    expect(parse("9/10", { locale: "ja-JP" })).toEqual(date("2026-09-10"));
  });

  test("mixed separators are not a date", () => {
    expect(parse("10/9-2026")).toEqual(none);
  });
});

describe("two-digit years slide around today", () => {
  test.each([
    ["Sep 10 '26", "2026-09-10"],
    ["Sep 10 '46", "2046-09-10"],
    ["Sep 10 '47", "1947-09-10"],
    ["Sep 10 '99", "1999-09-10"],
    ["9/10/05", "2005-09-10"],
  ])("%p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test("two-digit years after a month name need an apostrophe; a bare one is a time", () => {
    expect(parse("sep 10 15", { today: "2026-06-15" })).toEqual(none);
    expect(parse("10 sep 15", { today: "2026-06-15" })).toEqual(none);
    expect(parse("Sep 10 '15", { today: "2026-06-15" })).toEqual(date("2015-09-10"));
    // Numeric dates keep bare two-digit years.
    expect(parse("9/10/15", { today: "2026-06-15" })).toEqual(date("2015-09-10"));
  });
});

describe("leap days", () => {
  test("Feb 29 exists only in leap years", () => {
    expect(parse("Feb 29")).toEqual(none); // 2026
    expect(parse("Feb 29 2028")).toEqual(date("2028-02-29"));
    expect(parse("Feb 29", { today: "2028-06-01" })).toEqual(date("2028-02-29"));
    expect(parse("2/29/2100")).toEqual(none); // not a leap year
    expect(parse("2000-02-29")).toEqual(date("2000-02-29"));
  });

  test("impossible dates are no match", () => {
    expect(parse("Sep 31")).toEqual(none);
    expect(parse("2026-13-01")).toEqual(none);
    expect(parse("2026-00-10")).toEqual(none);
    expect(parse("Sep 0")).toEqual(none);
  });
});

describe("ranges", () => {
  test.each([
    ["Sep 10 to Oct 20", "2026-09-10", "2026-10-20"],
    ["September 10 to October 20", "2026-09-10", "2026-10-20"],
    ["sep 10 - oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10 – Oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10—Oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10-Oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10 until Oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10 through Oct 20", "2026-09-10", "2026-10-20"],
    ["from Sep 10 to Oct 20", "2026-09-10", "2026-10-20"],
    ["between Sep 1 and Sep 5", "2026-09-01", "2026-09-05"],
    ["Sep 10-20", "2026-09-10", "2026-09-20"],
    ["Sep 10 to 20", "2026-09-10", "2026-09-20"],
    ["2026-09-10 to 2026-10-20", "2026-09-10", "2026-10-20"],
    ["9/10 - 10/20", "2026-09-10", "2026-10-20"],
    ["yesterday to tomorrow", "2026-11-11", "2026-11-13"],
    ["September to October", "2026-09-01", "2026-10-31"],
    ["last monday to friday", "2026-11-02", "2026-11-13"],
  ])("%p", (text, from, to) => {
    expect(parse(text)).toEqual(range(from, to));
  });

  test.each([
    ["this month to today", "2026-11-01", "2026-11-12"],
    ["today to November", "2026-11-12", "2026-11-30"],
    ["October to 2026", "2026-10-01", "2026-12-31"],
    ["2026 to October", "2026-01-01", "2026-10-31"],
    ["Sep 20 to September", "2026-09-20", "2026-09-30"],
  ])("overlapping endpoints: %p", (text, from, to) => {
    expect(parse(text)).toEqual(range(from, to));
  });

  test("a range typed backwards is swapped", () => {
    expect(parse("Oct 20 to Sep 10")).toEqual(range("2026-09-10", "2026-10-20"));
    expect(parse("2026-10-20 - 2026-09-10")).toEqual(range("2026-09-10", "2026-10-20"));
    expect(parse("Sep 20 to 10")).toEqual(range("2026-09-10", "2026-09-20"));
    expect(parse("today to yesterday")).toEqual(range("2026-11-11", "2026-11-12"));
    expect(parse("Friday to Monday")).toEqual(range("2026-11-09", "2026-11-13"));
    expect(parse("this month to Oct 5")).toEqual(range("2026-10-05", "2026-11-30"));
  });

  test.each([
    ["Dec 5 to this month", "2026-11-01", "2026-12-05"],
    ["Dec 5 to today", "2026-11-12", "2026-12-05"],
    ["Dec 5 to Nov 2026", "2025-12-05", "2026-11-30"],
    ["Dec 5 to next year", "2026-12-05", "2027-12-31"],
    ["Jan 5 to last year", "2025-01-01", "2026-01-05"],
    ["last year to Oct 5", "2025-01-01", "2025-10-05"],
  ])("year inheritance for %p", (text, from, to) => {
    expect(parse(text)).toEqual(range(from, to));
  });

  test("an end with no year crosses into the next year when that is the shorter range", () => {
    expect(parse("Dec 20 to Jan 5")).toEqual(range("2026-12-20", "2027-01-05"));
    expect(parse("Dec 20 2025 to Jan 5")).toEqual(range("2025-12-20", "2026-01-05"));
    expect(parse("Dec 20 to Jan 5 2026")).toEqual(range("2025-12-20", "2026-01-05"));
  });

  test("when only the end names a year, the start takes it", () => {
    const june = { today: "2026-06-15" };
    expect(parse("sep 10 - oct 20 2025", june)).toEqual(range("2025-09-10", "2025-10-20"));
    expect(parse("jan to mar 2025", june)).toEqual(range("2025-01-01", "2025-03-31"));
    expect(parse("Sep 10 to 2025-10-20", june)).toEqual(range("2025-09-10", "2025-10-20"));
    // ... or the year before, when that keeps the start before the end.
    expect(parse("dec 20 - jan 5 2027", { today: "2027-03-01" })).toEqual(
      range("2026-12-20", "2027-01-05"),
    );
  });

  test("the start's year carries to an end without one", () => {
    expect(parse("Sep 10 2025 to Oct 20")).toEqual(range("2025-09-10", "2025-10-20"));
  });

  test("since: from then through today", () => {
    expect(parse("since October")).toEqual(range("2026-10-01", "2026-11-12"));
    expect(parse("since Sep 10")).toEqual(range("2026-09-10", "2026-11-12"));
    expect(parse("since last week")).toEqual(range("2026-11-02", "2026-11-12"));
    expect(parse("since 2025")).toEqual(range("2025-01-01", "2026-11-12"));
    expect(parse("since Friday", { today: "2026-06-15" })).toEqual(
      range("2026-06-12", "2026-06-15"),
    );
    expect(parse("since Monday", { today: "2026-06-15" })).toEqual(
      range("2026-06-15", "2026-06-15"),
    );
    expect(parse("since Friday", { today: "2026-06-15", maxDate: "2026-06-14" })).toEqual(
      range("2026-06-12", "2026-06-14"),
    );
  });

  test("since a month that hasn't started yet this year means last year's", () => {
    expect(parse("since October", { today: "2027-02-03" })).toEqual(
      range("2026-10-01", "2027-02-03"),
    );
    // An explicit future year stays empty.
    expect(parse("since Oct 2027")).toEqual(none);
  });

  test("calendar periods", () => {
    expect(parse("this week")).toEqual(range("2026-11-09", "2026-11-15"));
    expect(parse("last week")).toEqual(range("2026-11-02", "2026-11-08"));
    expect(parse("next week")).toEqual(range("2026-11-16", "2026-11-22"));
    expect(parse("this week", { weekStart: "sunday" })).toEqual(range("2026-11-08", "2026-11-14"));
    expect(parse("this month")).toEqual(range("2026-11-01", "2026-11-30"));
    expect(parse("last month")).toEqual(range("2026-10-01", "2026-10-31"));
    expect(parse("next month")).toEqual(range("2026-12-01", "2026-12-31"));
    expect(parse("this year")).toEqual(range("2026-01-01", "2026-12-31"));
    expect(parse("last year")).toEqual(range("2025-01-01", "2025-12-31"));
  });

  test("rolling windows end today, inclusive, like the relative presets", () => {
    expect(parse("last 30 days")).toEqual(rolling("2026-10-14", "2026-11-12", 30));
    expect(parse("past 7 days")).toEqual(rolling("2026-11-06", "2026-11-12", 7));
    expect(parse("last 2 weeks")).toEqual(rolling("2026-10-30", "2026-11-12", 14));
    expect(parse("last 3 months")).toEqual(range("2026-08-13", "2026-11-12"));
    expect(parse("past week")).toEqual(rolling("2026-11-06", "2026-11-12", 7));
    expect(parse("last 1 year")).toEqual(range("2025-11-13", "2026-11-12"));
    // Not rolling windows ending today: no rollingDays.
    expect(parse("next 10 days")).toEqual(range("2026-11-12", "2026-11-21"));
    expect(parse("this week")).toEqual(range("2026-11-09", "2026-11-15"));
    expect(parse("since November")).toEqual(range("2026-11-01", "2026-11-12"));
    expect(parse("last 30 days to today")).toEqual(range("2026-10-14", "2026-11-12"));
    // Cut short by a bound, a window no longer has its full length.
    expect(parse("last 30 days", { earliestDate: "2026-11-01" })).toEqual(
      range("2026-11-01", "2026-11-12"),
    );
    expect(parse("last 30 days", { maxDate: "2026-11-10" })).toEqual(
      range("2026-10-14", "2026-11-10"),
    );
  });

  test("a bare month or month and year is the whole month", () => {
    expect(parse("September")).toEqual(range("2026-09-01", "2026-09-30"));
    expect(parse("feb")).toEqual(range("2026-02-01", "2026-02-28"));
    expect(parse("Feb 2028")).toEqual(range("2028-02-01", "2028-02-29"));
    expect(parse("2025")).toEqual(range("2025-01-01", "2025-12-31"));
  });
});

describe("year rollover", () => {
  test("relative words cross the year boundary", () => {
    expect(parse("tomorrow", { today: "2026-12-31" })).toEqual(date("2027-01-01"));
    expect(parse("yesterday", { today: "2027-01-01" })).toEqual(date("2026-12-31"));
    expect(parse("next month", { today: "2026-12-15" })).toEqual(range("2027-01-01", "2027-01-31"));
    expect(parse("last month", { today: "2027-01-15" })).toEqual(range("2026-12-01", "2026-12-31"));
    expect(parse("last week", { today: "2027-01-02" })).toEqual(range("2026-12-21", "2026-12-27"));
    expect(parse("last 7 days", { today: "2027-01-03" })).toEqual(
      rolling("2026-12-28", "2027-01-03", 7),
    );
  });

  test("a missing year is the current year, even near the boundary", () => {
    expect(parse("Dec 31", { today: "2027-01-01" })).toEqual(date("2027-12-31"));
  });
});

describe("locale names", () => {
  test("German month and weekday names, alongside English", () => {
    const de = { locale: "de-DE" };
    expect(parse("12. Oktober", de)).toEqual(date("2026-10-12"));
    expect(parse("3 Mär 2027", de)).toEqual(date("2027-03-03"));
    expect(parse("März", de)).toEqual(range("2026-03-01", "2026-03-31"));
    expect(parse("October 12", de)).toEqual(date("2026-10-12"));
    expect(parse("Freitag", de)).toEqual(date("2026-11-13"));
  });

  test("French names match with or without accents and abbreviation dots", () => {
    const fr = { locale: "fr-FR" };
    expect(parse("mar. 10 novembre 2026", fr)).toEqual(date("2026-11-10"));
    expect(parse("mar. 11 novembre 2026", fr)).toEqual(none);
    expect(parse("mar 10", fr)).toEqual(date("2026-03-10"));
    expect(parse("3 févr.", fr)).toEqual(date("2026-02-03"));
    expect(parse("3 fevrier", fr)).toEqual(date("2026-02-03"));
    expect(parse("10 septembre au 20 octobre", fr)).toEqual(none); // keywords stay English
    expect(parse("10 septembre to 20 octobre", fr)).toEqual(range("2026-09-10", "2026-10-20"));
  });

  test("Russian genitive month forms", () => {
    expect(parse("10 сентября", { locale: "ru-RU" })).toEqual(date("2026-09-10"));
    expect(parse("сентябрь", { locale: "ru-RU" })).toEqual(range("2026-09-01", "2026-09-30"));
  });

  test("Gregorian month names whatever the locale's default calendar", () => {
    // Persian "دی" is a Solar Hijri month, not a Gregorian one.
    expect(parse("دی 5", { today: "2026-06-15", locale: "fa" })).toEqual(none);
    expect(parse("5 ژانویه", { today: "2026-06-15", locale: "fa" })).toEqual(date("2026-01-05"));
    expect(parse("September 10", { today: "2026-06-15", locale: "ar-SA" })).toEqual(
      date("2026-09-10"),
    );
    expect(parse("10 سبتمبر", { today: "2026-06-15", locale: "ar-SA" })).toEqual(
      date("2026-09-10"),
    );
    expect(parse("10 سبتمبر", { today: "2026-06-15", locale: "ar-SA-u-ca-islamic" })).toEqual(
      date("2026-09-10"),
    );
  });

  test("Buddhist-era years are not read as Gregorian", () => {
    expect(parse("10/9/2569", { today: "2026-06-15", locale: "th-TH" })).toEqual(none);
    expect(parse("10/9/2026", { today: "2026-06-15", locale: "th-TH" })).toEqual(
      date("2026-09-10"),
    );
  });

  test("names with combining marks match", () => {
    expect(parse("กันยายน 10", { today: "2026-06-15", locale: "th-TH" })).toEqual(
      date("2026-09-10"),
    );
    expect(parse("10 सितंबर", { today: "2026-06-15", locale: "hi-IN" })).toEqual(date("2026-09-10"));
  });
});

describe("bounds", () => {
  test("a single date outside the bounds is no match", () => {
    expect(parse("tomorrow", { maxDate: "2026-11-12" })).toEqual(none);
    expect(parse("today", { maxDate: "2026-11-12" })).toEqual({
      kind: "date",
      date: "2026-11-12",
      rollingDays: 1,
    });
    expect(parse("Jan 1", { earliestDate: "2026-02-01" })).toEqual(none);
  });

  test("a range is clamped to the bounds", () => {
    expect(parse("this week", { maxDate: "2026-11-12" })).toEqual(
      range("2026-11-09", "2026-11-12"),
    );
    expect(parse("this year", { earliestDate: "2026-03-15", maxDate: "2026-11-12" })).toEqual(
      range("2026-03-15", "2026-11-12"),
    );
    // earliestDate may carry a time part, as allFromDate() allows.
    expect(parse("last 30 days", { earliestDate: "2026-11-01T08:00:00Z" })).toEqual(
      range("2026-11-01", "2026-11-12"),
    );
  });

  test("a range with nothing left inside the bounds is no match", () => {
    expect(parse("next month", { maxDate: "2026-11-12" })).toEqual(none);
    expect(parse("last year", { earliestDate: "2026-01-01" })).toEqual(none);
  });

  test("dates stay well-formed: years from 1000 to 100 past today", () => {
    for (const text of [
      "Sep 0999",
      "Sep 10 0999",
      "last several months",
      "past season",
      "next 10000 years",
    ]) {
      expect(parse(text)).toEqual(none);
    }
    expect(parse("Sep 1000")).toEqual(range("1000-09-01", "1000-09-30"));
    expect(parse("0001-01-01", { today: "2026-06-15" })).toEqual(none);
    expect(parse("0999-12-31", { today: "2026-06-15" })).toEqual(none);
    expect(parse("1000-01-01", { today: "2026-06-15" })).toEqual(date("1000-01-01"));
    expect(parse("9999 years ago", { today: "2026-06-15" })).toEqual(none);
    expect(parse("in 9999 years", { today: "2026-06-15" })).toEqual(none);
    expect(parse("last 9999 years", { today: "2026-06-15" })).toEqual(none);
    expect(parse("since 0001", { today: "2026-06-15" })).toEqual(none);
    expect(parse("in 100 years", { today: "2026-06-15" })).toEqual(date("2126-06-15"));
    expect(parse("in 101 years", { today: "2026-06-15" })).toEqual(none);
    expect(parse("999999999 days ago", { today: "2026-06-15" })).toEqual(none);
    expect(parse("300 years ago", { today: "2026-06-15" })).toEqual(date("1726-06-15"));
    expect(parse("last 500 years", { today: "2026-06-15" })).toEqual(
      range("1526-06-16", "2026-06-15"),
    );
    expect(parse("in 2 years", { today: "2026-06-15" })).toEqual(date("2028-06-15"));
    expect(parse("since 1066", { today: "2026-06-15" })).toEqual(range("1066-01-01", "2026-06-15"));
  });
});

describe("no match", () => {
  test.each([
    // Sets of days, deliberately out of scope: never a wrong range.
    "last 3 Fridays",
    "Fridays",
    "weekends",
    "this weekend",
    "weekends since October",
    "Fridays in October",
    "every Monday",
    "Mondays to Fridays",
    // Times of day.
    "tomorrow at 5pm",
    // Incomplete phrases.
    "Sep 10 to",
    "since",
    "last",
    "last 3",
    "in 3",
    "3 days",
    "between Sep 1",
    // Garbage.
    "",
    "   ",
    "asdf",
    "42",
    "0 days ago",
    "Sep 10 to banana",
    "!!!",
  ])("%p", (text) => {
    expect(parse(text)).toEqual(none);
  });

  test("long input is no match without work", () => {
    const long = " ".repeat(8000) + "today";
    expect(parse(long, { today: "2026-06-15" })).toEqual(none);
    expect(parse(" ".repeat(DATE_PHRASE_MAX_LENGTH) + "today", { today: "2026-06-15" })).toEqual(
      none,
    );
  });

  test("empty text and malformed locales never throw", () => {
    expect(parseDatePhrase("", { locale: "not a locale!" })).toEqual(none);
    expect(parse("tomorrow", { today: "2026-06-15", locale: "not a locale!" })).toEqual(
      date("2026-06-16"),
    );
  });
});

test("today defaults to the local current date", () => {
  setSystemTime(new Date(2026, 5, 15, 12));
  try {
    expect(parseDatePhrase("today")).toEqual({ kind: "date", date: "2026-06-15", rollingDays: 1 });
  } finally {
    setSystemTime();
  }
});

describe("datePhraseRange", () => {
  test("a date is a one-day range; none is null", () => {
    expect(datePhraseRange({ kind: "date", date: "2026-09-10" })).toEqual({
      from: "2026-09-10",
      to: "2026-09-10",
    });
    expect(datePhraseRange({ kind: "range", from: "2026-09-10", to: "2026-10-20" })).toEqual({
      from: "2026-09-10",
      to: "2026-10-20",
    });
    expect(datePhraseRange({ kind: "none" })).toBeNull();
  });
});

test("civil phrases survive a skipped local day in Apia", () => {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "-e",
      'import { parseDatePhrase } from "./src/lib/components/date-phrase.ts"; import { presetRange } from "./src/lib/components/date-range.ts"; import { setSystemTime } from "bun:test"; setSystemTime(new Date(2011, 11, 31, 12)); console.log(JSON.stringify([parseDatePhrase("2011-12-30", {today:"2011-12-31"}),parseDatePhrase("last 2 days", {today:"2011-12-31"}),parseDatePhrase("Friday Dec 30 2011", {today:"2011-12-31"}),presetRange(2)]))',
    ],
    cwd: new URL("../..", import.meta.url).pathname,
    env: { ...process.env, TZ: "Pacific/Apia" },
  });
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toEqual([
    { kind: "date", date: "2011-12-30" },
    { kind: "range", from: "2011-12-30", to: "2011-12-31", rollingDays: 2 },
    { kind: "date", date: "2011-12-30" },
    { from: "2011-12-30", to: "2011-12-31" },
  ]);
});
