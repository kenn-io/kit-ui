import { describe, expect, test } from "bun:test";
import {
  DATE_PHRASE_MAX_LENGTH,
  parseDatePhrase,
  type DatePhraseOptions,
  type DatePhraseResult,
} from "../../src/lib/components/date-phrase.js";

// "Today" is injected: Thursday 2026-11-12. Nothing here reads the clock.
const base: DatePhraseOptions = { today: "2026-11-12", locale: "en-US" };

function parse(text: string, options: DatePhraseOptions = {}): DatePhraseResult {
  return parseDatePhrase(text, { ...base, ...options });
}

const date = (d: string): DatePhraseResult => ({ kind: "date", date: d });
const range = (from: string, to: string): DatePhraseResult => ({ kind: "range", from, to });
/** A window ending today, which a picker can match to a relative preset. */
const rolling = (from: string, to: string, rollingDays: number): DatePhraseResult => ({
  kind: "range",
  from,
  to,
  rollingDays,
});
const none: DatePhraseResult = { kind: "none" };

describe("single dates", () => {
  test.each([
    ["today", "2026-11-12"],
    ["Yesterday", "2026-11-11"],
    ["  TOMORROW  ", "2026-11-13"],
    ["friday", "2026-11-13"],
    ["this Friday", "2026-11-13"],
    ["last friday", "2026-11-06"],
    ["next fri", "2026-11-20"],
    ["sunday", "2026-11-15"],
    ["thurs", "2026-11-12"],
    ["Sep 10", "2026-09-10"],
    ["Sept. 10", "2026-09-10"],
    ["10th September", "2026-09-10"],
    ["the 1st of March", "2026-03-01"],
    ["September 10, 2025", "2025-09-10"],
    ["Sep 10 ’25", "2025-09-10"],
    ["Sep 10 '99", "1999-09-10"],
    ["2026-09-10", "2026-09-10"],
    ["2024/2/29", "2024-02-29"],
    ["3 days ago", "2026-11-09"],
    ["a week ago", "2026-11-05"],
    ["two months ago", "2026-09-12"],
    ["in 2 weeks", "2026-11-26"],
    ["in a month", "2026-12-12"],
  ])("%p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test("weekStart decides which week a weekday belongs to", () => {
    expect(parse("sunday", { weekStart: "sunday" })).toEqual(date("2026-11-08"));
    expect(parse("sunday", { weekStart: "monday" })).toEqual(date("2026-11-15"));
  });

  test("a month shift clamps to the end of a shorter month", () => {
    expect(parse("1 month ago", { today: "2026-03-31" })).toEqual(date("2026-02-28"));
  });

  test("a leading weekday must agree with the date", () => {
    expect(parse("thu sep 10")).toEqual(date("2026-09-10"));
    expect(parse("mon sep 10")).toEqual(none);
    expect(parse("sat yesterday")).toEqual(none);
  });

  test("a bare two-digit year after a month name is no match", () => {
    expect(parse("sep 10 15")).toEqual(none);
    expect(parse("9/10/15")).toEqual(date("2015-09-10"));
  });

  test("impossible dates are no match", () => {
    for (const text of ["Feb 29", "Sep 31", "2026-13-01", "2/29/2100", "Sep 0"]) {
      expect(parse(text)).toEqual(none);
    }
    expect(parse("Feb 29 2028")).toEqual(date("2028-02-29"));
  });
});

describe("day-month-year with hyphens, as spreadsheets write it", () => {
  test.each([
    ["15-Aug-2025", "2025-08-15"],
    ["5-aug-2025", "2025-08-05"],
    ["15-August-2025", "2025-08-15"],
    ["15-Aug-25", "2025-08-15"],
    ["15-Aug-99", "1999-08-15"],
    ["Fri 15-Aug-2025", "2025-08-15"],
  ])("%p", (text, expected) => {
    expect(parse(text)).toEqual(date(expected));
  });

  test("month names of the locale, with or without a period", () => {
    expect(parse("3-févr.-2025", { locale: "fr-FR" })).toEqual(date("2025-02-03"));
    expect(parse("3-Okt-25", { locale: "de-DE" })).toEqual(date("2025-10-03"));
  });

  test("both ends of a range", () => {
    expect(parse("15-Aug-2025 to 3-Sep-2025")).toEqual(range("2025-08-15", "2025-09-03"));
    expect(parse("15-Aug-25 – 3-Sep-25")).toEqual(range("2025-08-15", "2025-09-03"));
    expect(parse("15-Aug-2025-3-Sep-2025")).toEqual(range("2025-08-15", "2025-09-03"));
    expect(parse("from 15-Aug-25-3-Sep-25")).toEqual(range("2025-08-15", "2025-09-03"));
  });

  test("an impossible date is no match, never a range", () => {
    // In a leap year, "29-Feb" alone would be a real start for a range.
    for (const today of ["2026-11-12", "2028-11-12"]) {
      for (const text of [
        "29-Feb-2025",
        "29-Feb-25",
        "31-Sep-2025",
        "0-Aug-2025",
        "15-Foo-2025",
        "29-Feb-2025-3-Mar-2025",
        "15-Aug-2025-31-Sep-2025",
        "10-Sep-20-Oct",
      ]) {
        expect(parse(text, { today })).toEqual(none);
      }
    }
    expect(parse("Mon 15-Aug-2025")).toEqual(none);
  });

  test("a hyphen between two month names still joins a range", () => {
    expect(parse("Sep 10-Oct 20")).toEqual(range("2026-09-10", "2026-10-20"));
    expect(parse("10 Sep-20 Oct 2025")).toEqual(range("2025-09-10", "2025-10-20"));
  });
});

describe("numeric dates follow the locale's day/month order", () => {
  test("month first in en-US, day first in en-GB and de-DE", () => {
    expect(parse("10/9", { locale: "en-US" })).toEqual(date("2026-10-09"));
    expect(parse("25/12", { locale: "en-US" })).toEqual(none);
    expect(parse("10/9", { locale: "en-GB" })).toEqual(date("2026-09-10"));
    expect(parse("25/12/2026", { locale: "en-GB" })).toEqual(date("2026-12-25"));
    expect(parse("10.9.2026", { locale: "de-DE" })).toEqual(date("2026-09-10"));
    expect(parse("10/9-2026")).toEqual(none);
  });
});

describe("ranges", () => {
  test.each([
    ["Sep 10 to Oct 20", "2026-09-10", "2026-10-20"],
    ["sep 10 - oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10 – Oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10-Oct 20", "2026-09-10", "2026-10-20"],
    ["Sep 10 through Oct 20", "2026-09-10", "2026-10-20"],
    ["from Sep 10 until Oct 20", "2026-09-10", "2026-10-20"],
    ["between Sep 1 and Sep 5", "2026-09-01", "2026-09-05"],
    ["Sep 10-20", "2026-09-10", "2026-09-20"],
    ["Sep 10 to 20", "2026-09-10", "2026-09-20"],
    ["2026-09-10 to 2026-10-20", "2026-09-10", "2026-10-20"],
    ["9/10 - 10/20", "2026-09-10", "2026-10-20"],
    ["September to October", "2026-09-01", "2026-10-31"],
    ["this month to today", "2026-11-01", "2026-11-12"],
    ["2026 to October", "2026-01-01", "2026-10-31"],
  ])("%p", (text, from, to) => {
    expect(parse(text)).toEqual(range(from, to));
  });

  test("ends typed out of order are swapped", () => {
    expect(parse("Oct 20 to Sep 10")).toEqual(range("2026-09-10", "2026-10-20"));
    expect(parse("Sep 20 to 10")).toEqual(range("2026-09-10", "2026-09-20"));
    expect(parse("today to yesterday")).toEqual(range("2026-11-11", "2026-11-12"));
    expect(parse("Dec 5 to this month")).toEqual(range("2026-11-01", "2026-12-05"));
  });

  test("an end without a year crosses into the next year when that is shorter", () => {
    expect(parse("Dec 20 to Jan 5")).toEqual(range("2026-12-20", "2027-01-05"));
    expect(parse("Dec 20 2025 to Jan 5")).toEqual(range("2025-12-20", "2026-01-05"));
    expect(parse("Dec 31 2027 to Feb 29")).toEqual(range("2027-12-31", "2028-02-29"));
    expect(parse("Dec 31 2027 to Sat Jan 1")).toEqual(range("2027-12-31", "2028-01-01"));
  });

  test.each([
    ["2026-12-31", "tomorrow to Jan 5", "2027-01-01", "2027-01-05"],
    ["2026-12-31", "tomorrow to Tue Jan 5", "2027-01-01", "2027-01-05"],
    ["2026-12-30", "next week to Jan 20", "2027-01-04", "2027-01-20"],
    ["2026-12-15", "in 3 weeks to Jan 20", "2027-01-05", "2027-01-20"],
    // Next week is Dec 28 to Jan 3.
    ["2026-12-25", "next week to Dec 30", "2026-12-28", "2026-12-30"],
    ["2026-12-25", "next week to Jan 20", "2026-12-28", "2027-01-20"],
    ["2027-01-02", "3 days ago to Nov 5", "2026-12-30", "2027-11-05"],
    ["2026-11-12", "last year to Mar 5", "2025-01-01", "2026-03-05"],
    ["2027-01-02", "3 days ago to Dec 31", "2026-12-30", "2026-12-31"],
    // December 31 is a Friday in 2027 only.
    ["2027-01-02", "3 days ago to Fri Dec 31", "2026-12-30", "2027-12-31"],
    ["2025-12-31", "2 years ago to Feb 29", "2023-12-31", "2024-02-29"],
    ["2026-12-31", "a year ago to Dec 31", "2025-12-31", "2026-12-31"],
    ["2027-01-02", "2 years ago to December", "2025-01-02", "2026-12-31"],
    ["2026-11-12", "2 weeks ago to Dec 5", "2026-10-29", "2026-12-05"],
    ["2027-01-02", "3 days ago to December", "2026-12-30", "2026-12-31"],
    // January 1 is a Saturday in 2028, and October 9 one in 2027.
    ["2026-12-31", "this week to Feb 29", "2026-12-28", "2028-02-29"],
    ["2026-12-31", "in 6 months to Sat Jan 1", "2027-06-30", "2028-01-01"],
    ["2026-11-12", "Oct 20 to Sat Oct 9", "2026-10-20", "2027-10-09"],
    // Typed backwards, when that is the shorter range.
    ["2026-12-15", "in 3 weeks to Jan 4", "2027-01-04", "2027-01-05"],
    ["2026-01-01", "in 2 years to Dec 31", "2027-12-31", "2028-01-01"],
    ["2026-12-15", "in 3 weeks to Mon Jan 4", "2027-01-04", "2027-01-05"],
    ["2026-12-15", "in 3 weeks to January", "2027-01-05", "2027-01-31"],
    ["2026-12-31", "tomorrow to Dec 31", "2026-12-31", "2027-01-01"],
    ["2026-12-31", "tomorrow to Thu Dec 31", "2026-12-31", "2027-01-01"],
  ])("on %s, %p ends in the year of a relative start", (today, text, from, to) => {
    expect(parse(text, { today })).toEqual(range(from, to));
  });

  test("a relative start does not reach for a leap day years away", () => {
    expect(parse("yesterday to Feb 29", { today: "2027-01-01" })).toEqual(none);
  });

  test("a year written only on the end applies to the start", () => {
    expect(parse("jan to mar 2025")).toEqual(range("2025-01-01", "2025-03-31"));
    expect(parse("Sep 10 to 2025-10-20")).toEqual(range("2025-09-10", "2025-10-20"));
    expect(parse("Dec 20 to Jan 5 2026")).toEqual(range("2025-12-20", "2026-01-05"));
    expect(parse("Feb 29 to Mar 1 2028")).toEqual(range("2028-02-29", "2028-03-01"));
    expect(parse("Feb 29 to Jan 5 2025")).toEqual(range("2024-02-29", "2025-01-05"));
    expect(parse("Thu Dec 31 to Jan 5 2027")).toEqual(range("2026-12-31", "2027-01-05"));
    // Ends typed backwards within the written year swap there rather than
    // reaching back into the year before.
    expect(parse("Oct 20 to Sep 10 2025")).toEqual(range("2025-09-10", "2025-10-20"));
    expect(parse("Feb 29 to Jan 5 2028")).toEqual(range("2028-01-05", "2028-02-29"));
    // Sep 10 2025 is a Wednesday.
    expect(parse("Thu Sep 10 to Oct 20 2025")).toEqual(none);
    // A relative end names no year to borrow.
    expect(parse("Dec 5 to next year")).toEqual(range("2026-12-05", "2027-12-31"));
  });

  test("since: from then through today", () => {
    expect(parse("since October")).toEqual(range("2026-10-01", "2026-11-12"));
    expect(parse("since last week")).toEqual(range("2026-11-02", "2026-11-12"));
    expect(parse("since 2025")).toEqual(range("2025-01-01", "2026-11-12"));
    // Not yet this week, so last week's Saturday.
    expect(parse("since Saturday")).toEqual(range("2026-11-07", "2026-11-12"));
    expect(parse("since October", { today: "2027-02-03" })).toEqual(
      range("2026-10-01", "2027-02-03"),
    );
    expect(parse("since Oct 2027")).toEqual(none);
  });

  test("calendar periods", () => {
    expect(parse("this week")).toEqual(range("2026-11-09", "2026-11-15"));
    expect(parse("last week", { weekStart: "sunday" })).toEqual(range("2026-11-01", "2026-11-07"));
    expect(parse("next month")).toEqual(range("2026-12-01", "2026-12-31"));
    expect(parse("last year")).toEqual(range("2025-01-01", "2025-12-31"));
    expect(parse("feb")).toEqual(range("2026-02-01", "2026-02-28"));
    expect(parse("Feb 2028")).toEqual(range("2028-02-01", "2028-02-29"));
    expect(parse("2025")).toEqual(range("2025-01-01", "2025-12-31"));
  });

  test("windows of days or weeks ending today carry their length", () => {
    expect(parse("last 30 days")).toEqual(rolling("2026-10-14", "2026-11-12", 30));
    expect(parse("past week")).toEqual(rolling("2026-11-06", "2026-11-12", 7));
    expect(parse("last 2 weeks")).toEqual(rolling("2026-10-30", "2026-11-12", 14));
    expect(parse("last 3 months")).toEqual(range("2026-08-13", "2026-11-12"));
    expect(parse("next 10 days")).toEqual(range("2026-11-12", "2026-11-21"));
    // Cut short by maxDate, the window no longer ends today.
    expect(parse("last 30 days", { maxDate: "2026-11-10" })).toEqual(
      range("2026-10-14", "2026-11-10"),
    );
  });
});

describe("locale names", () => {
  test("German names, alongside English", () => {
    const de = { locale: "de-DE" };
    expect(parse("12. Oktober", de)).toEqual(date("2026-10-12"));
    expect(parse("März", de)).toEqual(range("2026-03-01", "2026-03-31"));
    expect(parse("October 12", de)).toEqual(date("2026-10-12"));
    expect(parse("Freitag", de)).toEqual(date("2026-11-13"));
  });

  test("French names with or without accents; a weekday that shares a month name", () => {
    const fr = { locale: "fr-FR" };
    expect(parse("3 févr.", fr)).toEqual(date("2026-02-03"));
    expect(parse("3 fevrier", fr)).toEqual(date("2026-02-03"));
    expect(parse("mar. 10 novembre 2026", fr)).toEqual(date("2026-11-10"));
    expect(parse("mar 10", fr)).toEqual(date("2026-03-10"));
  });

  test("inflected and non-Latin month names", () => {
    expect(parse("10 сентября", { locale: "ru-RU" })).toEqual(date("2026-09-10"));
    expect(parse("กันยายน 10", { locale: "th-TH" })).toEqual(date("2026-09-10"));
    expect(parse("10 سبتمبر", { locale: "ar-SA-u-ca-islamic" })).toEqual(date("2026-09-10"));
  });

  test("names that differ only in an accent", () => {
    const sk = { locale: "sk-SK" };
    expect(parse("št", sk)).toEqual(date("2026-11-12"));
    expect(parse("ŠT", sk)).toEqual(date("2026-11-12"));
    expect(parse("s\u030Ct", sk)).toEqual(date("2026-11-12"));
    expect(parse("st", sk)).toEqual(date("2026-11-11"));
    expect(parse("stvrtok", sk)).toEqual(date("2026-11-12"));
    expect(parse("št 10. 9. 2026", sk)).toEqual(date("2026-09-10"));
    expect(parse("st 10. 9. 2026", sk)).toEqual(none);
  });

  test("months that differ only in an accent never swap", () => {
    // Jola writes "Su" for June and "Sú" for July; June has 30 days.
    expect(parse("31 Su 2026", { locale: "dyo-SN" })).toEqual(none);
    expect(parse("30 Su 2026", { locale: "dyo-SN" })).toEqual(date("2026-06-30"));
    expect(parse("1 Sú 2026", { locale: "dyo-SN" })).toEqual(date("2026-07-01"));
  });

  test.each([
    ["cs-CZ", "10. 9. 2026"],
    ["cs-CZ", "10.9. 2026"],
    ["sl-SI", "10. 09. 2026"],
    ["hr-HR", "10. 09. 2026."],
    ["ko-KR", "2026. 9. 10."],
    ["es-ES", "10 de septiembre de 2026"],
    ["pt-BR", "qui., 10 de set. de 2026"],
    ["ru-RU", "10 сентября 2026 г."],
    ["ja-JP", "2026年09月10日"],
    ["zh-CN", "2026年9月10日"],
    ["ko-KR", "2026년 9월 10일"],
  ])("%s reads %p", (locale, text) => {
    expect(parse(text, { locale })).toEqual(date("2026-09-10"));
  });

  test.each([
    "cs",
    "sk",
    "hu",
    "hr",
    "pt-BR",
    "ja",
    "zh-CN",
    "zh-TW",
    "ko",
    "es",
    "ru",
    "uk",
    "bg",
    "sr",
    "lt",
    "lv",
    "he",
    "th",
    "vi",
    "ca",
    "de",
    "fr",
    "pl",
    "ar",
    "en-US",
  ])("%s reads every date as the browser writes it", (locale) => {
    for (const month of ["short", "long"] as const) {
      for (const iso of [
        "2025-01-02",
        "2025-01-01",
        "2025-09-09",
        "2025-05-12",
        "2025-10-11",
        "2025-12-31",
      ]) {
        const write = (options: Intl.DateTimeFormatOptions) =>
          new Intl.DateTimeFormat(locale, {
            ...options,
            month,
            day: "numeric",
            calendar: "gregory",
            numberingSystem: "latn",
            timeZone: "UTC",
          }).format(new Date(`${iso}T00:00:00Z`));
        expect(parse(write({ year: "numeric" }), { locale })).toEqual(date(iso));
        expect(parse(write({}), { locale })).toEqual(date(iso.replace("2025", "2026")));
      }
    }
  });

  test("a range between two dates as the language writes them", () => {
    expect(parse("10. 9. – 20. 10. 2025", { locale: "cs-CZ" })).toEqual(
      range("2025-09-10", "2025-10-20"),
    );
    expect(parse("10 de set. - 20 de out. de 2025", { locale: "pt-BR" })).toEqual(
      range("2025-09-10", "2025-10-20"),
    );
  });

  test("spaced dots join only a day and a month", () => {
    expect(parse("Sep 10. 2025")).toEqual(date("2025-09-10"));
    expect(parse("31. 2. 2026", { locale: "cs-CZ" })).toEqual(none);
    expect(parse("10 9 2026", { locale: "cs-CZ" })).toEqual(none);
  });

  test("a malformed locale tag falls back to English", () => {
    expect(parse("Sep 10", { locale: "not a locale!" })).toEqual(date("2026-09-10"));
  });
});

describe("bounds", () => {
  test("a single date after maxDate is no match; a range is cut off", () => {
    expect(parse("tomorrow", { maxDate: "2026-11-12" })).toEqual(none);
    expect(parse("today", { maxDate: "2026-11-12" })).toEqual(date("2026-11-12"));
    expect(parse("this week", { maxDate: "2026-11-12" })).toEqual(
      range("2026-11-09", "2026-11-12"),
    );
    expect(parse("next month", { maxDate: "2026-11-12" })).toEqual(none);
  });

  test("years stay between 1900 and 100 years from today", () => {
    expect(parse("1900-01-01")).toEqual(date("1900-01-01"));
    expect(parse("in 100 years")).toEqual(date("2126-11-12"));
    for (const text of [
      "1899-12-31",
      "Sep 0001",
      "since 1066",
      "in 101 years",
      "9999 years ago",
      "last 9999 years",
      "999999999 days ago",
    ]) {
      expect(parse(text)).toEqual(none);
    }
  });
});

describe("no match", () => {
  test.each([
    "last 3 Fridays",
    "weekends",
    "tomorrow at 5pm",
    "Sep 10 to",
    "since",
    "last 3",
    "3 days",
    "between Sep 1",
    "",
    "   ",
    "asdf",
    // Inherited object property names are not words the parser knows.
    "last constructor months",
    "past constructor",
    "toString",
  ])("%p", (text) => {
    expect(parse(text)).toEqual(none);
  });

  test("text over the length limit is no match even when it would parse", () => {
    const padded = `${" ".repeat(DATE_PHRASE_MAX_LENGTH)}today`;
    expect(parse(padded.slice(-DATE_PHRASE_MAX_LENGTH))).toEqual(date("2026-11-12"));
    expect(parse(padded)).toEqual(none);
  });
});

test("Russian month names distinguish й from и", () => {
  expect(parse("10 май", { locale: "ru-RU" })).toEqual(date("2026-05-10"));
  expect(parse("10 маи", { locale: "ru-RU" })).toEqual(none);
});
