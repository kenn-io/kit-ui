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

async function expectFades(body: Locator, top: boolean, bottom: boolean): Promise<void> {
  for (const [edge, pseudo, on] of [
    ["top", "::before", top],
    ["bottom", "::after", bottom],
  ] as const) {
    await expect
      .poll(() =>
        body.evaluate(
          (el, [name, pseudo]) => [el.hasAttribute(name), getComputedStyle(el, pseudo).opacity],
          [`data-kit-scroll-fade-${edge}`, pseudo] as const,
        ),
      )
      .toEqual([on, on ? "1" : "0"]);
  }
}

test("a capped block runs code to its bottom border and fades it until the end", async ({
  page,
}) => {
  const body = await mountCodeBlock(page, { code: codeLines(40), maxHeight: "120px" });
  await expectFades(body, false, true);

  const block = (await page.locator(".kit-code-block").boundingBox())!;
  const box = (await body.boundingBox())!;
  // Only the block's 1px border sits below the scrolling code.
  expect(block.y + block.height - (box.y + box.height)).toBeCloseTo(1, 0);
  const fade = await body.evaluate((el) => {
    const style = getComputedStyle(el, "::after");
    return { height: style.height, bottom: style.bottom };
  });
  expect(fade).toEqual({ height: "32px", bottom: "0px" });

  await body.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expectFades(body, true, false);
});

test("a capped block whose code fits has no fade", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(2), maxHeight: "120px" });

  await expect(body).toHaveAttribute("data-kit-scroll-fade", "");
  await expectFades(body, false, false);
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`scrolled sideways, the fade spans the block (${dir})`, async ({ page }) => {
    const code = codeLines(12, "a long line ".repeat(20));
    const body = await mountCodeBlock(page, { code, maxHeight: "120px" }, dir);
    await expectFades(body, false, true);
    await body.evaluate((el, dir) => (el.scrollLeft = dir === "rtl" ? -300 : 300), dir);

    // The fade lets clicks through; make it hit-testable to find its edges.
    await page.addStyleTag({
      content: "[data-kit-scroll-fade]::after { pointer-events: auto !important; }",
    });
    const hits = await body.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [box.left + 2, box.right - 2].map(
        (x) => document.elementFromPoint(x, box.bottom - 2) === el,
      );
    });
    expect(hits).toEqual([true, true]);
  });
}

test("turning on line wrap brings in the bottom fade", async ({ page }) => {
  const code = codeLines(5, "a long line ".repeat(10));
  const body = await mountCodeBlock(page, { code, maxHeight: "120px" });
  await page.addStyleTag({ content: ".kit-code-block__body { height: 120px; }" });
  await expectFades(body, false, false);

  await page.getByRole("button", { name: "Toggle line wrap" }).click();
  await expectFades(body, false, true);
});

test("a wider code font brings in the bottom fade", async ({ page }) => {
  const body = await mountCodeBlock(page, {
    code: codeLines(5, "x".repeat(36)),
    maxHeight: "120px",
    wrap: true,
  });
  await page.addStyleTag({ content: ".kit-code-block__body { height: 120px; }" });
  await expectFades(body, false, false);

  // Stands in for a font swap: the code rewraps while the scroller keeps its size.
  await page.addStyleTag({ content: ".kit-code-block pre { letter-spacing: 6px; }" });
  await expectFades(body, false, true);
});

test("an uncapped block has no fade", async ({ page }) => {
  const body = await mountCodeBlock(page, { code: codeLines(40) });

  await expect(body).not.toHaveAttribute("data-kit-scroll-fade", "");
});
