import { describe, expect, test } from "bun:test";
import { formatCount, formatInitials, formatTokenCount } from "../../src/lib/utils/format.ts";

describe("formatCount", () => {
  test("plain below 1,000", () => {
    expect(formatCount(0, "en")).toBe("0");
    expect(formatCount(516, "en")).toBe("516");
    expect(formatCount(999, "en")).toBe("999");
    expect(formatCount(-42, "en")).toBe("-42");
  });

  test("compact with exactly one decimal from 1,000", () => {
    expect(formatCount(1_000, "en")).toBe("1.0K");
    expect(formatCount(7_912, "en")).toBe("7.9K");
    expect(formatCount(18_000, "en")).toBe("18.0K");
    expect(formatCount(1_000_000, "en")).toBe("1.0M");
    expect(formatCount(32_600_000_000, "en")).toBe("32.6B");
    expect(formatCount(-2_500, "en")).toBe("-2.5K");
  });

  test("follows the locale it is given", () => {
    expect(formatCount(18_000, "fr")).toBe("18,0\u00a0k");
    expect(formatCount(18_000, "fr")).not.toBe(formatCount(18_000, "en"));
  });

  test("stays plain where the locale has no compact unit for the value", () => {
    // Chinese and Japanese compact from 10,000 (万), German from a million.
    expect(formatCount(1_184, "zh-CN")).toBe("1,184");
    expect(formatCount(9_999, "ja")).toBe("9,999");
    expect(formatCount(18_000, "de")).toBe("18.000");
    expect(formatCount(12_000, "zh-CN")).toBe("1.2万");
    expect(formatCount(1_500_000, "de")).toBe("1,5\u00a0Mio.");
  });
});

describe("formatTokenCount", () => {
  test("plain below 1,000 and normalizes negative zero", () => {
    expect(formatTokenCount(0)).toBe("0");
    expect(formatTokenCount(-0)).toBe("0");
    expect(formatTokenCount(850)).toBe("850");
    expect(formatTokenCount(999)).toBe("999");
  });

  test("scales through K, M, B, and T without trailing .0", () => {
    expect(formatTokenCount(1_000)).toBe("1K");
    expect(formatTokenCount(1_234)).toBe("1.2K");
    expect(formatTokenCount(3_000_000)).toBe("3M");
    expect(formatTokenCount(3_500_000)).toBe("3.5M");
    expect(formatTokenCount(4_200_000_000)).toBe("4.2B");
    expect(formatTokenCount(12_340_000_000)).toBe("12.3B");
    expect(formatTokenCount(1_500_000_000_000)).toBe("1.5T");
    expect(formatTokenCount(9_007_199_254_740_991)).toBe("9,007.2T");
  });

  test("promotes across unit boundaries on rounding", () => {
    expect(formatTokenCount(999_949)).toBe("999.9K");
    expect(formatTokenCount(999_950)).toBe("1M");
    expect(formatTokenCount(999_950_000)).toBe("1B");
    expect(formatTokenCount(999_950_000_000)).toBe("1T");
  });

  test("handles negatives and non-finite inputs", () => {
    expect(formatTokenCount(-2_500)).toBe("-2.5K");
    expect(formatTokenCount(-12_340_000_000)).toBe("-12.3B");
    expect(formatTokenCount(Number.NaN)).toBe("—");
    expect(formatTokenCount(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatTokenCount(Number.NEGATIVE_INFINITY)).toBe("—");
  });
});

describe("formatInitials", () => {
  test("first letters of the first two words", () => {
    expect(formatInitials("Ada Lovelace")).toBe("AL");
    expect(formatInitials("ada byron lovelace")).toBe("AB");
    expect(formatInitials("Cher")).toBe("C");
  });

  test("an email address uses its local part", () => {
    expect(formatInitials("jane.doe@example.com")).toBe("JD");
    expect(formatInitials("ops@example.com")).toBe("O");
  });

  test("skips punctuation and keeps non-Latin letters", () => {
    expect(formatInitials("  (Grace)  Hopper ")).toBe("GH");
    expect(formatInitials("Élodie Ñúñez")).toBe("ÉÑ");
    expect(formatInitials("李 小龙")).toBe("李小");
  });

  test("falls back to the first character, then to a question mark", () => {
    expect(formatInitials("@@")).toBe("@");
    expect(formatInitials("   ")).toBe("?");
  });
});
