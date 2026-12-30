import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.beforeEach(({ page }) => gotoPage(page, "popover"));

test("Escape closes the popover and focus returns to the trigger", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Display", exact: true });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Display options" });
  await expect(panel).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(trigger).toHaveAttribute("aria-controls", (await panel.getAttribute("id"))!);

  const [button, box] = [(await trigger.boundingBox())!, (await panel.boundingBox())!];
  expect(Math.abs(box.x - button.x)).toBeLessThan(1);
  expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("closing from inside returns focus to the trigger", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Display", exact: true });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Display options" });
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("a press outside closes the popover and keeps the focus it moved", async ({ page }) => {
  await page.getByRole("button", { name: "Display", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Display options" });
  await expect(panel).toBeFocused();
  const other = page.getByRole("button", { name: "After the pane" });
  await other.click();
  await expect(panel).toBeHidden();
  await expect(other).toBeFocused();
});

test("the trigger closes an open popover", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Display", exact: true });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Display options" });
  await expect(panel).toBeVisible();
  await trigger.click();
  await expect(panel).toBeHidden();
});

test("typed text survives closing, and only Discard throws it away", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Add note" });
  const panel = page.getByRole("dialog", { name: "Note", exact: true });
  const field = panel.getByRole("textbox", { name: "Note text" });
  await trigger.click();
  await expect(field).toBeFocused();
  await field.fill("Check the logs");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await trigger.click();
  await expect(field).toHaveValue("Check the logs");

  // The question closes first and leaves the popover and its text alone.
  const question = page.getByRole("dialog", { name: "Discard your note?" });
  for (const answer of ["Escape", "Keep editing"]) {
    await panel.getByRole("button", { name: "Discard" }).click();
    await expect(question).toBeVisible();
    if (answer === "Escape") await page.keyboard.press("Escape");
    else await question.getByRole("button", { name: answer }).click();
    await expect(question).toBeHidden();
    await expect(field).toHaveValue("Check the logs");
  }

  await panel.getByRole("button", { name: "Discard" }).click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(field).toHaveValue("");
});

test("a busy popover stays open until the app closes it", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Add note" });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Note", exact: true });
  const save = panel.getByRole("button", { name: "Save" });
  await save.click();
  await expect(save).toHaveAttribute("aria-busy", "true");

  await page.keyboard.press("Escape");
  await expect(save).toBeFocused();
  await page.mouse.click(5, 5);
  await trigger.click();
  await expect(panel).toBeVisible();

  await panel.getByRole("button", { name: "Finish saving" }).click();
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("holding Enter opens the popover once", async ({ page }) => {
  await page.getByRole("button", { name: "Display", exact: true }).focus();
  const panel = page.getByRole("dialog", { name: "Display options" });
  await page.keyboard.down("Enter");
  await expect(panel).toBeVisible();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(panel).toBeVisible();
});

test("portal lifts the panel out of a covered stacking context", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Pane controls" });
  const panel = page.getByRole("dialog", { name: "Pane controls" });
  const split = panel.getByRole("button", { name: "Split pane" });
  const onTop = () =>
    split.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    });

  await trigger.click();
  await expect(split).toBeVisible();
  await expect.poll(onTop).toBe(true);
  await page.keyboard.press("Escape");

  // Without it, the pane below covers the panel.
  await page.getByRole("switch", { name: "Portal" }).click();
  await trigger.click();
  await expect(split).toBeVisible();
  await expect.poll(onTop).toBe(false);
});

test("a popover inside a portalled one counts as part of it", async ({ page }) => {
  await page.getByRole("button", { name: "Pane controls" }).click();
  const outer = page.getByRole("dialog", { name: "Pane controls" });
  const font = outer.getByRole("button", { name: "Font", exact: true });
  await font.click();
  const inner = page.getByRole("dialog", { name: "Font size" });
  await inner.getByRole("button", { name: "Larger" }).click();
  await expect(outer).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(inner).toBeHidden();
  await expect(outer).toBeVisible();
  await expect(font).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(outer).toBeHidden();
});

test("Tab past the end of a portalled panel returns to the trigger", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Pane controls" });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Pane controls" });
  await expect(panel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "Split pane" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await expect(panel).toBeVisible();
});

async function mountOpenPopover(
  page: Page,
  props: { asking?: boolean; busy?: boolean; class?: string },
) {
  await page.evaluate(async (props) => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/OpenPopover.svelte"),
    ]);
    const mounted = mountReactive(Fixture, document.body, props);
    window.addEventListener("finish-save", () => mounted.update({ busy: false }));
  }, props);
}

test("a dialog that opens together with its popover closes first", async ({ page }) => {
  await mountOpenPopover(page, { asking: true, busy: true });
  const panel = page.getByRole("dialog", { name: "Sort" });
  const question = page.getByRole("dialog", { name: "Reset the order?" });
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toBeVisible();

  await page.evaluate(() => window.dispatchEvent(new Event("finish-save")));
  await expect(question.getByRole("button", { name: "Cancel" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("Tab leaves a portalled panel for the trigger from a radio group", async ({ page }) => {
  await mountOpenPopover(page, {});
  const panel = page.getByRole("dialog", { name: "Sort" });
  const trigger = page.getByRole("button", { name: "Sort by" });
  await expect(panel).toBeFocused();
  // The checked radio is not the last one in the panel, but it is the last stop.
  await panel.getByRole("radio", { name: "Up" }).focus();
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();

  await panel.getByRole("radio", { name: "Size" }).check();
  await panel.getByRole("radio", { name: "Size" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(trigger).toBeFocused();
});

test("one class of the app's own sets the panel's height limit", async ({ page }) => {
  // First in the document, so only a stronger rule could win, not a later one.
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = `
      .app-short { max-height: 90px; }
      .app-capped { max-height: min(320px, var(--kit-popover-max-height)); }`;
    document.head.prepend(style);
  });
  const panel = page.getByRole("dialog", { name: "Sort" });
  await mountOpenPopover(page, { class: "app-short" });
  await expect(panel).toHaveCSS("max-height", "90px");
  expect(await panel.evaluate((node) => node.offsetHeight)).toBeLessThanOrEqual(90);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // With the variable, the limit also follows a short window.
  await mountOpenPopover(page, { class: "app-capped" });
  await expect(panel).toHaveCSS("max-height", "320px");
  await page.setViewportSize({ width: 1280, height: 300 });
  await expect(panel).toHaveCSS("max-height", "240px");
});

test("the panel is at most 80% of the window high by default", async ({ page }) => {
  await mountOpenPopover(page, {});
  await expect(page.getByRole("dialog", { name: "Sort" })).toHaveCSS("max-height", "640px");
});
