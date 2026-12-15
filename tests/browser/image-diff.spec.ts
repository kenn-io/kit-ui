import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "image-diff");
});

test("switches between 2-up, Swipe, Onion skin, and Difference modes", async ({ page }) => {
  const first = page.locator(".kit-image-diff").first();
  await expect(first.getByRole("radio", { name: "Swipe" })).toHaveAttribute("aria-checked", "true");

  // Dragging across the Swipe stage updates the slider and both full-canvas plane clips.
  const stage = first.locator(".kit-image-diff__stage--swipe");
  const box = await stage.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width * 0.25, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width * 0.75, box!.y + box!.height / 2);
  await page.mouse.up();
  await expect(first.getByRole("slider", { name: "Swipe position" })).toHaveValue("75");
  await expect(first.locator(".kit-image-diff__plane--before")).toHaveCSS(
    "clip-path",
    "inset(0px 25% 0px 0px)",
  );
  await expect(first.locator(".kit-image-diff__plane--after")).toHaveCSS(
    "clip-path",
    "inset(0px 0px 0px 75%)",
  );

  // Onion skin adjusts the after plane opacity.
  await first.getByRole("radio", { name: "Onion skin" }).click();
  const opacitySlider = first.getByRole("slider", { name: "Onion skin opacity" });
  await expect(opacitySlider).toHaveValue("50");
  await opacitySlider.fill("80");
  await expect(first.locator(".kit-image-diff__plane--after")).toHaveCSS("opacity", "0.8");

  // Difference applies mix-blend-mode: difference on the isolated after plane.
  await first.getByRole("radio", { name: "Difference" }).click();
  await expect(first.locator(".kit-image-diff__plane--after")).toHaveCSS(
    "mix-blend-mode",
    "difference",
  );

  // 2-up shows Published and New side by side with natural dimensions and metadata.
  await first.getByRole("radio", { name: "2-up" }).click();
  await expect(first.locator(".kit-image-diff__side--before")).toContainText("640 × 360 · 42 KB");
  await expect(first.locator(".kit-image-diff__side--after")).toContainText("640 × 360 · 44 KB");
});

test("aligns unequal-width images without stretching and clips both planes at the stage divider", async ({
  page,
}) => {
  const second = page.locator(".kit-image-diff").nth(1);
  const stage = second.locator(".kit-image-diff__stage--sized");
  const beforePlane = second.locator(".kit-image-diff__plane--before");
  const afterPlane = second.locator(".kit-image-diff__plane--after");
  const beforeImg = second.locator(".kit-image-diff__layer--before");
  const afterImg = second.locator(".kit-image-diff__layer--after");
  await expect(stage).toBeVisible();

  const [stageBox, beforePlaneBox, afterPlaneBox, beforeBox, afterBox] = await Promise.all([
    stage.boundingBox(),
    beforePlane.boundingBox(),
    afterPlane.boundingBox(),
    beforeImg.boundingBox(),
    afterImg.boundingBox(),
  ]);
  expect(stageBox).not.toBeNull();
  expect(beforePlaneBox).not.toBeNull();
  expect(afterPlaneBox).not.toBeNull();
  expect(beforeBox).not.toBeNull();
  expect(afterBox).not.toBeNull();

  // Both clipped planes span the full shared canvas so the 50% clip aligns with the 50% divider.
  expect(Math.abs(beforePlaneBox!.width - afterPlaneBox!.width)).toBeLessThan(1);
  expect(Math.abs(beforePlaneBox!.x - afterPlaneBox!.x)).toBeLessThan(1);
  await expect(beforePlane).toHaveCSS("clip-path", "inset(0px 50% 0px 0px)");
  await expect(afterPlane).toHaveCSS("clip-path", "inset(0px 0px 0px 50%)");

  // Inside the planes, images align top-left and keep their aspect ratio (480/600 = 0.8).
  expect(Math.abs(beforeBox!.x - afterBox!.x)).toBeLessThan(1);
  expect(Math.abs(beforeBox!.y - afterBox!.y)).toBeLessThan(1);
  expect(beforeBox!.width / afterBox!.width).toBeCloseTo(480 / 600, 2);
  expect(beforeBox!.height / afterBox!.height).toBeCloseTo(260 / 340, 2);
});

test("Difference mode cancels identical semitransparent pixels to black while keeping changes visible", async ({
  page,
}) => {
  const beforeSVG =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">
        <rect x="0" y="0" width="100" height="100" fill="rgba(255,255,255,0.5)"/>
        <rect x="100" y="0" width="100" height="100" fill="rgba(255,255,255,0.5)"/>
      </svg>`,
    );
  const afterSVG =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">
        <rect x="0" y="0" width="100" height="100" fill="rgba(255,255,255,0.5)"/>
        <rect x="100" y="0" width="100" height="100" fill="rgba(0,255,0,0.5)"/>
      </svg>`,
    );

  await page.evaluate(
    async ({ beforeSrc, afterSrc }) => {
      const { mountImageDiff } = await import("/tests/browser/fixtures/image-diff-host.svelte.ts");
      const host = document.createElement("div");
      host.dataset["testid"] = "alpha-diff-host";
      host.style.width = "300px";
      document.body.append(host);
      mountImageDiff(
        host,
        { src: beforeSrc, alt: "Before alpha" },
        { src: afterSrc, alt: "After alpha" },
        "difference",
      );
    },
    { beforeSrc: beforeSVG, afterSrc: afterSVG },
  );

  const stage = page.getByTestId("alpha-diff-host").locator(".kit-image-diff__stage--sized");
  await expect(stage).toBeVisible();
  const png = await stage.screenshot();

  const pixels = await page.evaluate(async (base64) => {
    const response = await fetch(`data:image/png;base64,${base64}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    const same = ctx.getImageData(
      Math.floor(bitmap.width * 0.25),
      Math.floor(bitmap.height * 0.5),
      1,
      1,
    ).data;
    const diff = ctx.getImageData(
      Math.floor(bitmap.width * 0.75),
      Math.floor(bitmap.height * 0.5),
      1,
      1,
    ).data;
    return {
      same: [same[0], same[1], same[2]],
      diff: [diff[0], diff[1], diff[2]],
    };
  }, png.toString("base64"));

  expect(pixels.same).toEqual([0, 0, 0]);
  expect(pixels.diff[0]!).toBeGreaterThan(80);
});

test("retries a previously failed image URL after switching to another URL and back", async ({
  page,
}) => {
  let flakyCalls = 0;
  const okSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#10b981"/></svg>`;
  await page.route("**/__kit_ui_flaky_diff_image.svg", (route) => {
    flakyCalls += 1;
    if (flakyCalls === 1) return route.fulfill({ status: 500, body: "temporary failure" });
    return route.fulfill({ contentType: "image/svg+xml", body: okSVG });
  });
  await page.route("**/__kit_ui_other_diff_image.svg", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: okSVG }),
  );

  await page.evaluate(async () => {
    const { mountImageDiff } = await import("/tests/browser/fixtures/image-diff-host.svelte.ts");
    const host = document.createElement("div");
    host.dataset["testid"] = "retry-diff-host";
    document.body.append(host);
    const mounted = mountImageDiff(
      host,
      { src: "/__kit_ui_flaky_diff_image.svg", alt: "Flaky before" },
      { src: "/__kit_ui_other_diff_image.svg", alt: "Stable after" },
      "two-up",
    );
    (window as unknown as { __setBeforeSrc: (src: string) => void }).__setBeforeSrc =
      mounted.setBeforeSrc;
  });

  const host = page.getByTestId("retry-diff-host");
  await expect(host.getByText("Unable to load image")).toBeVisible();
  expect(flakyCalls).toBe(1);

  await page.evaluate(() =>
    (window as unknown as { __setBeforeSrc: (src: string) => void }).__setBeforeSrc(
      "/__kit_ui_other_diff_image.svg",
    ),
  );
  await expect(host.getByText("Unable to load image")).toHaveCount(0);
  await expect(host.getByRole("img", { name: "Flaky before" })).toBeVisible();

  await page.evaluate(() =>
    (window as unknown as { __setBeforeSrc: (src: string) => void }).__setBeforeSrc(
      "/__kit_ui_flaky_diff_image.svg",
    ),
  );
  await expect(host.getByRole("img", { name: "Flaky before" })).toBeVisible();
  await expect(host.getByText("Unable to load image")).toHaveCount(0);
  expect(flakyCalls).toBe(2);
});
