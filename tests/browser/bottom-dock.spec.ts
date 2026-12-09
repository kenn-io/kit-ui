import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function renderedHeight(locator: Locator): Promise<number> {
  return locator.evaluate((element) => Math.round(element.getBoundingClientRect().height));
}

async function dragSeparator(page: Page, separator: Locator, deltaY: number): Promise<void> {
  await separator.scrollIntoViewIfNeeded();
  const box = await separator.boundingBox();
  if (!box) throw new Error("Bottom dock resize handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + deltaY);
  await page.mouse.up();
}

/* Moves through each active-axis (y) offset in turn before releasing, so a drag can
 * revisit an earlier offset (including the start position, delta 0) within one gesture. */
async function dragSeparatorThroughPath(
  page: Page,
  separator: Locator,
  deltasY: number[],
): Promise<void> {
  await separator.scrollIntoViewIfNeeded();
  const box = await separator.boundingBox();
  if (!box) throw new Error("Bottom dock resize handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const deltaY of deltasY) {
    await page.mouse.move(x, y + deltaY);
  }
  await page.mouse.up();
}

/* Moves the pointer on the orthogonal (x) axis only, holding the vertical separator's
 * active axis (y) fixed — jitter that must not be reported as a resize. */
async function jitterSeparatorOrthogonally(
  page: Page,
  separator: Locator,
  deltaX: number,
): Promise<void> {
  await separator.scrollIntoViewIfNeeded();
  const box = await separator.boundingBox();
  if (!box) throw new Error("Bottom dock resize handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + deltaX, y);
  await page.mouse.up();
}

test("renders and resizes a controlled inline bottom dock", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });
  const body = dock.locator(".kit-bottom-dock__body");

  await expect(dock).toBeVisible();
  await expect(dock).toHaveCSS("position", "static");
  await expect(separator).toHaveAttribute("aria-orientation", "horizontal");
  await expect(separator).toHaveAttribute("aria-valuemin", "180");
  await expect(separator).toHaveAttribute("aria-valuemax", "360");
  await expect(separator).toHaveAttribute("aria-valuenow", "260");
  await expect(page.getByText("Workspace content")).toBeVisible();
  await expect(page.getByText("Review body item 20")).toBeAttached();
  await expect(page.getByText("Ready to merge")).toBeVisible();

  await separator.focus();
  await page.keyboard.press("ArrowUp");
  await expect(separator).toHaveAttribute("aria-valuenow", "284");
  await page.keyboard.press("ArrowDown");
  await expect(separator).toHaveAttribute("aria-valuenow", "260");

  await page.keyboard.press("Escape");
  await expect(dock).toBeVisible();

  await dragSeparator(page, separator, -40);
  await expect.poll(() => renderedHeight(dock)).toBe(300);

  await dragSeparator(page, separator, -200);
  await expect.poll(() => renderedHeight(dock)).toBe(360);

  await dragSeparator(page, separator, 400);
  await expect.poll(() => renderedHeight(dock)).toBe(180);

  expect(await body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);

  await dock.getByRole("button", { name: "Close panel" }).click();
  await expect(dock).not.toBeAttached();
  await page.getByRole("button", { name: "Open dock" }).click();
  await expect(dock).toBeVisible();
  await expect.poll(() => renderedHeight(dock)).toBe(180);
});

test("accepts a grab up to 2px above the dock's top line", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });
  await separator.scrollIntoViewIfNeeded();
  const box = await separator.boundingBox();
  if (!box) throw new Error("Bottom dock resize handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y - 2;

  // Any clip on the dock section would cut off the grab area above the line.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 40);
  await page.mouse.up();
  await expect.poll(() => renderedHeight(dock)).toBe(300);
});

test("clips the footer when the dock is shorter than its header and footer", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });

  // Let the consumer allow a 40px dock, in a host that doesn't clip it.
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--kit-demo-dock-min-height", "40px");
    document.querySelector<HTMLElement>(".workspace-surface")!.style.overflow = "visible";
  });
  await page.getByRole("button", { name: "Use theme variable limits" }).click();
  await expect(separator).toHaveAttribute("aria-valuemin", "40");

  await dragSeparator(page, separator, 400);
  await expect.poll(() => renderedHeight(dock)).toBe(40);

  const footerBelowDock = await dock.evaluate((element) => {
    const footerElement = element.querySelector(".kit-bottom-dock__footer")!;
    const dockBox = element.getBoundingClientRect();
    const footerBox = footerElement.getBoundingClientRect();
    const hit = document.elementFromPoint(
      footerBox.left + footerBox.width / 2,
      Math.max(dockBox.bottom + 2, footerBox.top + 2),
    );
    return {
      overflows: footerBox.bottom > dockBox.bottom,
      hit: !!hit && footerElement.contains(hit),
    };
  });
  expect(footerBelowDock.overflows).toBe(true);
  expect(footerBelowDock.hit).toBe(false);
});

test("resolves responsive limits and refreshes them when the sizing context changes", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });
  const workspace = page.locator(".workspace-surface");

  await page.getByRole("button", { name: "Use container limits" }).click();
  const containerHeight = await workspace.evaluate((element) => element.clientHeight);
  await expect(separator).toHaveAttribute(
    "aria-valuemin",
    String(Math.round(containerHeight * 0.25)),
  );
  await expect(separator).toHaveAttribute(
    "aria-valuemax",
    String(Math.round(containerHeight * 0.75 - 10)),
  );
  await expect(separator).toHaveAttribute("aria-valuenow", "260");

  await page.getByRole("button", { name: "Make workspace taller" }).click();
  const tallerContainerHeight = await workspace.evaluate((element) => element.clientHeight);
  await expect(separator).toHaveAttribute(
    "aria-valuemin",
    String(Math.round(tallerContainerHeight * 0.25)),
  );
  await expect(separator).toHaveAttribute(
    "aria-valuemax",
    String(Math.round(tallerContainerHeight * 0.75 - 10)),
  );
  await expect(separator).toHaveAttribute("aria-valuenow", "260");

  await page.getByRole("button", { name: "Use viewport limits" }).click();
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("Bottom dock test requires a viewport");
  await expect(separator).toHaveAttribute(
    "aria-valuemin",
    String(Math.round(viewport.height * 0.2)),
  );
  await expect(separator).toHaveAttribute(
    "aria-valuemax",
    String(Math.round(viewport.height * 0.8)),
  );

  const resizedViewport = { width: viewport.width, height: viewport.height + 80 };
  await page.setViewportSize(resizedViewport);
  await expect(separator).toHaveAttribute(
    "aria-valuemin",
    String(Math.round(resizedViewport.height * 0.2)),
  );
  await expect(separator).toHaveAttribute(
    "aria-valuemax",
    String(Math.round(resizedViewport.height * 0.8)),
  );
  await expect.poll(() => renderedHeight(dock)).toBe(260);
  expect(pageErrors).toEqual([]);
});

test("replaces a local resize override when initialHeight changes", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });

  await separator.focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => renderedHeight(dock)).toBe(284);

  await page.getByRole("button", { name: "Set initial height to 300px" }).click();
  await expect.poll(() => renderedHeight(dock)).toBe(300);
  await expect(separator).toHaveAttribute("aria-valuenow", "300");
});

test("controlled height wins over resizes and follows prop updates", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Controlled dock" });
  const separator = page.getByRole("separator", { name: "Controlled dock" });

  await expect.poll(() => renderedHeight(dock)).toBe(240);

  await dragSeparator(page, separator, -40);
  await expect.poll(() => renderedHeight(dock)).toBe(240);

  await page.getByRole("button", { name: "Set height to 400px" }).click();
  await expect.poll(() => renderedHeight(dock)).toBe(400);
});

test("reports resizes via onHeightChange without self-applying in controlled mode", async ({
  page,
}) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Controlled dock" });
  const separator = page.getByRole("separator", { name: "Controlled dock" });
  const lastRequested = page.getByTestId("controlled-last-requested");
  const changeCount = page.getByTestId("controlled-change-count");

  await expect(lastRequested).toHaveText("none");
  await expect(changeCount).toHaveText("0");

  await separator.focus();
  await page.keyboard.press("ArrowUp");
  await expect(lastRequested).toHaveText("264px");
  await expect(changeCount).toHaveText("1");
  await expect.poll(() => renderedHeight(dock)).toBe(240);

  await page.getByRole("button", { name: "Apply last requested height" }).click();
  await expect.poll(() => renderedHeight(dock)).toBe(264);

  await dragSeparator(page, separator, -40);
  await expect(lastRequested).toHaveText("304px");
  await expect.poll(() => renderedHeight(dock)).toBe(264);
  // The pointer-up event resolves to the same position as the last pointer-move, so
  // onResizeEnd repeats the identical requested height: it must not be re-reported.
  await expect(changeCount).toHaveText("2");
});

test("ignores a zero-movement click on the separator", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Controlled dock" });
  const changeCount = page.getByTestId("controlled-change-count");

  await expect(changeCount).toHaveText("0");

  // A plain click is a pointerdown+pointerup with no pointermove between them.
  // SplitResizeHandle still fires onResizeEnd with a zero-delta event; that must not
  // be reported, or a controlled parent's responsive height (e.g. "50%") could be
  // silently replaced by the currently measured pixel height on a stray click.
  await separator.click();
  await expect(changeCount).toHaveText("0");

  // A genuine drag afterward must still report normally.
  await dragSeparator(page, separator, -40);
  await expect(changeCount).toHaveText("1");
});

test("ignores orthogonal pointer jitter before any active-axis movement", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Controlled dock" });
  const changeCount = page.getByTestId("controlled-change-count");

  await expect(changeCount).toHaveText("0");

  // The vertical separator's active axis is y; moving only on x produces zero-delta
  // onResize events. Those must not be reported, for the same reason a zero-movement
  // click must not be: the dedup guard resets on pointerdown, so without an explicit
  // "has this gesture actually moved" check, jitter alone would report the currently
  // measured height and could clobber a controlled parent's responsive value.
  await jitterSeparatorOrthogonally(page, separator, 30);
  await expect(changeCount).toHaveText("0");

  // A genuine drag afterward must still report normally.
  await dragSeparator(page, separator, -40);
  await expect(changeCount).toHaveText("1");
});

test("reports a displaced pointer-up that had no intervening pointer-move", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Controlled dock" });
  const lastRequested = page.getByTestId("controlled-last-requested");
  const changeCount = page.getByTestId("controlled-change-count");

  await expect(changeCount).toHaveText("0");

  // Coalesced or dropped pointer input can deliver pointerdown followed directly by a
  // displaced pointerup with no pointermove between them. SplitResizeHandle derives the
  // final resize from the pointer-up coordinates, so the gesture's only nonzero-delta
  // sample arrives at onResizeEnd — it must still be reported, not discarded as jitter.
  await separator.scrollIntoViewIfNeeded();
  const box = await separator.boundingBox();
  if (!box) throw new Error("Bottom dock resize handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await separator.dispatchEvent("pointerup", {
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    clientX: x,
    clientY: y - 40,
  });
  await page.mouse.up();

  await expect(lastRequested).toHaveText("280px");
  await expect(changeCount).toHaveText("1");
});

test("reports a drag that returns to its starting position", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Controlled dock" });
  const lastRequested = page.getByTestId("controlled-last-requested");
  const changeCount = page.getByTestId("controlled-change-count");

  // Once a gesture has produced a genuine nonzero-delta move, a later move back to
  // delta 0 (the start height) is a real report, not jitter — the zero-delta guard
  // only gates the very first event of a gesture.
  await dragSeparatorThroughPath(page, separator, [-40, 0]);
  await expect(lastRequested).toHaveText("240px");
  await expect(changeCount).toHaveText("2");
});

test("reports every keystroke even when the parent never adopts the requested height", async ({
  page,
}) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Controlled dock" });
  const lastRequested = page.getByTestId("controlled-last-requested");
  const changeCount = page.getByTestId("controlled-change-count");

  // The parent never clicks "Apply", so every keystroke starts from the same unapplied
  // 240px base and recomputes the identical "264px" request. The dedup guard only
  // collapses the onResize/onResizeEnd pair within one keystroke, not across separate
  // keystrokes, so each press must still fire onHeightChange.
  await separator.focus();
  await page.keyboard.press("ArrowUp");
  await expect(lastRequested).toHaveText("264px");
  await expect(changeCount).toHaveText("1");

  await page.keyboard.press("ArrowUp");
  await expect(lastRequested).toHaveText("264px");
  await expect(changeCount).toHaveText("2");

  await page.keyboard.press("ArrowUp");
  await expect(lastRequested).toHaveText("264px");
  await expect(changeCount).toHaveText("3");
});

test("uncontrolled resize still applies after initialHeight changes to a value adjacent to a prior report", async ({
  page,
}) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });

  await expect.poll(() => renderedHeight(dock)).toBe(260);

  // Report "300px" once via a normal drag.
  await dragSeparator(page, separator, -40);
  await expect.poll(() => renderedHeight(dock)).toBe(300);

  // A prop-driven initialHeight change to an unrelated base does not touch the dedup
  // guard left over from the previous gesture.
  await page.getByRole("button", { name: "Set initial height to 340px" }).click();
  await expect.poll(() => renderedHeight(dock)).toBe(340);

  // This drag's target ("300px") coincidentally matches the stale report from the
  // earlier gesture. It must still apply: the dedup guard is scoped to one gesture.
  await dragSeparator(page, separator, 40);
  await expect.poll(() => renderedHeight(dock)).toBe(300);
});

test("refreshes CSS-variable limits when data-kit-theme changes", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Review details" });
  await page.getByRole("button", { name: "Use theme variable limits" }).click();
  await expect(separator).toHaveAttribute("aria-valuemin", "150");
  await expect(separator).toHaveAttribute("aria-valuemax", "390");
  await expect(separator).toHaveAttribute("aria-valuenow", "260");

  await page.getByRole("button", { name: "Switch dock limit theme" }).click();
  await expect(separator).toHaveAttribute("aria-valuemin", "190");
  await expect(separator).toHaveAttribute("aria-valuemax", "430");
  await expect(separator).toHaveAttribute("aria-valuenow", "260");
});

test("keeps body scroll position while measuring responsive limits", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const body = page
    .getByRole("region", { name: "Review details" })
    .locator(".kit-bottom-dock__body");
  await body.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const scrollTop = await body.evaluate((element) => element.scrollTop);
  expect(scrollTop).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Use container limits" }).click();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(await body.evaluate((element) => element.scrollTop)).toBe(scrollTop);
});

test("starts resizing from the live height before deferred observers refresh", async ({ page }) => {
  await gotoPage(page, "bottom-dock");

  const dock = page.getByRole("region", { name: "Review details" });
  const separator = page.getByRole("separator", { name: "Review details" });
  await page.getByRole("button", { name: "Use theme variable limits" }).click();

  await separator.evaluate((element) => {
    document.documentElement.style.setProperty("--kit-demo-dock-max-height", "200px");
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      }),
    );
  });

  await expect.poll(() => renderedHeight(dock)).toBe(176);
  await expect(separator).toHaveAttribute("aria-valuenow", "176");
});

test("coalesces dock-owned resizes and refreshes after a concurrent context change", async ({
  page,
}) => {
  await gotoPage(page, "bottom-dock");

  const separator = page.getByRole("separator", { name: "Review details" });
  await page.locator(".workspace-surface").evaluate((element) => {
    const workspaceContent = element.querySelector<HTMLElement>(".workspace-content");
    if (!workspaceContent) throw new Error("Bottom dock workspace content is missing");
    element.style.height = "auto";
    workspaceContent.style.flex = "none";
    workspaceContent.style.height = "100px";
  });
  await page.waitForTimeout(100);

  const measurement = await separator.evaluate(async (element) => {
    const dock = element.closest(".kit-bottom-dock");
    const workspace = element.closest<HTMLElement>(".workspace-surface");
    const workspaceContent = workspace?.querySelector<HTMLElement>(".workspace-content");
    const row = dock?.querySelector<HTMLElement>(".review-row");
    if (!row || !workspace || !workspaceContent) {
      throw new Error("Bottom dock test layout is missing");
    }

    let reads = 0;
    Object.defineProperty(row, "scrollHeight", {
      configurable: true,
      get: () => {
        reads += 1;
        return 0;
      },
    });

    const heightBefore = Math.round(workspace.getBoundingClientRect().height);
    for (let step = 0; step < 3; step += 1) {
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowUp",
          bubbles: true,
          cancelable: true,
        }),
      );
      if (step === 1) workspaceContent.style.height = "180px";
      await new Promise(requestAnimationFrame);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    return {
      constraintReads: reads,
      heightBefore,
      heightAfter: Math.round(workspace.getBoundingClientRect().height),
    };
  });

  expect(measurement.heightAfter).toBeGreaterThan(measurement.heightBefore);
  expect(measurement.constraintReads).toBe(1);
});
