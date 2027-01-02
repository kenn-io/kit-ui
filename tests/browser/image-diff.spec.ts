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

test("Difference mode distinguishes black, white, and small gray marks over transparency without regressing opaque diffs", async ({
  page,
}) => {
  const beforeSVG =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="64">
        <rect x="0" y="0" width="40" height="64" fill="#000000"/>
        <rect x="40" y="0" width="40" height="64" fill="#ffffff"/>
        <rect x="80" y="0" width="40" height="64" fill="#000000"/>
      </svg>`,
    );
  const afterSVG =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="64">
        <rect x="0" y="0" width="40" height="64" fill="#000000"/>
        <rect x="40" y="0" width="40" height="64" fill="#ffffff"/>
        <rect x="80" y="0" width="40" height="64" fill="#ffffff"/>
        <rect x="160" y="0" width="40" height="64" fill="#000000"/>
        <rect x="200" y="0" width="40" height="64" fill="#ffffff"/>
        <rect x="242" y="2" width="4" height="4" fill="#404040"/>
        <rect x="250" y="2" width="4" height="4" fill="#bfbfbf"/>
        <rect x="258" y="2" width="4" height="4" fill="#808080"/>
        <rect x="280" y="0" width="40" height="64" fill="rgba(0,0,0,0.5)"/>
      </svg>`,
    );

  await page.evaluate(
    async ({ beforeSrc, afterSrc }) => {
      const { mountImageDiff } = await import("/tests/browser/fixtures/image-diff-host.svelte.ts");
      const host = document.createElement("div");
      host.dataset["testid"] = "transparency-diff-host";
      host.style.width = "400px";
      document.body.append(host);
      mountImageDiff(
        host,
        { src: beforeSrc, alt: "Before transparency" },
        { src: afterSrc, alt: "After transparency" },
        "difference",
      );
    },
    { beforeSrc: beforeSVG, afterSrc: afterSVG },
  );

  const stage = page.getByTestId("transparency-diff-host").locator(".kit-image-diff__stage--sized");
  await expect(stage).toBeVisible();
  const png = await stage.screenshot();

  const regions = await page.evaluate(async (base64) => {
    const response = await fetch(`data:image/png;base64,${base64}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);

    const innerW = bitmap.width - 2;
    const innerH = bitmap.height - 2;
    const measureRect = (x: number, y: number, w: number, h: number) => {
      // Map SVG coordinates (320×64) into the stage's inner box inside its 1px border.
      const sx = 1 + Math.round((x / 320) * innerW);
      const sy = 1 + Math.round((y / 64) * innerH);
      const sw = Math.max(1, Math.round((w / 320) * innerW));
      const sh = Math.max(1, Math.round((h / 64) * innerH));
      const data = ctx.getImageData(sx, sy, sw, sh).data;
      let minLuma = 255;
      let maxLuma = 0;
      for (let i = 0; i < data.length; i += 4) {
        const luma = Math.max(data[i]!, data[i + 1]!, data[i + 2]!);
        if (luma < minLuma) minLuma = luma;
        if (luma > maxLuma) maxLuma = luma;
      }
      return { minLuma, maxLuma };
    };

    const measureBand = (bandIndex: number) => measureRect(bandIndex * 40 + 6, 6, 28, 52);

    return {
      opaqueDarkSame: measureBand(0),
      opaqueLightSame: measureBand(1),
      opaqueDarkToLight: measureBand(2),
      transparentSame: measureBand(3),
      blackOverTransparent: measureBand(4),
      whiteOverTransparent: measureBand(5),
      smallDarkGrayOverTransparent: measureRect(243, 3, 2, 2),
      smallLightGrayOverTransparent: measureRect(251, 3, 2, 2),
      smallMidGrayOverTransparent: measureRect(259, 3, 2, 2),
      halfBlackOverTransparent: measureBand(7),
    };
  }, png.toString("base64"));

  expect(regions.opaqueDarkSame).toEqual({ minLuma: 0, maxLuma: 0 });
  expect(regions.opaqueLightSame).toEqual({ minLuma: 0, maxLuma: 0 });
  expect(regions.opaqueDarkToLight).toEqual({ minLuma: 255, maxLuma: 255 });
  expect(regions.transparentSame).toEqual({ minLuma: 0, maxLuma: 0 });

  expect(regions.blackOverTransparent).toEqual({ minLuma: 255, maxLuma: 255 });
  expect(regions.whiteOverTransparent).toEqual({ minLuma: 255, maxLuma: 255 });
  expect(regions.smallDarkGrayOverTransparent.minLuma).toBeGreaterThan(150);
  expect(regions.smallLightGrayOverTransparent.minLuma).toBeGreaterThan(150);
  expect(regions.smallMidGrayOverTransparent.minLuma).toBeGreaterThan(110);
  expect(regions.halfBlackOverTransparent.minLuma).toBeGreaterThan(110);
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

test("Difference mode shows error state when the white-pass image fails to load independently", async ({
  page,
}) => {
  const okSVG =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#10b981"/></svg>`,
    );

  await page.evaluate(async (src) => {
    const { mountImageDiff } = await import("/tests/browser/fixtures/image-diff-host.svelte.ts");
    const host = document.createElement("div");
    host.dataset["testid"] = "second-pass-fail-host";
    document.body.append(host);
    mountImageDiff(host, { src, alt: "Loaded before" }, { src, alt: "Loaded after" }, "difference");
  }, okSVG);

  const host = page.getByTestId("second-pass-fail-host");
  await expect(host.locator(".kit-image-diff__stage--sized")).toBeVisible();

  await host
    .locator(".kit-image-diff__light-pass .kit-image-diff__layer--before")
    .dispatchEvent("error");
  await expect(host.getByText("Unable to load image")).toBeVisible();

  // Leaving Difference mode keeps the loaded primary images visible in other modes.
  await host.getByRole("radio", { name: "Swipe" }).click();
  await expect(host.getByText("Unable to load image")).toHaveCount(0);
  await expect(host.locator(".kit-image-diff__stage--swipe")).toBeVisible();

  await host.getByRole("radio", { name: "2-up" }).click();
  await expect(host.getByText("Unable to load image")).toHaveCount(0);
  await expect(host.getByRole("img", { name: "Loaded before" })).toBeVisible();

  // Returning to Difference mode retries cleanly instead of staying stuck in error.
  await host.getByRole("radio", { name: "Difference" }).click();
  await expect(host.getByText("Unable to load image")).toHaveCount(0);
  await expect(host.locator(".kit-image-diff__stage--difference")).toBeVisible();
});

test("clears the previous image while a replacement before URL loads", async ({ page }) => {
  let releaseNext!: () => void;
  const nextHeld = new Promise<void>((resolve) => {
    releaseNext = resolve;
  });
  await page.route("**/__diff_initial.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#3b82f6"/></svg>',
    }),
  );
  await page.route("**/__diff_next.svg", async (route) => {
    await nextHeld;
    await route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#10b981"/></svg>',
    });
  });

  await page.evaluate(async () => {
    const { mountImageDiff } = await import("/tests/browser/fixtures/image-diff-host.svelte.ts");
    const host = document.createElement("div");
    host.dataset["testid"] = "swap-diff-host";
    document.body.prepend(host);
    const mounted = mountImageDiff(
      host,
      { src: "/__diff_initial.svg", alt: "Swap before" },
      { src: "/__diff_initial.svg", alt: "Swap after" },
      "two-up",
    );
    Object.assign(window, { __swapDiffBefore: mounted.setBeforeSrc });
  });

  const host = page.getByTestId("swap-diff-host");
  const beforeImg = host.getByRole("img", { name: "Swap before" });
  await expect(beforeImg).toHaveCSS("opacity", "1");

  await page.evaluate(() =>
    (window as unknown as { __swapDiffBefore: (src: string) => void }).__swapDiffBefore(
      "/__diff_next.svg",
    ),
  );
  await expect(beforeImg).toHaveAttribute("src", "/__diff_next.svg");
  await expect(beforeImg).toHaveCSS("opacity", "0");

  releaseNext();
  await expect(beforeImg).toHaveCSS("opacity", "1");
});
