import { describe, expect, test } from "bun:test";
import { resolveResourcePresentation } from "../../src/lib/components/resource-state.js";

describe("resolveResourcePresentation", () => {
  test("returns loading before first load with no error", () => {
    expect(resolveResourcePresentation({ loaded: false, itemCount: 0, problem: null })).toBe(
      "loading",
    );
  });

  test("returns initial-error when a problem happens before data loads", () => {
    expect(
      resolveResourcePresentation({
        loaded: false,
        itemCount: 0,
        problem: { title: "Failed", code: 500 },
      }),
    ).toBe("initial-error");
  });

  test("returns stale when a refresh fails after data has already loaded", () => {
    expect(
      resolveResourcePresentation({
        loaded: true,
        itemCount: 5,
        problem: { detail: "Timeout" },
      }),
    ).toBe("stale");
  });

  test("distinguishes empty and filtered-empty once loaded with zero items", () => {
    expect(
      resolveResourcePresentation({ loaded: true, itemCount: 0, problem: null, filtered: false }),
    ).toBe("empty");
    expect(
      resolveResourcePresentation({ loaded: true, itemCount: 0, problem: null, filtered: true }),
    ).toBe("filtered-empty");
  });

  test("returns ready when loaded with items and no problem", () => {
    expect(resolveResourcePresentation({ loaded: true, itemCount: 3, problem: null })).toBe(
      "ready",
    );
  });
});
