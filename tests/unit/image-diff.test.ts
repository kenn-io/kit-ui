import { describe, expect, test } from "bun:test";
import {
  alignedStageDimensions,
  formatImageDiffMeta,
  swipePercentFromClientX,
} from "../../src/lib/components/image-diff.js";

describe("alignedStageDimensions", () => {
  test("returns the enclosing canvas size when both dimensions are positive", () => {
    expect(
      alignedStageDimensions({ width: 480, height: 360 }, { width: 640, height: 240 }),
    ).toEqual({ width: 640, height: 360 });
  });

  test("returns null when either side is missing or non-positive", () => {
    expect(alignedStageDimensions(null, { width: 640, height: 360 })).toBeNull();
    expect(
      alignedStageDimensions({ width: 0, height: 360 }, { width: 640, height: 360 }),
    ).toBeNull();
    expect(
      alignedStageDimensions({ width: 640, height: Number.NaN }, { width: 640, height: 360 }),
    ).toBeNull();
  });
});

describe("formatImageDiffMeta", () => {
  test("joins pixel dimensions and caller metadata", () => {
    expect(formatImageDiffMeta({ width: 1440, height: 960 }, "42 KB")).toBe("1440 × 960 · 42 KB");
    expect(formatImageDiffMeta({ width: 640, height: 360 })).toBe("640 × 360");
    expect(formatImageDiffMeta(null, " 12 KB ")).toBe("12 KB");
    expect(formatImageDiffMeta(null, "   ")).toBe("");
  });
});

describe("swipePercentFromClientX", () => {
  test("clamps pointer coordinates to [0, 100] and falls back to 50 for zero-width rects", () => {
    expect(swipePercentFromClientX(150, { left: 100, width: 200 })).toBe(25);
    expect(swipePercentFromClientX(50, { left: 100, width: 200 })).toBe(0);
    expect(swipePercentFromClientX(450, { left: 100, width: 200 })).toBe(100);
    expect(swipePercentFromClientX(150, { left: 100, width: 0 })).toBe(50);
  });
});
