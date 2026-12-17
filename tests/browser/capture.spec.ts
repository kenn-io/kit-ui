import { expect, test } from "@playwright/test";
import { CAPTURE_STYLE, settleForCapture } from "../../src/lib/playwright/capture.js";
import { gotoPage } from "./helpers.js";

test("settleForCapture waits for a CodeBlock to finish highlighting", async ({ page }) => {
  await gotoPage(page, "code-block");
  const pendingAfterMount = await page.evaluate(async () => {
    const { flushSync, mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: CodeBlock } = await import("/src/lib/components/CodeBlock.svelte");
    document.body.replaceChildren();
    const target = document.createElement("div");
    document.body.append(target);
    mount(CodeBlock, {
      target,
      props: { code: 'fn main() {\n    println!("capture");\n}', language: "rust" },
    });
    flushSync();
    return document.documentElement.dataset["kitCapturePending"];
  });
  expect(Number(pendingAfterMount)).toBeGreaterThan(0);

  await settleForCapture(page);
  expect(
    await page.evaluate(() => ({
      pending: document.documentElement.dataset["kitCapturePending"],
      highlighted: document.querySelector(".kit-code-block__body span[style]") !== null,
    })),
  ).toEqual({ pending: "0", highlighted: true });
});

test("overlay scrollbar tracks are hidden by the capture style", async ({ page }) => {
  await gotoPage(page, "table");
  const wrapper = page.locator(".kit-table-wrapper").first();
  await wrapper.hover();
  const track = wrapper.locator("[data-kit-scrollbar]").first();
  await expect(track).toHaveAttribute("data-capture-hide", "");
  await page.addStyleTag({ content: CAPTURE_STYLE });
  await expect(track).toHaveCSS("visibility", "hidden");
});
