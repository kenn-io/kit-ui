import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("a narrow modal wraps its footer instead of pushing it past the edge", async ({ page }) => {
  await gotoPage(page, "modal");
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(
      (touch) => document.documentElement.classList.toggle("kit-type-touch", touch),
      width < 1024,
    );
    await page.getByRole("button", { name: "Open status footer" }).click();
    const dialog = page.getByRole("dialog", { name: "Add repositories" });
    const footer = dialog.locator(".kit-modal-footer");
    const panel = (await dialog.boundingBox())!;
    const elements = footer
      .getByText("Selected 0 of 1", { exact: true })
      .or(footer.getByRole("button", { name: "Cancel" }))
      .or(footer.getByRole("button", { name: "Add selected repositories" }));
    await expect(elements, `at ${width}px`).toHaveText([
      "Selected 0 of 1",
      "Cancel",
      "Add selected repositories",
    ]);
    const children = await elements.all();
    const boxes = await Promise.all(children.map(async (child) => (await child.boundingBox())!));
    for (const box of boxes) {
      expect(box.x, `at ${width}px`).toBeGreaterThanOrEqual(panel.x);
      expect(box.x + box.width, `at ${width}px`).toBeLessThanOrEqual(panel.x + panel.width);
    }
    const status = boxes[0]!;
    const cancel = boxes[1]!;
    const add = boxes[2]!;
    expect(cancel.y < add.y || (cancel.y === add.y && cancel.x < add.x), `at ${width}px`).toBe(
      true,
    );
    if (width < 1024) {
      expect(cancel.y, `at ${width}px`).toBeGreaterThanOrEqual(status.y + status.height);
      expect(add.y, `at ${width}px`).toBeGreaterThanOrEqual(status.y + status.height);
    }
    if (width === 1024) {
      expect(status.y + status.height / 2, `at ${width}px`).toBeCloseTo(
        cancel.y + cancel.height / 2,
        0,
      );
      expect(cancel.y + cancel.height / 2, `at ${width}px`).toBeCloseTo(add.y + add.height / 2, 0);
      expect(panel.x + panel.width - (add.x + add.width), `at ${width}px`).toBeLessThan(20);
    }
    await page.keyboard.press("Escape");
  }
});

test("a body whose conditions are all false leaves no empty band", async ({ page }) => {
  await gotoPage(page, "modal");
  await page.evaluate(async () => {
    const [{ mount }, { default: Fixture }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/ConditionalBody.svelte"),
    ]);
    mount(Fixture, { target: document.body });
  });
  const dialog = page.getByRole("dialog", { name: "Delete session" });
  const body = dialog.locator(".kit-modal-body");
  const toggle = (name: string) => dialog.getByRole("button", { name }).click();
  await expect(body).toBeHidden();

  // An element, and text without one, each show it, and hide it again.
  await toggle("Warn");
  await expect(body).toBeVisible();
  await toggle("Warn");
  await expect(body).toBeHidden();
  await toggle("Fail");
  await expect(body).toBeVisible();
  await toggle("Fail");
  await expect(body).toBeHidden();
});

for (const [state, content] of [
  ["an empty body", ""],
  ["a body with only white space", " \n "],
] as const) {
  test(`a text that arrives in ${state} can take the focus at once`, async ({ page }) => {
    await gotoPage(page, "modal");
    await page.evaluate(async () => {
      const [{ createRawSnippet, mount }, { default: Modal }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/src/lib/components/Modal.svelte"),
      ]);
      const children = createRawSnippet(() => ({ render: () => "<!---->" }));
      mount(Modal, { target: document.body, props: { title: "Log", children } });
    });
    const body = page.getByRole("dialog", { name: "Log" }).locator(".kit-modal-body");
    await body.evaluate((el, text) => el.append(text), content);
    await expect(body).toBeHidden();
    // In one go, as an effect of the app does right after an update.
    const focused = await body.evaluate((el) => {
      el.append("A long text");
      (el as HTMLElement).tabIndex = -1;
      (el as HTMLElement).focus();
      return document.activeElement === el;
    });
    expect(focused).toBe(true);
    await expect.poll(() => body.evaluate((el) => getComputedStyle(el).paddingTop)).not.toBe("0px");
  });
}

test("the body follows the dialog's round corners only where it meets them", async ({ page }) => {
  await gotoPage(page, "modal");
  const corners = async (open: string) => {
    await page.getByRole("button", { name: open }).click();
    const body = page.getByRole("dialog").locator(".kit-modal-body");
    const radii = await body.evaluate((el) => {
      const { borderTopLeftRadius, borderBottomLeftRadius, borderBottomRightRadius } =
        getComputedStyle(el);
      return [borderTopLeftRadius, borderBottomLeftRadius, borderBottomRightRadius].map(parseFloat);
    });
    await page.keyboard.press("Escape");
    return radii;
  };
  expect(await corners("Open status footer")).toEqual([0, 0, 0]);
  const [top, left, right] = await corners("Open modal");
  expect(top).toBe(0);
  expect(left).toBeGreaterThan(0);
  expect(right).toBe(left);
});

// A phone gives a page two heights: the large one it has when the URL bar is
// hidden, which 100vh reports, and the smaller one visible whenever the bar is
// shown. A panel capped with the first can be taller than the screen, and the
// footer, being last, is what goes.
//
// Emulation.setSmallViewportHeightDifferenceOverride sets that gap, which is
// what makes this reproducible without a phone: a headless browser has no URL
// bar, so without it 100vh and 100svh are the same and nothing shows.
test("a tall modal keeps its footer within the height a phone shows", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "the URL-bar override is a CDP call");
  await page.setViewportSize({ width: 390, height: 664 });
  await gotoPage(page, "modal");

  const cdp = await page.context().newCDPSession(page);
  // Applied after navigating: a navigation clears it.
  await cdp.send("Emulation.setSmallViewportHeightDifferenceOverride", { difference: 120 });

  await page.getByRole("button", { name: "Open tall modal" }).click();
  const done = page.getByRole("button", { name: "Done" });
  await expect(done).toBeVisible();

  const { small, large } = await page.evaluate(() => {
    const measure = (unit: string) => {
      const probe = document.createElement("div");
      probe.style.cssText = `position:fixed;top:0;width:0;height:100${unit}`;
      document.body.append(probe);
      const height = probe.getBoundingClientRect().height;
      probe.remove();
      return height;
    };
    return { small: measure("svh"), large: measure("vh") };
  });
  expect(large, "the URL-bar allowance is in effect").toBeGreaterThan(small);

  const box = (await done.boundingBox())!;
  expect(box).not.toBeNull();
  expect(
    box.y + box.height,
    `the footer is within the ${small}px shown, not the ${large}px 100vh claims`,
  ).toBeLessThanOrEqual(small);

  // The body is what gives way, by scrolling.
  const scrolls = await page
    .locator(".kit-modal-body")
    .evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(scrolls, "the body scrolls rather than pushing the footer out").toBe(true);
});

test("the backdrop closes only on a press that starts and ends on it", async ({ page }) => {
  await gotoPage(page, "modal");
  const dialog = page.getByRole("dialog");
  const open = async () => {
    await page.getByRole("button", { name: "Open modal" }).click();
    await expect(dialog).toBeVisible();
    return (await page.locator(".kit-modal-panel").boundingBox())!;
  };
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  };

  // Backdrop to panel, and panel to backdrop: both keep the modal open.
  let panel = await open();
  const backdrop = { x: 10, y: 10 };
  const inside = { x: panel.x + panel.width / 2, y: panel.y + 10 };
  await drag(backdrop, inside);
  await expect(dialog).toBeVisible();
  await drag(inside, backdrop);
  await expect(dialog).toBeVisible();

  // A release off-screen (pointer capture keeps the backdrop as target)
  // hits nothing, so the click that follows does not close.
  await page.locator(".kit-modal-overlay").evaluate((overlay) => {
    const fire = (type: string, x: number, y: number) =>
      overlay.dispatchEvent(
        new PointerEvent(type, { pointerId: 9, clientX: x, clientY: y, bubbles: true }),
      );
    fire("pointerdown", 10, 10);
    fire("pointerup", -50, -50);
    overlay.dispatchEvent(new MouseEvent("click", { clientX: -50, clientY: -50, bubbles: true }));
  });
  await expect(dialog).toBeVisible();

  // A press that starts and ends on the backdrop closes it.
  await page.mouse.click(backdrop.x, backdrop.y);
  await expect(dialog).toBeHidden();
  panel = await open();
  expect(panel.width).toBeGreaterThan(0);
});

test("without layout, a backdrop press still closes the modal", async ({ page }) => {
  await gotoPage(page, "modal");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Open modal" }).click();
  await expect(dialog).toBeVisible();
  // jsdom test setups often stub elementFromPoint to return null for
  // every point. Inside the viewport, that means "no hit test".
  await page.evaluate(() => {
    document.elementFromPoint = () => null;
  });
  await page.locator(".kit-modal-overlay").evaluate((overlay) => {
    const fire = (type: string) =>
      overlay.dispatchEvent(
        new PointerEvent(type, { pointerId: 9, clientX: 0, clientY: 0, bubbles: true }),
      );
    fire("pointerdown");
    fire("pointerup");
    overlay.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await expect(dialog).toBeHidden();
});

test("a dialog offers one way out: the X only without a footer", async ({ page }) => {
  await gotoPage(page, "modal");
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: "Open modal" }).click();
  await expect(dialog.getByRole("button", { name: "Dismiss example dialog" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Delete…" }).click();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("a title-only dialog shows no empty body band", async ({ page }) => {
  await gotoPage(page, "modal");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Discard draft…" }).click();
  const body = dialog.locator(".kit-modal-body");
  await expect(body).toBeHidden();

  // The conditional content still shows once there is something to say.
  await dialog.getByRole("button", { name: "Discard" }).click();
  await expect(dialog.getByText("Could not discard the draft.")).toBeVisible();
  await expect(body).toBeVisible();
});
