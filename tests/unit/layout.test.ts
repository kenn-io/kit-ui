import { describe, expect, test } from "bun:test";
import {
  resolveFlexAlign,
  resolveFlexJustify,
  resolveGridMinWidth,
  resolveLayoutGap,
  resolveSplitSideWidth,
} from "../../src/lib/components/layout.js";

describe("layout token resolvers", () => {
  test("resolveLayoutGap maps semantic names and space ladder steps", () => {
    expect(resolveLayoutGap("none")).toBe("0px");
    expect(resolveLayoutGap("field")).toBe("var(--field-gap)");
    expect(resolveLayoutGap("row")).toBe("var(--row-gap)");
    expect(resolveLayoutGap("section")).toBe("var(--section-gap)");
    expect(resolveLayoutGap("group")).toBe("var(--group-gap)");
    expect(resolveLayoutGap(1)).toBe("var(--space-1)");
    expect(resolveLayoutGap(8)).toBe("var(--space-8)");
  });

  test("resolveFlexAlign and resolveFlexJustify map to CSS keywords", () => {
    expect(resolveFlexAlign("start")).toBe("flex-start");
    expect(resolveFlexAlign("end")).toBe("flex-end");
    expect(resolveFlexAlign("center")).toBe("center");
    expect(resolveFlexAlign("baseline")).toBe("baseline");
    expect(resolveFlexAlign("stretch")).toBe("stretch");

    expect(resolveFlexJustify("start")).toBe("flex-start");
    expect(resolveFlexJustify("center")).toBe("center");
    expect(resolveFlexJustify("end")).toBe("flex-end");
  });

  test("resolveGridMinWidth maps named track sizes", () => {
    expect(resolveGridMinWidth("sm")).toBe("12rem");
    expect(resolveGridMinWidth("md")).toBe("16rem");
    expect(resolveGridMinWidth("lg")).toBe("22rem");
  });

  test("resolveSplitSideWidth maps presets and passes through numbers", () => {
    expect(resolveSplitSideWidth("sm")).toBe(260);
    expect(resolveSplitSideWidth("md")).toBe(320);
    expect(resolveSplitSideWidth("lg")).toBe(380);
    expect(resolveSplitSideWidth(220)).toBe(220);
  });
});
