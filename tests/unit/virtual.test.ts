import { describe, expect, test } from "bun:test";
import {
  offsetOfIndex,
  RowHeights,
  virtualSlice,
  visibleWindow,
} from "../../src/lib/components/virtual.js";

const fixed = (h: number) => () => h;

describe("virtualSlice", () => {
  test("fixed heights: slices the visible window plus overscan", () => {
    const s = virtualSlice({
      scrollTop: 300,
      viewport: 100,
      count: 100,
      overscan: 2,
      heightOf: fixed(10),
    });
    // visible rows: 30..40; overscan 2 each side
    expect(s.start).toBe(28);
    expect(s.end).toBe(42);
    expect(s.topPad).toBe(280);
    expect(s.totalHeight).toBe(1000);
  });

  test("clamps at the top", () => {
    const s = virtualSlice({
      scrollTop: 0,
      viewport: 50,
      count: 100,
      overscan: 3,
      heightOf: fixed(10),
    });
    expect(s.start).toBe(0);
    expect(s.topPad).toBe(0);
    expect(s.end).toBe(8); // 5 visible + 3 overscan
  });

  test("clamps at the bottom", () => {
    const s = virtualSlice({
      scrollTop: 990,
      viewport: 100,
      count: 100,
      overscan: 4,
      heightOf: fixed(10),
    });
    expect(s.end).toBe(100);
    expect(s.start).toBe(95); // one visible row (99) + 4 overscan
    expect(s.topPad).toBe(950);
  });

  test("empty list", () => {
    const s = virtualSlice({
      scrollTop: 0,
      viewport: 100,
      count: 0,
      heightOf: fixed(10),
    });
    expect(s).toEqual({ start: 0, end: 0, topPad: 0, totalHeight: 0 });
  });

  test("scrolled past the end still returns a valid empty-ish window", () => {
    const s = virtualSlice({
      scrollTop: 5000,
      viewport: 100,
      count: 10,
      overscan: 2,
      heightOf: fixed(10),
    });
    expect(s.totalHeight).toBe(100);
    expect(s.start).toBeGreaterThanOrEqual(0);
    expect(s.end).toBe(10);
    expect(s.start).toBeLessThanOrEqual(s.end);
  });

  test("variable heights: window accounts for measured rows", () => {
    // rows 0..4 are 100px, the rest 10px
    const heightOf = (i: number) => (i < 5 ? 100 : 10);
    const s = virtualSlice({
      scrollTop: 500,
      viewport: 50,
      count: 100,
      overscan: 0,
      heightOf,
    });
    // 500px = exactly past the five 100px rows
    expect(s.start).toBe(5);
    expect(s.topPad).toBe(500);
    expect(s.end).toBe(10); // five 10px rows fill the 50px viewport
    expect(s.totalHeight).toBe(5 * 100 + 95 * 10);
  });

  test("fixedHeight fast path matches the general path", () => {
    const cases = [
      { scrollTop: 0, viewport: 100, count: 100 }, // top clamp
      { scrollTop: 300, viewport: 100, count: 100 }, // row-aligned
      { scrollTop: 305, viewport: 73, count: 100 }, // mid-row
      { scrollTop: 990, viewport: 100, count: 100 }, // bottom clamp
      { scrollTop: 5000, viewport: 100, count: 10 }, // scrolled past end
      { scrollTop: -30, viewport: 100, count: 50 }, // overscroll bounce
      { scrollTop: 40, viewport: 100, count: 3 }, // list shorter than viewport
      { scrollTop: 0, viewport: 100, count: 0 }, // empty
    ];
    for (const input of cases) {
      for (const overscan of [0, 2, 4]) {
        const general = virtualSlice({ ...input, overscan, heightOf: fixed(10) });
        const fast = virtualSlice({ ...input, overscan, heightOf: fixed(10), fixedHeight: 10 });
        expect(fast).toEqual(general);
      }
    }
  });

  test("negative scrollTop (overscroll bounce) behaves like 0", () => {
    const s = virtualSlice({
      scrollTop: -30,
      viewport: 100,
      count: 50,
      overscan: 1,
      heightOf: fixed(20),
    });
    expect(s.start).toBe(0);
    expect(s.topPad).toBe(0);
  });
});

describe("offsetOfIndex", () => {
  test("fixed", () => {
    expect(offsetOfIndex(7, 100, fixed(12))).toBe(84);
  });

  test("variable", () => {
    const heightOf = (i: number) => (i % 2 === 0 ? 10 : 30);
    expect(offsetOfIndex(4, 100, heightOf)).toBe(80);
  });

  test("clamps out-of-range indexes", () => {
    expect(offsetOfIndex(-5, 10, fixed(10))).toBe(0);
    expect(offsetOfIndex(50, 10, fixed(10))).toBe(100);
  });

  test("fixedHeight fast path matches the general path", () => {
    for (const index of [-5, 0, 7, 10, 50]) {
      expect(offsetOfIndex(index, 10, fixed(10), 10)).toBe(offsetOfIndex(index, 10, fixed(10)));
    }
  });
});

describe("visibleWindow", () => {
  test("a body scrolled past the top of its container starts mid-body", () => {
    // Container spans 100..500 on screen; the body started 900px above it.
    expect(visibleWindow(-800, { top: 100, bottom: 500 })).toEqual({
      scrollTop: 900,
      viewport: 400,
    });
  });

  test("a scroller below the window still shows its whole client area", () => {
    // The scroller's client box spans 1200..1600, past the window's bottom;
    // the body starts 50px above its top.
    expect(visibleWindow(1150, { top: 1200, bottom: 1600 })).toEqual({
      scrollTop: 50,
      viewport: 400,
    });
  });

  test("a body below the visible area shows only from its own top", () => {
    expect(visibleWindow(700, { top: 0, bottom: 1000 })).toEqual({
      scrollTop: 0,
      viewport: 300,
    });
    expect(visibleWindow(1200, { top: 0, bottom: 1000 })).toEqual({
      scrollTop: 0,
      viewport: 0,
    });
  });
});

describe("RowHeights", () => {
  const idsOf = (list: { id: string }[]) => list.map((row) => row.id);
  const rows = (...ids: string[]) => ids.map((id) => ({ id }));

  test("keyed heights follow their rows through an insert above them", () => {
    const heights = new RowHeights<{ id: string }>();
    heights.sync(rows("a", "b", "c"), idsOf(rows("a", "b", "c")));
    heights.set(0, 30);
    heights.set(1, 120);
    heights.set(2, 45);
    // A detail row opens under "a", pushing "b" and "c" down one index.
    expect(
      heights.sync(rows("a", "a:detail", "b", "c"), idsOf(rows("a", "a:detail", "b", "c"))),
    ).toBe(false);
    expect([0, 1, 2, 3].map((i) => heights.get(i))).toEqual([30, undefined, 120, 45]);
  });

  test("keyed heights survive appends and reorders, and drop removed rows", () => {
    const heights = new RowHeights<{ id: string }>();
    heights.sync(rows("a", "b"), idsOf(rows("a", "b")));
    heights.set(0, 30);
    heights.set(1, 60);
    heights.sync(rows("b", "a", "c"), idsOf(rows("b", "a", "c")));
    expect([0, 1, 2].map((i) => heights.get(i))).toEqual([60, 30, undefined]);
    heights.sync(rows("a"), idsOf(rows("a")));
    // "b" was removed, so coming back it is measured afresh.
    heights.sync(rows("a", "b"), idsOf(rows("a", "b")));
    expect([0, 1].map((i) => heights.get(i))).toEqual([30, undefined]);
  });

  test("keyed heights follow rows appended and inserted into the same array", () => {
    const heights = new RowHeights<{ id: string }>();
    const list = rows("a", "b");
    heights.sync(list, idsOf(list));
    heights.set(0, 30);
    heights.set(1, 120);
    // A reactive array changed in place keeps its identity; its keys are new.
    list.push({ id: "c" }, { id: "d" });
    heights.sync(list, idsOf(list));
    expect([0, 1, 2, 3].map((i) => heights.get(i))).toEqual([30, 120, undefined, undefined]);
    heights.set(2, 45);
    heights.set(3, 80);
    list.splice(1, 0, { id: "a:detail" });
    heights.sync(list, idsOf(list));
    expect([0, 1, 2, 3, 4].map((i) => heights.get(i))).toEqual([30, undefined, 120, 45, 80]);
  });

  test("index heights are dropped for a new array, which may name other rows", () => {
    const heights = new RowHeights<{ id: string }>();
    const first = rows("a", "b");
    expect(heights.sync(first)).toBe(false);
    heights.set(0, 30);
    expect(heights.sync(first)).toBe(false);
    expect(heights.get(0)).toBe(30);
    expect(heights.sync(rows("b", "a"))).toBe(true);
    expect(heights.get(0)).toBeUndefined();
  });

  test("set reports only a changed height", () => {
    const heights = new RowHeights<{ id: string }>();
    heights.sync(rows("a"), idsOf(rows("a")));
    expect(heights.set(0, 30)).toBe(true);
    expect(heights.set(0, 30)).toBe(false);
    expect(heights.set(0, 31)).toBe(true);
  });

  // Rows measured to a spread of heights, some left at the estimate.
  function measuredRows(count: number, estimate: number) {
    const heights = new RowHeights<number>();
    const items = Array.from({ length: count }, (_, i) => i);
    heights.sync(items);
    heights.estimate(estimate);
    const heightOf = (i: number) => heights.get(i) ?? estimate;
    return { heights, items, heightOf };
  }

  test("offsets and windows match a walk over every row", () => {
    for (const count of [0, 1, 2, 7, 64, 100, 257]) {
      const { heights, heightOf } = measuredRows(count, 30);
      // Before, while, and after rows are measured, out of order.
      for (let step = 0; step <= count; step += 1) {
        if (step > 0) heights.set((step * 37) % count, 10 + ((step * 53) % 90));
        if (step % 16 !== 0 && step !== count) continue;
        for (let i = 0; i <= count; i += 9) {
          expect(heights.offsetOf(i)).toBeCloseTo(offsetOfIndex(i, count, heightOf), 6);
        }
        const total = offsetOfIndex(count, count, heightOf);
        for (const scrollTop of [-20, 0, 1, 30, total / 3, total - 1, total, total + 500]) {
          for (const viewport of [0, 1, 200]) {
            for (const overscan of [0, 4]) {
              const expected = virtualSlice({ scrollTop, viewport, count, overscan, heightOf });
              const actual = heights.slice(scrollTop, viewport, overscan);
              expect({ start: actual.start, end: actual.end }).toEqual({
                start: expected.start,
                end: expected.end,
              });
              expect(actual.topPad).toBeCloseTo(expected.topPad, 6);
              expect(actual.totalHeight).toBeCloseTo(expected.totalHeight, 6);
            }
          }
        }
      }
    }
  });

  test("a fractional index counts the row it falls in", () => {
    const heights = new RowHeights<number>();
    heights.sync([0, 1, 2, 3]);
    heights.estimate(10);
    heights.set(1, 25);
    for (const index of [0.5, 1, 1.5, 3.2, 9.9]) {
      expect(heights.offsetOf(index)).toBe(offsetOfIndex(index, 4, (i) => (i === 1 ? 25 : 10)));
    }
  });

  test("offsets follow a changed estimate, a remeasured row, and new rows", () => {
    const heights = new RowHeights<string>();
    heights.sync(["a", "b", "c"], ["a", "b", "c"]);
    heights.estimate(10);
    heights.set(1, 50);
    expect([0, 1, 2, 3].map((i) => heights.offsetOf(i))).toEqual([0, 10, 60, 70]);
    heights.estimate(20);
    expect([0, 1, 2, 3].map((i) => heights.offsetOf(i))).toEqual([0, 20, 70, 90]);
    heights.set(1, 5);
    expect(heights.offsetOf(3)).toBe(45);
    heights.sync(["x", "a", "b", "c", "d"], ["x", "a", "b", "c", "d"]);
    expect([0, 1, 2, 3, 4, 5].map((i) => heights.offsetOf(i))).toEqual([0, 20, 40, 45, 65, 85]);
  });

  test("offsets follow index-keyed rows pushed onto the same array", () => {
    const heights = new RowHeights<string>();
    const items = ["a", "b"];
    heights.sync(items);
    heights.estimate(10);
    heights.set(0, 30);
    expect(heights.offsetOf(2)).toBe(40);
    items.push("c");
    heights.sync(items);
    expect(heights.offsetOf(3)).toBe(50);
  });
});
