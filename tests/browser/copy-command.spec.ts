import { expect, test, type Page } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

type Harness = {
  update: (props: Record<string, unknown>) => void;
  results: string[];
  pending: Array<{ resolve: () => void; reject: (error: Error) => void }>;
};

/** Mount a lone CopyCommand whose props a test can change, recording `oncopy`. */
async function mountCommand(page: Page, props: Record<string, unknown>, width?: string) {
  await page.evaluate(
    async ({ props, width }) => {
      const [{ mountReactive }, { default: CopyCommand }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/CopyCommand.svelte"),
      ]);
      const harness = window as unknown as Harness;
      harness.results = [];
      const host = document.createElement("div");
      if (width) host.style.width = width;
      document.body.replaceChildren(host);
      const view = mountReactive(CopyCommand, host, {
        ...props,
        oncopy: (text: string, ok: boolean) => harness.results.push(`${text}:${ok}`),
      } as never);
      harness.update = (next) => view.update(next as never);
    },
    { props, width },
  );
}

/** Make every clipboard write wait until the test settles it. */
async function holdClipboard(page: Page) {
  await page.addInitScript(() => {
    const harness = window as unknown as Harness;
    harness.pending = [];
    document.execCommand = () => false;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: () =>
          new Promise<void>((resolve, reject) => harness.pending.push({ resolve, reject })),
      },
    });
  });
}

const settle = async (page: Page, index: number, ok: boolean) => {
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Harness).pending.length))
    .toBeGreaterThan(index);
  await page.evaluate(
    ({ index, ok }) => {
      const write = (window as unknown as Harness).pending[index]!;
      if (ok) write.resolve();
      else write.reject(new Error("denied"));
    },
    { index, ok },
  );
};
const results = (page: Page) => page.evaluate(() => (window as unknown as Harness).results);
const status = (page: Page, name: string) =>
  page.getByRole("button", { name: `Copy command: ${name}` }).locator(".kit-copy-command__status");

test("copies each row, keeps a muted check, and copies on Enter and Space", async ({
  page,
  context,
}) => {
  const read = await clipboardReader(page, context);
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const row = page.getByRole("button", { name: "Copy command: git add ." });
  const label = row.locator(".kit-copy-command__status-content");
  await row.click();
  await page.clock.runFor(250);
  await expect.poll(read).toBe("git add .");
  await expect(label).toHaveText("Copied");
  await page.clock.runFor(1499);
  await expect(label).toHaveText("Copied");
  await page.clock.runFor(1);
  await expect(label).toHaveText("");
  await expect(row.locator(".kit-copy-command__status svg")).toBeVisible();
  await page.getByRole("button", { name: "Copy command: git commit" }).focus();
  await page.keyboard.press("Enter");
  expect(await read()).toBe("git commit");
  await row.focus();
  await page.keyboard.press("Space");
  expect(await read()).toBe("git add .");
});

test("a partial selection copies nothing", async ({ page, context }) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-command");
  await page.getByRole("button", { name: "Copy command: git add ." }).click();
  await expect.poll(read).toBe("git add .");
  const row = page.getByRole("button", { name: "Copy command: git commit" });
  const word = (await row.locator(".kit-copy-command__text span").first().boundingBox())!;
  await page.mouse.move(word.x + 1, word.y + word.height / 2);
  await page.mouse.down();
  await page.mouse.move(word.x + word.width - 1, word.y + word.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("git");
  expect(await read()).toBe("git add .");
});

test("failure says so and selects the command", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  await gotoPage(page, "copy-command");
  const row = page.getByRole("button", { name: "Copy command: git add ." });
  await row.click();
  await expect(row.locator(".kit-copy-command__status-content")).toHaveText("Couldn't copy");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("git add .");
  const feedback = row.locator(".kit-copy-command__status-content");
  expect(await feedback.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const feedbackBox = (await feedback.boundingBox())!;
  const rowBox = (await row.boundingBox())!;
  expect(feedbackBox.y + feedbackBox.height).toBeLessThanOrEqual(rowBox.y + rowBox.height);
});

test("copies that finish late keep their marks", async ({ page }) => {
  await holdClipboard(page);
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: ["first", "second"] });
  await page.getByRole("button", { name: "Copy command: first" }).click();
  await page.getByRole("button", { name: "Copy command: second" }).click();
  await settle(page, 1, true);
  await settle(page, 0, true);
  await expect(status(page, "first")).toHaveClass(/active/);
  await expect(status(page, "second")).toHaveClass(/active/);
  expect(await results(page)).toEqual(["second:true", "first:true"]);

  // An unrelated row changing mid-copy leaves the first row's result alone.
  await page.getByRole("button", { name: "Copy command: second" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Harness).pending.length))
    .toBe(3);
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["first", "third"] }));
  await settle(page, 2, true);
  await expect(status(page, "third")).not.toHaveClass(/active/);
  await expect(status(page, "first")).toHaveClass(/active/);

  // A later success on a row survives an earlier failure on that row.
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["fourth"] }));
  const row = page.getByRole("button", { name: "Copy command: fourth" });
  await row.click();
  await row.click();
  await settle(page, 4, true);
  await settle(page, 3, false);
  await expect(row).toContainText("Couldn't copy");
  await expect(row.locator(".kit-copy-command__status")).toHaveClass(/active/);
  expect(await results(page)).toEqual([
    "second:true",
    "first:true",
    "second:true",
    "fourth:true",
    "fourth:false",
  ]);
});

test("a changed command loses its mark", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" });
  await page.getByRole("button", { name: "Copy command: git status" }).click();
  await expect(status(page, "git status")).toHaveClass(/active/);
  await page.evaluate(() => (window as unknown as Harness).update({ command: "git log" }));
  await expect(status(page, "git log")).not.toHaveClass(/active/);
});

test("legacy copy keeps keyboard focus on the row", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => true;
  });
  await gotoPage(page, "copy-command");
  const row = page.getByRole("button", { name: "Copy command: git add ." });
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(row).toContainText("Copied");
  await expect(row).toBeFocused();
});

test("fits its text by default and fills its container on request", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" }, "600px");
  expect((await page.locator(".kit-copy-command").boundingBox())!.width).toBeLessThan(600);
  await page.evaluate(() => (window as unknown as Harness).update({ width: "fill" }));
  expect((await page.locator(".kit-copy-command").boundingBox())!.width).toBe(600);
});

test("fill keeps its outline inside a content-box parent", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await page.addStyleTag({ content: "*, *::before, *::after { box-sizing: content-box; }" });
  await mountCommand(page, { command: "git status", width: "fill" }, "600px");
  const box = page.locator(".kit-copy-command");
  const parent = box.locator("..");
  await expect(parent).toHaveCSS("box-sizing", "content-box");
  const bounds = (await box.boundingBox())!;
  const parentBounds = (await parent.boundingBox())!;
  expect(bounds.x).toBe(parentBounds.x);
  expect(bounds.width).toBe(parentBounds.width);
});

test("renders nothing for no commands and skips blank ones", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: [] });
  await expect(page.locator(".kit-copy-command")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Harness).update({ command: "" }));
  await expect(page.locator(".kit-copy-command")).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as Harness).update({ command: [" ", "\n", " git status "] }),
  );
  await expect(page.locator(".kit-copy-command__row")).toHaveCount(1);
});

test("wraps at spaces only, clear of the status", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(
    page,
    { command: "git fetch --long-option-name origin main --another-option-name" },
    "360px",
  );
  const text = page.locator(".kit-copy-command__text");
  const words = text.locator("span");
  const line = (await words.first().boundingBox())!.height;
  expect((await text.boundingBox())!.height).toBeGreaterThan(line);
  for (const word of await words.all()) expect((await word.boundingBox())!.height).toBe(line);
  const box = (await text.boundingBox())!;
  const cell = (await page.locator(".kit-copy-command__status").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(cell.x);
});

test("hides the icon at rest and shows it on hover", async ({ page }) => {
  await gotoPage(page, "copy-command");
  const row = page.getByRole("button", { name: "Copy command: git add ." });
  await expect(row.locator(".kit-copy-command__status")).toHaveCSS("opacity", "0");
  await row.hover();
  await expect(row.locator(".kit-copy-command__status")).toHaveCSS("opacity", "1");
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("shows the icon without hover", async ({ page }) => {
    await gotoPage(page, "copy-command");
    const row = page.getByRole("button", { name: "Copy command: git add ." });
    await expect(row.locator(".kit-copy-command__status")).toHaveCSS("opacity", "1");
  });
});

test("duplicate commands show feedback only on the copied row", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  await mountCommand(page, { command: ["git status", "git status"] });
  const rows = page.getByRole("button", { name: "Copy command: git status" });
  const first = rows.nth(0).locator(".kit-copy-command__status");
  const second = rows.nth(1).locator(".kit-copy-command__status");
  await rows.first().click();
  await page.clock.runFor(250);
  await expect(first).toHaveClass(/active/);
  await expect(first.locator(".kit-copy-command__status-content")).toHaveText("Copied");
  await expect(second).not.toHaveClass(/active/);
  await expect(second.locator(".kit-copy-command__status-content")).toBeEmpty();
  await page.clock.runFor(1500);
  await expect(first).toHaveClass(/active/);
  await expect(second).not.toHaveClass(/active/);
  expect(await results(page)).toEqual(["git status:true"]);
});

test("a failed copy does not select a replacement command", async ({ page }) => {
  await holdClipboard(page);
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: ["first"] });
  await page.getByRole("button", { name: "Copy command: first" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Harness).pending.length))
    .toBe(1);
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["replacement"] }));
  await expect(page.getByRole("button", { name: "Copy command: replacement" })).toBeVisible();
  await settle(page, 0, false);
  await expect.poll(() => results(page)).toEqual(["first:false"]);
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await expect(status(page, "replacement")).not.toHaveClass(/active/);
});

test("each row keeps its copied label for its own 1.5 seconds", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const first = page.getByRole("button", { name: "Copy command: git add ." });
  const second = page.getByRole("button", { name: "Copy command: git commit" });
  await first.click();
  await page.clock.runFor(250);
  await expect(first.locator(".kit-copy-command__status-content")).toHaveText("Copied");
  await page.clock.runFor(750);
  await second.click();
  await page.clock.runFor(250);
  await expect(second.locator(".kit-copy-command__status-content")).toHaveText("Copied");
  await expect(first.locator(".kit-copy-command__status-content")).toHaveText("Copied");
  await page.clock.runFor(500);
  await expect(first.locator(".kit-copy-command__status-content")).toBeEmpty();
  await expect(second.locator(".kit-copy-command__status-content")).toHaveText("Copied");
});

test("marks follow a command when another row is prepended", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: ["first", "second"] });
  await page.getByRole("button", { name: "Copy command: first" }).click();
  await expect(status(page, "first")).toHaveClass(/active/);
  await page.evaluate(() =>
    (window as unknown as Harness).update({ command: ["new", "first", "second"] }),
  );
  await expect(status(page, "first")).toHaveClass(/active/);
  await expect(status(page, "new")).not.toHaveClass(/active/);
});

test("reserves at most 64 pixels for feedback at rest", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" });
  expect(
    (await page.locator(".kit-copy-command__status").boundingBox())!.width,
  ).toBeLessThanOrEqual(64);
});

for (const command of ["git status\r\n\n", "git status\n    "]) {
  test(`removes trailing whitespace from ${JSON.stringify(command)} before display and copy`, async ({
    page,
    context,
  }) => {
    const read = await clipboardReader(page, context);
    await gotoPage(page, "copy-command");
    await mountCommand(page, { command });
    const row = page.getByRole("button", { name: "Copy command: git status" });
    await expect(row.locator(".kit-copy-command__text")).toHaveText("git status");
    await row.focus();
    await page.keyboard.press("Enter");
    await expect.poll(read).toBe("git status");
    expect(await results(page)).toEqual(["git status:true"]);
  });
}

test("double-click selects a word without copying", async ({ page }) => {
  await holdClipboard(page);
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" });
  await page.locator(".kit-copy-command__text span").first().dblclick();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("git");
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => (window as unknown as Harness).pending.length)).toBe(0);
  await expect(status(page, "git status")).not.toHaveClass(/active/);
});

test("announces repeated copies of the same command", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" });
  await page.evaluate(() => {
    const state = window as unknown as { announcements: string[] };
    state.announcements = [];
    const status = document.querySelector('[role="status"]')!;
    new MutationObserver(() => state.announcements.push(status.textContent ?? "")).observe(status, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  const row = page.getByRole("button", { name: "Copy command: git status" });
  await row.focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { announcements: string[] }).announcements.filter(
            (v) => v === "Copied",
          ).length,
      ),
    )
    .toBe(1);
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { announcements: string[] }).announcements.filter(
            (v) => v === "Copied",
          ).length,
      ),
    )
    .toBe(2);
});
