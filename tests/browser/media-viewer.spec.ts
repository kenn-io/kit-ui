import { expect, test, type Page } from "@playwright/test";
import type { MediaViewerItem } from "../../src/lib/utils/media-gallery.js";
import { gotoPage, setTheme } from "./helpers.js";

// MediaViewer (docs/components/media-viewer.md): the shared expanded view
// for images, Mermaid diagrams, and other elements, and the page gallery
// that lets any expandable item page through the others on display.

function viewer(page: Page) {
  return page.getByRole("dialog");
}

function counter(page: Page) {
  return page.locator(".kit-media-viewer__counter");
}

function caption(page: Page) {
  return page.locator(".kit-media-viewer__caption");
}

function transform(page: Page) {
  return page.locator(".kit-media-viewer__pan").evaluate((node) => {
    const matrix = new DOMMatrix((node as HTMLElement).style.transform);
    return [matrix.a, matrix.e, matrix.f];
  });
}

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "media-viewer");
});

test("pages with buttons and arrow keys, wrapping at the ends", async ({ page }) => {
  const open = page.getByRole("button", { name: "Open viewer" });
  await open.click();

  await expect(viewer(page)).toHaveAccessibleName("First swatch (1 of 3)");
  await expect(counter(page)).toHaveText("1 / 3");

  await page.getByRole("button", { name: "Next item" }).click();
  await expect(viewer(page)).toHaveAccessibleName("Second swatch (2 of 3)");
  await expect(viewer(page).getByRole("img")).toHaveAttribute("alt", "Second swatch");

  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("3 / 3");
  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("1 / 3");
  await page.keyboard.press("ArrowLeft");
  await expect(counter(page)).toHaveText("3 / 3");
  await page.getByRole("button", { name: "Previous item" }).click();
  await expect(counter(page)).toHaveText("2 / 3");

  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("Reset, paging and item replacement clear pan and zoom", async ({ page }) => {
  await page.getByRole("button", { name: "Open viewer" }).click();
  for (const action of ["reset", "page", "replace"]) {
    if (action === "replace") {
      await page.keyboard.press("Escape");
      await expect(viewer(page)).toHaveCount(0);
      await page.evaluate(async (items) => {
        const { mountMediaViewer } =
          await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
        const host = mountMediaViewer(items, 0);
        (window as unknown as { __replace: () => void }).__replace = () =>
          host.replaceItems([{ ...items[1]!, alt: "Replacement" }, ...items.slice(1)]);
      }, swatchItems);
    }
    await page.locator(".kit-media-viewer__viewport").hover({ position: { x: 20, y: 20 } });
    await page.mouse.wheel(0, -300);
    await expect.poll(async () => (await transform(page))[0]!).toBeGreaterThan(1);
    if (action === "reset") await page.getByRole("button", { name: "Reset view" }).click();
    else if (action === "page") await page.keyboard.press("ArrowRight");
    else {
      await page.evaluate(() => (window as unknown as { __replace: () => void }).__replace());
      await expect(viewer(page)).toHaveAccessibleName("Replacement (1 of 3)");
    }
    await expect.poll(() => transform(page)).toEqual([1, 0, 0]);
  }
});

test("images keep their natural size instead of upscaling", async ({ page }) => {
  await page.getByRole("button", { name: "Open viewer" }).click();
  const size = await viewer(page)
    .getByRole("img")
    .evaluate((img) => {
      const rect = img.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
  expect(size).toEqual({ width: 480, height: 280 });
});

test("a markdown image pages through every displayed item on the page", async ({ page }) => {
  // Mermaid renders asynchronously; wait for the diagram viewer.
  await page.locator("pre.mermaid.kit-mermaid-viewer").waitFor({ timeout: 15_000 });

  await page.getByRole("img", { name: "Screenshot A" }).hover();
  await page.getByRole("button", { name: "Open image in expanded view: Screenshot A" }).click();

  // The video above, Screenshot A, the diagram, Screenshot B, the second
  // video, the ImagePreview — not the image in the inactive tab.
  await expect(viewer(page)).toHaveAccessibleName("Screenshot A (2 of 6)");
  await expect(caption(page)).toHaveText("Screenshot A");
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Mermaid diagram (3 of 6)");
  await expect(viewer(page).locator(".kit-mermaid-content svg")).toBeVisible();
  // A diagram's label is generic, so it gets no caption.
  await expect(caption(page)).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Screenshot B (4 of 6)");
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Second test pattern video (5 of 6)");
  await page.getByRole("button", { name: "Next item" }).click();
  await expect(viewer(page)).toHaveAccessibleName("ImagePreview swatch (6 of 6)");
  await page.keyboard.press("Escape");

  // Showing the other tab makes its image eligible.
  await page.getByRole("radio", { name: "Other tab" }).click();
  await page
    .getByRole("button", { name: "Open image in expanded view: ImagePreview swatch" })
    .click();
  await expect(viewer(page)).toHaveAccessibleName("ImagePreview swatch (6 of 7)");
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Hidden tab image (7 of 7)");
});

test("an item inside a modal pages only within that modal", async ({ page }) => {
  await gotoPage(page, "image-preview");
  await page.getByRole("button", { name: "Open image modal" }).click();
  await page.getByRole("button", { name: "Expand nested image" }).click();

  // The Modal is a dialog too; the viewer's name has no "(n of m)" suffix
  // because it holds only the nested image.
  await expect(page.getByRole("dialog", { name: "Nested demo shapes", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next item" })).toHaveCount(0);
  await expect(counter(page)).toHaveCount(0);
});

test("a small diagram grows to fill the expanded view", async ({ page }) => {
  const diagram = page.locator("pre.mermaid.kit-mermaid-viewer");
  await diagram.waitFor({ timeout: 15_000 });
  await diagram.getByRole("button", { name: "Open diagram in expanded view" }).click();

  // Mermaid writes an inline max-width (the diagram's natural width) on
  // its svg; the viewer must still scale it up to the available space.
  const widths = await viewer(page)
    .locator(".kit-mermaid-content svg")
    .evaluate((svg) => ({
      svg: svg.getBoundingClientRect().width,
      natural: Number.parseFloat((svg as SVGSVGElement).style.maxWidth),
      pan: svg.closest(".kit-media-viewer__pan")!.getBoundingClientRect().width,
    }));
  expect(widths.svg).toBeGreaterThan(widths.natural);
  expect(widths.svg).toBeCloseTo(widths.pan, 0);
});

test("markdown image expansion handles links and suspends app shortcuts", async ({ page }) => {
  await page.evaluate(async () => {
    const { initMarkdownImageViewer } = await import("/src/lib/utils/markdown-images.ts");
    const pixel =
      "data:image/svg+xml," +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"/>');
    const host = document.createElement("div");
    host.id = "markdown-images-host";
    host.innerHTML = `
      <a id="image-link" href="#linked"><img alt="Linked" src="${pixel}"></a>
      <a id="text-link" href="#text"><img alt="In text link" src="${pixel}"> read more</a>`;
    document.body.append(host);
    const calls: string[] = [];
    Object.assign(window, { __viewerCalls: calls });
    initMarkdownImageViewer(host, {
      selector: "img",
      onViewerOpen: () => {
        calls.push("open");
        return () => calls.push("restore");
      },
    });
  });
  const host = page.locator("#markdown-images-host");
  const calls = () =>
    page.evaluate(() => (window as unknown as { __viewerCalls: string[] }).__viewerCalls);

  // A link wrapping only the image keeps working; the button sits beside it.
  const linkedButton = host.getByRole("button", { name: "Open image in expanded view: Linked" });
  await expect(linkedButton).toHaveCount(1);
  expect(await linkedButton.evaluate((button) => button.closest("a"))).toBeNull();
  await expect(host.locator("#image-link")).toHaveAttribute("href", "#linked");
  // An image inside a link with other content is left alone.
  await expect(host.getByRole("button", { name: /In text link/ })).toHaveCount(0);

  await host.locator("#image-link").hover({ position: { x: 20, y: 100 } });
  await linkedButton.click();
  // The demo page's own media join the gallery too.
  await expect(viewer(page)).toHaveAccessibleName(/^Linked \(\d+ of \d+\)$/);
  expect(await calls()).toEqual(["open"]);
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  expect(await calls()).toEqual(["open", "restore"]);
});

test("unmounting an ImagePreview closes the viewer it opened", async ({ page }) => {
  await page.evaluate(async () => {
    const { mountImagePreview } = await import("/tests/browser/fixtures/mount-image-preview.ts");
    Object.assign(window, { __unmountPreview: mountImagePreview("Mounted preview") });
  });
  await page.getByRole("button", { name: "Open image in expanded view: Mounted preview" }).click();
  await expect(viewer(page)).toBeVisible();

  await page.evaluate(() =>
    (window as unknown as { __unmountPreview: () => void }).__unmountPreview(),
  );
  await expect(viewer(page)).toHaveCount(0);
});

test("an onViewerOpen hook that updates app state leaves the viewer working", async ({ page }) => {
  await page.locator("pre.mermaid.kit-mermaid-viewer").waitFor({ timeout: 15_000 });
  await page.evaluate(async () => {
    const { pushFrame, depth } = await import("/tests/browser/fixtures/modal-stack.svelte.ts");
    const { openMediaViewerGallery } = await import("/src/lib/utils/media-gallery.ts");
    Object.assign(window, { __depth: depth });
    const origin = document.querySelector(".kit-markdown-image")!;
    await openMediaViewerGallery(origin, { onViewerOpen: pushFrame });
  });
  const depth = () =>
    page.evaluate(() => (window as unknown as { __depth: () => number }).__depth());

  await expect(viewer(page)).toHaveAccessibleName("Screenshot A (2 of 6)");
  expect(await depth()).toBe(1);
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Mermaid diagram (3 of 6)");
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  expect(await depth()).toBe(0);
});

const swatchSrc =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'/%3E";
const swatchItems: Extract<MediaViewerItem, { kind: "image" }>[] = [
  { kind: "image", src: swatchSrc, alt: "First" },
  { kind: "image", src: swatchSrc, alt: "  " },
  { kind: "image", src: swatchSrc, alt: "Third" },
];

test("an out-of-range index wraps, and an empty alt falls back to a name", async ({ page }) => {
  await page.evaluate(async (items) => {
    const { mountMediaViewer } =
      await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
    mountMediaViewer(items, 10);
  }, swatchItems);
  // 10 wraps to the second item, whose alt is blank.
  await expect(viewer(page)).toHaveAccessibleName("Expanded view (2 of 3)");
  await expect(counter(page)).toHaveText("2 / 3");
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Third (3 of 3)");
});

test("alt text shows as a caption, and a blank alt shows none", async ({ page }) => {
  await page.evaluate(async (items) => {
    const { mountMediaViewer } =
      await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
    mountMediaViewer(items, 0);
  }, swatchItems);
  await expect(caption(page)).toHaveText("First");
  await expect(caption(page)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("2 / 3");
  await expect(caption(page)).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(caption(page)).toHaveText("Third");
});

for (const [lines, alt] of [
  ["one-line", "A long page screenshot"],
  ["wrapped", "A long page screenshot of the settings screen ".repeat(12).trim()],
] as const) {
  test(`a tall image starts just below a ${lines} caption`, async ({ page }) => {
    await page.evaluate(async (alt) => {
      const { mountMediaViewer } =
        await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
      const tall =
        "data:image/svg+xml," +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="4000"/>');
      mountMediaViewer([{ kind: "image", src: tall, alt }], 0);
    }, alt);
    const image = viewer(page).getByRole("img");
    await expect(image).toBeVisible();
    const captionBox = (await caption(page).boundingBox())!;
    const imageBox = (await image.boundingBox())!;
    const lineHeight = await caption(page).evaluate((el) =>
      parseFloat(getComputedStyle(el).lineHeight),
    );
    expect(Math.floor(captionBox.height / lineHeight)).toBe(lines === "wrapped" ? 2 : 1);
    // Clear of the caption, with only the --space-5 gap reserved below it.
    const captionBottom = captionBox.y + captionBox.height;
    expect(imageBox.y).toBeGreaterThanOrEqual(captionBottom);
    expect(imageBox.y).toBeLessThanOrEqual(captionBottom + 12 + 1);
  });
}

test("a long caption stays clear of the close button in a larger control context", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const { mountMediaViewer } =
      await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
    document.body.style.setProperty("--kit-control-height", "48px");
    const alt = "A long page screenshot of the settings screen ".repeat(12).trim();
    mountMediaViewer(
      [
        {
          kind: "image",
          src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'/%3E",
          alt,
        },
      ],
      0,
    );
  });
  const close = viewer(page).getByRole("button", { name: "Close expanded view" });
  await expect(caption(page)).toBeVisible();
  const captionBox = (await caption(page).boundingBox())!;
  const closeBox = (await close.boundingBox())!;
  expect(captionBox.x + captionBox.width).toBeLessThanOrEqual(closeBox.x);
});

test("the position counter and accessible name are localizable", async ({ page }) => {
  await page.evaluate(async (items) => {
    const { mountMediaViewer } =
      await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
    mountMediaViewer(items, 0, {
      formatCounter: (p: number, t: number) => `${p}/${t} Bilder`,
      formatLabel: (label: string, p: number, t: number) => `Bild ${p} von ${t}: ${label}`,
    });
  }, swatchItems);
  await expect(viewer(page)).toHaveAccessibleName("Bild 1 von 3: First");
  await expect(counter(page)).toHaveText("1/3 Bilder");
});

test("replacing onViewerOpen restores the old hook and runs the new one", async ({ page }) => {
  await page.evaluate(async (items) => {
    const { mountMediaViewer } =
      await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
    Object.assign(window, { __host: mountMediaViewer(items, 0) });
  }, swatchItems);
  await expect(viewer(page)).toBeVisible();
  const calls = () =>
    page.evaluate(() => [...(window as unknown as { __host: { calls: string[] } }).__host.calls]);
  expect(await calls()).toEqual(["open A"]);

  await page.evaluate(() =>
    (window as unknown as { __host: { replaceHook: () => void } }).__host.replaceHook(),
  );
  await expect.poll(calls).toEqual(["open A", "restore A", "open B"]);
});

test("a preview unmounted while its viewer loads opens nothing", async ({ page }) => {
  await page.evaluate(async () => {
    const { mountImagePreview } = await import("/tests/browser/fixtures/mount-image-preview.ts");
    const unmountPreview = mountImagePreview("Short-lived preview");
    document
      .querySelector<HTMLButtonElement>(
        '[aria-label="Open image in expanded view: Short-lived preview"]',
      )!
      .click();
    // Same task: the viewer's dynamic import has not resolved yet.
    unmountPreview();
  });
  await page.waitForTimeout(500);
  await expect(page.locator(".kit-media-viewer")).toHaveCount(0);
});

test("a markdown image controller disconnected while its viewer loads opens nothing", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const { initMarkdownImageViewer } = await import("/src/lib/utils/markdown-images.ts");
    const host = document.createElement("div");
    host.innerHTML = `<img alt="Pending" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'/%3E">`;
    document.body.append(host);
    const controller = initMarkdownImageViewer(host, { selector: "img" });
    host.querySelector<HTMLButtonElement>("button")!.click();
    controller.disconnect();
  });
  await page.waitForTimeout(500);
  await expect(page.locator(".kit-media-viewer")).toHaveCount(0);
});

for (const [name, interrupt] of [
  ["is re-registered", "rerender"],
  ["is named in a targeted close", "close"],
] as const) {
  test(`an origin that ${name} while its viewer loads opens nothing`, async ({ page }) => {
    await page.evaluate(async (interrupt) => {
      const gallery = await import("/src/lib/utils/media-gallery.ts");
      const item = () => ({ kind: "image" as const, src: "data:,", alt: "Pending" });
      const origin = document.createElement("div");
      document.body.append(origin);
      gallery.registerMediaViewerItem(origin, item);

      // Same task: the viewer's dynamic import has not resolved yet.
      void gallery.openMediaViewerGallery(origin);
      if (interrupt === "rerender") {
        gallery.unregisterMediaViewerItem(origin);
        gallery.registerMediaViewerItem(origin, item);
      } else {
        gallery.closeMediaViewerGallery([origin]);
      }
    }, interrupt);
    await page.waitForTimeout(500);
    await expect(page.locator(".kit-media-viewer")).toHaveCount(0);
  });
}

test("a theme flip closes a viewer showing diagrams, not one showing only images", async ({
  page,
}) => {
  await page.locator("pre.mermaid.kit-mermaid-viewer").waitFor({ timeout: 15_000 });
  // The gallery takes every displayed item, so hide the diagrams to open
  // a viewer that shows only images.
  await page.getByRole("radio", { name: "Other tab" }).click();
  await page.evaluate(() => {
    for (const diagram of document.querySelectorAll<HTMLElement>("pre.mermaid"))
      diagram.hidden = true;
  });
  await page.getByRole("img", { name: "Hidden tab image" }).hover();
  await page.getByRole("button", { name: "Open image in expanded view: Hidden tab image" }).click();
  await expect(viewer(page)).toBeVisible();
  await setTheme(page, { dark: true });
  await page.waitForTimeout(300);
  await expect(viewer(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    for (const diagram of document.querySelectorAll<HTMLElement>("pre.mermaid"))
      diagram.hidden = false;
  });

  await page
    .locator("pre.mermaid.kit-mermaid-viewer")
    .getByRole("button", { name: "Open diagram in expanded view" })
    .click();
  await expect(viewer(page)).toBeVisible();
  await setTheme(page, { dark: false });
  await expect(viewer(page)).toHaveCount(0);
});

test("pages image-diff and plain image items in MediaViewer while keeping chosen diff mode", async ({
  page,
}) => {
  const trigger = page.getByRole("button", { name: "Open image diff viewer" });
  await trigger.click();

  await expect(viewer(page)).toHaveAccessibleName("screenshots/dashboard.png (1 of 3)");
  await expect(caption(page)).toHaveText("screenshots/dashboard.png");
  await expect(viewer(page).getByRole("radio", { name: "Swipe" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  // Diff items own their pointer input so the pan/zoom reset button stays hidden.
  await expect(viewer(page).getByRole("button", { name: "Reset view" })).toHaveCount(0);

  // Arrow keys on the swipe slider adjust the slider instead of paging away.
  const swipeSlider = viewer(page).getByRole("slider", { name: "Swipe position" });
  await swipeSlider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(swipeSlider).toHaveValue("51");
  await expect(counter(page)).toHaveText("1 / 3");

  // Paging to a diff item with a different initialMode keeps the first displayed mode (Swipe).
  await viewer(page).getByRole("button", { name: "Next item" }).click();
  await expect(viewer(page)).toHaveAccessibleName("screenshots/settings.png (2 of 3)");
  await expect(viewer(page).getByRole("radio", { name: "Swipe" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // Explicit mode change (Difference) persists when paging back to the first diff item.
  await viewer(page).getByRole("radio", { name: "Difference" }).click();
  await viewer(page).getByRole("button", { name: "Previous item" }).click();
  await expect(viewer(page)).toHaveAccessibleName("screenshots/dashboard.png (1 of 3)");
  await expect(viewer(page).getByRole("radio", { name: "Difference" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // Page to the plain image item; pan/zoom reset returns and diff controls hide.
  await viewer(page).getByRole("button", { name: "Previous item" }).click();
  await expect(viewer(page)).toHaveAccessibleName("screenshots/unchanged.png (3 of 3)");
  await expect(viewer(page).getByRole("button", { name: "Reset view" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("diffLabels localizes ImageDiff without overriding before, after, mode, or mode persistence", async ({
  page,
}) => {
  const beforeSrc =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#3b82f6"/></svg>',
    );
  const afterSrc =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#10b981"/></svg>',
    );
  const overrideSrc =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#ef4444"/></svg>',
    );

  await page.evaluate(
    async ({ beforeSrc, afterSrc, overrideSrc }) => {
      const { mountMediaViewer } =
        await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
      const diffLabels = {
        beforeLabel: "Published",
        afterLabel: "Updated",
        modeLabels: { "two-up": "Side by side" },
        before: { src: overrideSrc, alt: "Overridden before" },
        after: { src: overrideSrc, alt: "Overridden after" },
        mode: "difference",
        onmodechange: () => {},
      } as unknown as NonNullable<Extract<MediaViewerItem, { kind: "image-diff" }>["diffLabels"]>;

      mountMediaViewer(
        [
          {
            kind: "image-diff",
            label: "first.png",
            initialMode: "two-up",
            before: { src: beforeSrc, alt: "Item before" },
            after: { src: afterSrc, alt: "Item after" },
            diffLabels,
          },
          {
            kind: "image-diff",
            label: "second.png",
            initialMode: "two-up",
            before: { src: beforeSrc, alt: "Second before" },
            after: { src: afterSrc, alt: "Second after" },
          },
        ],
        0,
      );
    },
    { beforeSrc, afterSrc, overrideSrc },
  );

  // Explicit label fields from diffLabels still apply.
  await expect(viewer(page).locator(".kit-image-diff__side--before")).toContainText("Published");
  await expect(viewer(page).locator(".kit-image-diff__side--after")).toContainText("Updated");

  // Explicit item props win over conflicting keys on diffLabels.
  await expect(viewer(page).getByRole("radio", { name: "Side by side" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(viewer(page).getByRole("img", { name: "Item before" })).toHaveAttribute(
    "src",
    beforeSrc,
  );
  await expect(viewer(page).getByRole("img", { name: "Item after" })).toHaveAttribute(
    "src",
    afterSrc,
  );
  await expect(viewer(page).getByRole("img", { name: "Overridden before" })).toHaveCount(0);
  await expect(viewer(page).getByRole("img", { name: "Overridden after" })).toHaveCount(0);

  // MediaViewer's onmodechange stays wired so choosing a mode persists across items.
  await viewer(page).getByRole("radio", { name: "Swipe" }).click();
  await viewer(page).getByRole("button", { name: "Next item" }).click();
  await expect(viewer(page)).toHaveAccessibleName("second.png (2 of 2)");
  await expect(viewer(page).getByRole("radio", { name: "Swipe" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("keys scroll a tall image diff as soon as it opens, and still page", async ({ page }) => {
  await page.evaluate(async () => {
    const { mountMediaViewer } =
      await import("/tests/browser/fixtures/media-viewer-host.svelte.ts");
    const image = (alt: string) => ({
      src:
        "data:image/svg+xml," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="4000"><rect width="400" height="4000" fill="#3b82f6"/></svg>',
        ),
      alt,
    });
    const item = (label: string) =>
      ({
        kind: "image-diff",
        label,
        before: image("Before"),
        after: image("After"),
      }) as const;
    mountMediaViewer([item("first.png"), item("second.png")], 0);
  });
  const dialog = viewer(page);
  const viewport = viewer(page).locator(".kit-media-viewer__viewport");
  const top = () => viewport.evaluate((el) => el.scrollTop);
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeGreaterThan(1000);
  await expect(dialog).toBeFocused();

  await page.keyboard.press("PageDown");
  await expect.poll(top).toBeGreaterThan(200);
  await page.keyboard.press("Home");
  await expect.poll(top).toBe(0);
  await page.keyboard.press("Space");
  await expect.poll(top).toBeGreaterThan(200);

  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAccessibleName("second.png (2 of 2)");
  await expect(dialog).toBeFocused();
  await expect.poll(top).toBe(0);
  // An app that moves the focus for a key keeps it there.
  const next = dialog.getByRole("button", { name: "Next item" });
  await next.evaluate((button) =>
    window.addEventListener("keydown", (event) => event.key === "End" && button.focus(), {
      capture: true,
      once: true,
    }),
  );
  await page.keyboard.press("End");
  await expect(next).toBeFocused();
  await dialog.focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(top).toBeGreaterThan(0);
});
