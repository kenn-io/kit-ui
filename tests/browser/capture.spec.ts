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

test("settleForCapture loads a lazy image far below the viewport", async ({ page }) => {
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.route("**/capture-lazy.png", (route) =>
    route.fulfill({ contentType: "image/png", body: pixel }),
  );
  await gotoPage(page, "code-block");
  const deferred = await page.evaluate(async () => {
    const spacer = document.createElement("div");
    spacer.style.height = "20000px";
    const image = document.createElement("img");
    image.loading = "lazy";
    image.src = "/capture-lazy.png";
    document.body.append(spacer, image);
    await new Promise((resolve) => setTimeout(resolve, 200));
    return !image.complete;
  });
  expect(deferred).toBe(true);

  await settleForCapture(page, { timeoutMs: 5_000 });
  expect(
    await page.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>('img[src="/capture-lazy.png"]');
      return { complete: image?.complete, width: image?.naturalWidth };
    }),
  ).toEqual({ complete: true, width: 1 });
});

test("a diff waiting on its worker pool holds capture until it renders", async ({ page }) => {
  await gotoPage(page, "code-block");
  await settleForCapture(page);
  await page.evaluate(async () => {
    const { flushSync } = await import("/node_modules/.vite/deps/svelte.js");
    const { mountReactive } = await import("/tests/browser/fixtures/mount-reactive.svelte.ts");
    const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
    const host = document.createElement("div");
    document.body.append(host);
    const patch = [
      "diff --git a/a.ts b/a.ts",
      "--- a/a.ts",
      "+++ b/a.ts",
      "@@ -1 +1 @@",
      "-old",
      "+new",
    ].join("\n");
    const diff = mountReactive(PierreFileDiff, host, {
      file: { path: "a.ts", status: "modified", patch },
      workerPoolReady: false,
      disableSyntaxHighlighting: true,
    });
    flushSync();
    Object.assign(window, { captureDiff: diff });
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.dataset["kitCapturePending"])).toBe(
    "1",
  );

  await page.evaluate(() => {
    const { captureDiff } = window as unknown as {
      captureDiff: { update(next: { workerPoolReady: boolean }): void };
    };
    captureDiff.update({ workerPoolReady: true });
  });
  await settleForCapture(page);
  expect(await page.evaluate(() => document.documentElement.dataset["kitCapturePending"])).toBe(
    "0",
  );
  await expect(page.locator("diffs-container pre[data-diff]")).toBeVisible();
});
