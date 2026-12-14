import { expect, test, type Locator, type Page } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

test("the copy button announces the localized copied label", async ({ page, context }) => {
  await gotoPage(page, "code-block");
  const readClipboard = await clipboardReader(page, context);

  const block = page.getByTestId("code-block-localized");
  const copy = block.getByRole("button", { name: "Code kopieren" });
  await expect(copy).toHaveAttribute("title", "Code kopieren");

  await copy.click();
  const copied = block.getByRole("button", { name: "Kopiert" });
  await expect(copied).toHaveAttribute("title", "Kopiert");
  await expect(block.getByRole("button", { name: "Copied" })).toHaveCount(0);
  expect(await readClipboard()).toContain("interface Session");
});

// Mounts one CodeBlock and returns its scrolling body.
async function mountCodeBlock(
  page: Page,
  props: { code: string; maxHeight?: string; wrap?: boolean },
  dir: "ltr" | "rtl" = "ltr",
): Promise<Locator> {
  await gotoPage(page, "code-block");
  await page.evaluate(
    async ({ props, dir }) => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: CodeBlock } = await import("/src/lib/components/CodeBlock.svelte");
      document.body.replaceChildren();
      const target = document.createElement("div");
      target.dir = dir;
      target.style.cssText = "width:400px;padding:24px";
      document.body.append(target);
      mount(CodeBlock, { target, props });
    },
    { props, dir },
  );
  return page.locator(".kit-code-block__body");
}

function codeLines(count: number, text = "line"): string {
  return Array.from({ length: count }, (_, i) => `${text} ${i + 1}`).join("\n");
}

function visibleLines(body: Locator): Promise<number> {
  return body.evaluate(
    (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
  );
}

async function expectFades(body: Locator, top: boolean, bottom: boolean): Promise<void> {
  for (const [edge, on] of [
    ["top", top],
    ["bottom", bottom],
  ] as const) {
    await expect
      .poll(() =>
        body.evaluate((el, name) => el.hasAttribute(name), `data-kit-scroll-fade-${edge}`),
      )
      .toBe(on);
  }
}

test("a capped block rests on a whole line and fades while more lies below", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(40), maxHeight: "360px" });

  const lines = await visibleLines(body);
  expect(lines).toBeCloseTo(Math.round(lines), 1);
  await expectFades(body, false, true);

  await body.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expectFades(body, true, false);
});

test("a line-counted cap shows that many lines", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(12), maxHeight: "6lh" });

  expect(await visibleLines(body)).toBeCloseTo(6, 1);
  await expectFades(body, false, true);
});

test("a cap shorter than one line still shows a whole line", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(12), maxHeight: "10px" });

  const [height, line] = await body.evaluate((el) => [
    el.clientHeight,
    parseFloat(getComputedStyle(el).lineHeight),
  ]);
  expect(Math.abs(height - line)).toBeLessThanOrEqual(1);
});

test("a unitless zero cap still shows one line", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(12), maxHeight: "0" });

  expect(await visibleLines(body)).toBeCloseTo(1, 1);
});

for (const [maxHeight, share] of [
  ["1lh", 0.25],
  ["2lh", 0.5],
  ["4lh", 1],
] as const) {
  test(`each fade is ${share} of a line under a ${maxHeight} cap`, async ({ page }) => {
    const body = await mountCodeBlock(page, { code: codeLines(12), maxHeight });
    await body.evaluate((el) => (el.scrollTop = parseFloat(getComputedStyle(el).lineHeight) * 3));
    await expectFades(body, true, true);

    const shares = await body.evaluate((el) =>
      ["::before", "::after"].map(
        (edge) =>
          parseFloat(getComputedStyle(el, edge).height) /
          parseFloat(getComputedStyle(el).lineHeight),
      ),
    );
    for (const got of shares) expect(got).toBeCloseTo(share, 1);
  });
}

test("a short percentage cap leaves the middle of the line clear", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(12), maxHeight: "10%" });
  await page.addStyleTag({ content: ".kit-code-block { height: 200px; }" });
  await body.evaluate((el) => (el.scrollTop = parseFloat(getComputedStyle(el).lineHeight) * 3));
  await expectFades(body, true, true);

  const [covered, view] = await body.evaluate((el) => [
    parseFloat(getComputedStyle(el, "::before").height) +
      parseFloat(getComputedStyle(el, "::after").height),
    el.clientHeight,
  ]);
  expect(covered).toBeLessThanOrEqual(view / 2 + 0.5);
});

for (const count of [3, 6]) {
  test(`${count} lines under a six-line cap have no fade`, async ({ page }) => {
    const body = await mountCodeBlock(page, { code: codeLines(count), maxHeight: "6lh" });

    await expect(body).toHaveAttribute("data-kit-scroll-fade", "");
    await expectFades(body, false, false);
    expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
  });
}

for (const dir of ["ltr", "rtl"] as const) {
  test(`the fade spans the block when scrolled sideways (${dir})`, async ({ page }) => {
    const code = codeLines(12, "a long line ".repeat(20));
    const body = await mountCodeBlock(page, { code, maxHeight: "6lh" }, dir);
    await expectFades(body, false, true);
    await body.evaluate((el, dir) => (el.scrollLeft = dir === "rtl" ? -300 : 300), dir);

    // The fade lets clicks through; make it hit-testable to find its edges.
    await page.addStyleTag({
      content: "[data-kit-scroll-fade]::after { pointer-events: auto !important; }",
    });
    const hits = await body.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [box.left + 2, box.right - 2].map(
        (x) => document.elementFromPoint(x, box.bottom - 9) === el,
      );
    });
    expect(hits).toEqual([true, true]);

    // The sideways scrollbar sits under the last line, not over it.
    await body.hover();
    const track = (await page.locator(".kit-scrollbar--x").boundingBox())!;
    const box = (await body.boundingBox())!;
    expect(track.y).toBeGreaterThanOrEqual(box.y + box.height - 0.5);
  });
}

test("turning on line wrap brings in the bottom fade", async ({ page }) => {
  const code = codeLines(6, "a long line ".repeat(10));
  const body = await mountCodeBlock(page, { code, maxHeight: "6lh" });
  await expectFades(body, false, false);

  await page.getByRole("button", { name: "Toggle line wrap" }).click();
  await expectFades(body, false, true);
});

test("a wider code font brings in the bottom fade", async ({ page }) => {
  const body = await mountCodeBlock(page, {
    code: codeLines(6, "x".repeat(36)),
    maxHeight: "6lh",
    wrap: true,
  });
  await expectFades(body, false, false);

  // Stands in for a font swap: the code rewraps while the scroller keeps its size.
  await page.addStyleTag({ content: ".kit-code-block pre { letter-spacing: 6px; }" });
  await expectFades(body, false, true);
});

test("an uncapped block has no fade and keeps its padding", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(40) });

  await expect(body).not.toHaveAttribute("data-kit-scroll-fade", "");
  const pre = body.locator("pre");
  await expect(pre).toHaveCSS("padding-top", "12px");
  await expect(pre).toHaveCSS("padding-bottom", "12px");
});
