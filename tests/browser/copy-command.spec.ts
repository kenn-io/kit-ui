import { expect, test, type Page } from "@playwright/test";
import { clipboardReader, gotoPage, resolvedStyle, setTheme } from "./helpers.js";

type Harness = {
  update: (props: Record<string, unknown>) => void;
  updateCommandAt: (index: number, value: string) => void;
  results: string[];
  pending: Array<{ text: string; resolve: () => void; reject: (error: Error) => void }>;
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
      harness.updateCommandAt = (index, value) => {
        view.mutate((current) => ((current["command"] as string[])[index] = value));
      };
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
        writeText: (text: string) =>
          new Promise<void>((resolve, reject) => harness.pending.push({ text, resolve, reject })),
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

test("renders monospace even when the parent font variable is proportional", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "iiiiiiii WWWWWWWW" }, "600px");
  await page
    .locator(".kit-copy-command")
    .locator("..")
    .evaluate((el) => (el as HTMLElement).style.setProperty("--font-mono", "sans-serif"));
  const words = page.locator(".kit-copy-command__text span");
  const narrow = (await words.nth(0).boundingBox())!;
  const wide = (await words.nth(1).boundingBox())!;
  expect(narrow.width).toBeCloseTo(wide.width, 0);
});

test("inherits surrounding text size and scales padding", async ({ page }) => {
  await gotoPage(page, "copy-command");
  const sizes = [];
  for (const id of ["small-command", "body-command"]) {
    const values = await page.getByTestId(id).evaluate((host) => {
      const box = host.querySelector(".kit-copy-command")!;
      const text = box.querySelector("code")!;
      const row = box.querySelector(".kit-copy-command__row")!;
      return {
        parent: parseFloat(getComputedStyle(host).fontSize),
        text: parseFloat(getComputedStyle(text).fontSize),
        padding: parseFloat(getComputedStyle(row).paddingLeft),
        paddingTop: parseFloat(getComputedStyle(row).paddingTop),
      };
    });
    expect(values.text).toBe(values.parent);
    expect(values.padding).toBeGreaterThan(0);
    expect(values.paddingTop).toBeGreaterThan(0);
    sizes.push(values);
  }
  const [small, body] = sizes;
  expect(small!.parent).toBeLessThan(body!.parent);
  expect(small!.padding / small!.parent).toBeCloseTo(body!.padding / body!.parent);
  expect(small!.paddingTop / small!.parent).toBeCloseTo(body!.paddingTop / body!.parent);
});

test("spaces the icon evenly from the text and border and stays still as feedback changes", async ({
  page,
}) => {
  await holdClipboard(page);
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" }, "600px");
  const row = page.getByRole("button", { name: "Copy command: git status" });
  const box = page.locator(".kit-copy-command");
  const text = row.locator("code");
  const icon = row.locator(".kit-copy-command__status");
  const initialBox = (await box.boundingBox())!;
  const initialText = (await text.boundingBox())!;
  const drawing = (await icon.locator("svg").boundingBox())!;
  const metrics = await row.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      em: parseFloat(style.fontSize),
      left: parseFloat(style.paddingLeft),
      right: parseFloat(style.paddingRight),
      top: parseFloat(style.paddingTop),
      bottom: parseFloat(style.paddingBottom),
      border: parseFloat(getComputedStyle(el.parentElement!).borderRightWidth),
    };
  });
  const textRight = initialText.x + initialText.width;
  const innerRight = initialBox.x + initialBox.width - metrics.border;
  const gap = drawing.x - textRight;
  expect(gap).toBeCloseTo(0.5 * metrics.em, 0);
  expect(innerRight - drawing.x - drawing.width).toBeCloseTo(0.5 * metrics.em, 0);
  expect(metrics.right).toBe(metrics.left);
  expect(metrics.top).toBe(metrics.left);
  expect(metrics.bottom).toBe(metrics.left);
  await row.hover();
  expect(await box.boundingBox()).toEqual(initialBox);
  expect(await text.boundingBox()).toEqual(initialText);
  await row.click();
  await settle(page, 0, true);
  await expect(icon.locator("svg.lucide-check")).toBeVisible();
  expect(await box.boundingBox()).toEqual(initialBox);
  expect(await text.boundingBox()).toEqual(initialText);
  await row.click();
  await settle(page, 1, false);
  await expect(icon.locator("svg.lucide-circle-alert")).toBeVisible();
  expect(await box.boundingBox()).toEqual(initialBox);
  expect(await text.boundingBox()).toEqual(initialText);
});

test("copies on Enter and Space and shows a check", async ({ page, context }) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-command");
  const row = page.getByRole("button", { name: "Copy command: git add ." });
  await page.getByRole("button", { name: "Copy command: git commit" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(read).toBe("git commit");
  await row.focus();
  await page.keyboard.press("Space");
  await expect.poll(read).toBe("git add .");
  await expect(row.locator(".kit-copy-command__status svg.lucide-check")).toBeVisible();
});

test("click copies immediately, dragging selects without copying, and double-click copies the full command", async ({
  page,
}) => {
  await holdClipboard(page);
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  await mountCommand(page, { command: "git status" });
  const word = page.locator(".kit-copy-command__text span").first();
  await word.click();
  expect(
    await page.evaluate(() => (window as unknown as Harness).pending.map((write) => write.text)),
  ).toEqual(["git status"]);
  const bounds = (await word.boundingBox())!;
  await page.mouse.move(bounds.x + 1, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width - 1, bounds.y + bounds.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("git");
  await page.clock.runFor(300);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Harness).pending.length))
    .toBe(1);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await word.dblclick();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("git");
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as Harness).pending.map((write) => write.text)),
    )
    .toEqual(["git status", "git status"]);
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
  await expect(row.locator(".kit-copy-command__status svg.lucide-circle-alert")).toBeVisible();
  await expect(row.locator("..").getByRole("status")).toHaveText("Couldn't copy");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("git add .");
});

test("older copies leave the latest feedback intact", async ({ page }) => {
  await holdClipboard(page);
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  await mountCommand(page, { command: ["first", "second"] });
  await page.getByRole("button", { name: "Copy command: first" }).click();
  await page.getByRole("button", { name: "Copy command: second" }).click();
  await settle(page, 1, true);
  await settle(page, 0, false);
  await expect(page.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await expect(status(page, "first").locator("svg.lucide-circle-alert")).toBeVisible();
  await expect(status(page, "second")).toHaveClass(/active/);
  expect(await results(page)).toEqual(["second:true", "first:false"]);

  // A later success on a row survives an earlier failure on that row.
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["fourth"] }));
  const row = page.getByRole("button", { name: "Copy command: fourth" });
  await row.click();
  await row.click();
  await settle(page, 3, true);
  await settle(page, 2, false);
  await expect(row.locator(".kit-copy-command__status svg.lucide-check")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await page.clock.runFor(1500);
  await expect(row.locator(".kit-copy-command__status svg.lucide-check")).toBeVisible();
  expect(await results(page)).toEqual([
    "second:true",
    "first:false",
    "fourth:true",
    "fourth:false",
  ]);

  await row.click();
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["replacement"] }));
  await settle(page, 4, false);
  await expect.poll(() => results(page)).toHaveLength(5);
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await expect(status(page, "replacement").locator("svg.lucide-check")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["fourth"] }));
  await expect(status(page, "fourth").locator("svg.lucide-check")).toHaveCount(0);
});

test("clears the copied mark when a later attempt fails after copying another item", async ({
  page,
}) => {
  await holdClipboard(page);
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  await mountCommand(page, { command: ["first", "second"] });
  const first = page.getByRole("button", { name: "Copy command: first" });
  const second = page.getByRole("button", { name: "Copy command: second" });
  await first.click();
  await settle(page, 0, true);
  await second.click();
  await settle(page, 1, true);
  await expect(status(page, "first").locator("svg.lucide-check")).toBeVisible();
  await expect(status(page, "second").locator("svg.lucide-check")).toBeVisible();
  await first.click();
  await second.click();
  await settle(page, 3, true);
  await settle(page, 2, false);
  await expect(status(page, "first").locator("svg.lucide-circle-alert")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await page.clock.runFor(1500);
  await expect(status(page, "first").locator("svg.lucide-check")).toHaveCount(0);
  await expect(status(page, "second").locator("svg.lucide-check")).toBeVisible();
});

test("keeps each row's success when copies finish out of order", async ({ page }) => {
  await holdClipboard(page);
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  await mountCommand(page, { command: ["first", "second"] });
  await page.getByRole("button", { name: "Copy command: first" }).click();
  await page.getByRole("button", { name: "Copy command: second" }).click();
  await settle(page, 1, true);
  await settle(page, 0, true);
  await expect(status(page, "first").locator("svg.lucide-check")).toBeVisible();
  await expect(status(page, "second").locator("svg.lucide-check")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Copied");
  await page.clock.runFor(1500);
  await expect(status(page, "first").locator("svg.lucide-check")).toBeVisible();
});

test("marks distinguish duplicates and clear when commands change", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: ["git status", "git status"] });
  const rows = page.getByRole("button", { name: "Copy command: git status" });
  await rows.first().focus();
  await page.keyboard.press("Enter");
  await expect(rows.first().locator("svg.lucide-check")).toHaveCount(1);
  await expect(rows.nth(1).locator("svg.lucide-check")).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as Harness).update({ command: ["new", "git status", "git status"] }),
  );
  await expect(rows.first().locator("svg.lucide-check")).toHaveCount(0);
  await expect(rows.nth(1).locator("svg.lucide-check")).toHaveCount(0);
  await expect(status(page, "new").locator("svg.lucide-check")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Harness).update({ command: "git log" }));
  await expect(status(page, "git log").locator("svg.lucide-check")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Harness).update({ command: "git status" }));
  await expect(status(page, "git status").locator("svg.lucide-check")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Harness).update({ command: ["first"] }));
  await page.getByRole("button", { name: "Copy command: first" }).click();
  await expect(status(page, "first").locator("svg.lucide-check")).toHaveCount(1);
  await page.evaluate(() => (window as unknown as Harness).updateCommandAt(0, "second"));
  await expect(status(page, "second").locator("svg.lucide-check")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Harness).updateCommandAt(0, "first"));
  await expect(status(page, "first").locator("svg.lucide-check")).toHaveCount(0);
});

test("preserves an escaped trailing space when copying", async ({ page }) => {
  await holdClipboard(page);
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "acp-agent --name beta\\ " });
  await page.locator(".kit-copy-command__row").click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Harness).pending[0]?.text))
    .toBe("acp-agent --name beta\\ ");
  for (const [input, expected] of [
    ["echo foo\\  \n", "echo foo\\ "],
    ["echo foo\\\\  ", "echo foo\\\\"],
    ["echo foo  \n", "echo foo"],
    ["git status\r\n\n", "git status"],
    ["git status\n    ", "git status"],
  ]) {
    await page.evaluate((command) => (window as unknown as Harness).update({ command }), input);
    await page.locator(".kit-copy-command__row").click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Harness).pending.at(-1)?.text))
      .toBe(expected);
  }
});

test("legacy copy keeps keyboard focus on the row", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => {
      (window as unknown as { fallbackCalls: number }).fallbackCalls = 1;
      return true;
    };
  });
  await gotoPage(page, "copy-command");
  const row = page.getByRole("button", { name: "Copy command: git add ." });
  await row.focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { fallbackCalls?: number }).fallbackCalls),
    )
    .toBe(1);
  await expect(row).toBeFocused();
});

test("fits its text or fills a content-box parent", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await page.addStyleTag({ content: "*, *::before, *::after { box-sizing: content-box; }" });
  await mountCommand(page, { command: "git status" }, "600px");
  const box = page.locator(".kit-copy-command");
  const parent = box.locator("..");
  await expect(parent).toHaveCSS("box-sizing", "content-box");
  const parentBounds = (await parent.boundingBox())!;
  expect((await box.boundingBox())!.width).toBeLessThan(parentBounds.width);
  await page.evaluate(() => (window as unknown as Harness).update({ command: "claude" }));
  const row = page.locator(".kit-copy-command__row");
  const rowHeight = (await row.boundingBox())!.height;
  const lineHeight = await row.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  const padding = await row.evaluate(
    (el) =>
      parseFloat(getComputedStyle(el).paddingTop) + parseFloat(getComputedStyle(el).paddingBottom),
  );
  expect(rowHeight).toBeCloseTo(lineHeight + padding, 0);
  await page.evaluate(() => (window as unknown as Harness).update({ command: "a".repeat(120) }));
  expect((await box.boundingBox())!.width).toBeCloseTo(parentBounds.width, 0);
  expect((await row.boundingBox())!.height).toBeGreaterThan(rowHeight);
  await page.evaluate(() => (window as unknown as Harness).update({ width: "fill" }));
  const bounds = (await box.boundingBox())!;
  expect(bounds.x).toBe(parentBounds.x);
  expect(bounds.width).toBe(parentBounds.width);
  await page.evaluate(() => (window as unknown as Harness).update({ wrap: false }));
  const text = row.locator("code");
  expect(await text.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect((await row.boundingBox())!.height).toBeCloseTo(rowHeight, 0);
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

type Line = { left: number; right: number; top: number };

// One entry per rendered line of `selector`'s contents, top to bottom.
async function renderedLines(page: Page, selector: string): Promise<Line[]> {
  return page.evaluate((selector) => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector(selector)!);
    const lines: Line[] = [];
    for (const rect of range.getClientRects()) {
      if (rect.width === 0) continue;
      const line = lines.find((l) => Math.abs(l.top - rect.top) < 8);
      if (line) {
        line.left = Math.min(line.left, rect.left);
        line.right = Math.max(line.right, rect.right);
      } else lines.push({ left: rect.left, right: rect.right, top: rect.top });
    }
    return lines.sort((a, b) => a.top - b.top);
  }, selector);
}

test("wraps at spaces only, clear of the status", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(
    page,
    {
      command:
        "git fetch --long-option-name origin main https://example.com/a/very/long/path/to/some/repository.git",
    },
    "360px",
  );
  const text = page.locator(".kit-copy-command__text");
  const words = text.locator("span");
  const box = (await text.boundingBox())!;
  const charWidth = await text.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;width:1ch";
    el.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  });
  expect(await renderedLines(page, ".kit-copy-command__text")).not.toHaveLength(1);
  for (const [i, word] of (await words.all()).entries()) {
    const length = ((await word.textContent()) ?? "").length;
    const lines = await renderedLines(page, `.kit-copy-command__text span:nth-of-type(${i + 1})`);
    // Only a word longer than the box (a URL or token) may split mid-word.
    if (length * charWidth <= box.width) expect(lines).toHaveLength(1);
    for (const l of lines) expect(l.right).toBeLessThanOrEqual(box.x + box.width + 0.5);
  }
  const cell = (await page.locator(".kit-copy-command__status").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(cell.x);
  const firstWord = (await words.first().boundingBox())!;
  expect(Math.abs(cell.y + cell.height / 2 - (firstWord.y + firstWord.height / 2))).toBeLessThan(2);
});

test("indents every wrapped line by 2ch, except without wrapping", async ({ page }) => {
  await gotoPage(page, "copy-command");
  const command = `${"https://example.com/a/very/long/path/to/some/repository.git/".repeat(3)} git fetch origin`;
  await mountCommand(page, { command }, "360px");
  const indent = await page.locator(".kit-copy-command__text").evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;width:2ch";
    el.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  });
  const lines = await renderedLines(page, ".kit-copy-command__text");
  expect(lines.length).toBeGreaterThan(2);
  for (const line of lines.slice(1)) expect(line.left - lines[0]!.left).toBeCloseTo(indent, 0);
  await mountCommand(page, { command, wrap: false }, "360px");
  await expect(page.locator(".kit-copy-command__text")).toHaveCSS("padding-left", "0px");
  await expect(page.locator(".kit-copy-command__text")).toHaveCSS("text-indent", "0px");
});

test("adds no blank row when the text nearly fills the box", async ({ page }) => {
  await gotoPage(page, "copy-command");
  for (const width of ["180px", "150px", "120px", "100px", "90px"]) {
    await mountCommand(page, { command: "hello world testing", width: "fill" }, width);
    const text = page.locator(".kit-copy-command__text");
    const lineHeight = await text.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    const lines = await renderedLines(page, ".kit-copy-command__text");
    expect((await text.boundingBox())!.height).toBeCloseTo(lines.length * lineHeight, 0);
  }
});

test("keeps leading spaces at their own width", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "  git status" });
  const lines = await renderedLines(page, ".kit-copy-command__text");
  const [indent, ch] = await page.locator(".kit-copy-command__text").evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;width:1ch";
    el.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return [
      el.querySelector("span")!.getBoundingClientRect().left - el.getBoundingClientRect().left,
      width,
    ];
  });
  expect(lines).toHaveLength(1);
  expect(indent).toBeCloseTo(2 * ch, 0);
  expect(lines[0]!.right - lines[0]!.left).toBeCloseTo("  git status".length * ch, 0);
});

test("treats a long word after leading spaces as an ordinary word", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: `  ${"x".repeat(90)}`, width: "fill" }, "180px");
  const lines = await renderedLines(page, ".kit-copy-command__text");
  const cell = (await page.locator(".kit-copy-command__status").boundingBox())!;
  const ch = await page.locator(".kit-copy-command__text").evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;width:1ch";
    el.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  });
  expect(lines.length).toBeGreaterThan(2);
  for (const line of lines) expect(line.right).toBeLessThanOrEqual(cell.x);
  // The spaces sit on the word's last line, so every earlier line is a fragment.
  const left = (await page.locator(".kit-copy-command__text").boundingBox())!.x;
  for (const line of lines.slice(0, -1)) expect(line.left - left).toBeCloseTo(2 * ch, 0);
});

test("keeps a short hyphenated option whole when it fits the next row", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(
    page,
    { command: "unchanged aaaaaaaaaaaaaaaa --long-option-name another" },
    "240px",
  );
  const option = ".kit-copy-command__text span:nth-of-type(3)";
  await expect(page.locator(option)).toHaveText("--long-option-name");
  expect(await renderedLines(page, option)).toHaveLength(1);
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

test("each row keeps its success color for its own 1.5 seconds", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-command");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const first = page.getByRole("button", { name: "Copy command: git add ." });
  const second = page.getByRole("button", { name: "Copy command: git commit" });
  const green = await resolvedStyle(page, "color", "var(--accent-green)");
  const muted = await resolvedStyle(page, "color", "var(--text-muted)");
  await first.click();
  await expect(first.locator(".kit-copy-command__status")).toHaveCSS("color", green);
  await page.clock.runFor(1000);
  await second.click();
  await expect(second.locator(".kit-copy-command__status")).toHaveCSS("color", green);
  await expect(first.locator(".kit-copy-command__status")).toHaveCSS("color", green);
  await page.clock.runFor(500);
  await expect(first.locator(".kit-copy-command__status")).toHaveCSS("color", muted);
  await expect(second.locator(".kit-copy-command__status")).toHaveCSS("color", green);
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

test("accepts an accessible name override", async ({ page }) => {
  await gotoPage(page, "copy-command");
  await mountCommand(page, { command: "git status" });
  await expect(page.getByRole("button", { name: "Copy command: git status" })).toBeVisible();
  await page.evaluate(() => (window as unknown as Harness).update({ ariaLabel: "Copiar estado" }));
  await expect(page.getByRole("button", { name: "Copiar estado", exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as Harness).update({ ariaLabel: undefined }));
  await expect(page.getByRole("button", { name: "Copy command: git status" })).toBeVisible();
});

test("command text stays primary inside a muted parent", async ({ page }) => {
  await gotoPage(page, "copy-command");
  const parent = page.getByTestId("muted-command");
  const command = parent.locator(".kit-copy-command__text");
  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    const colors = await command.evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-primary)";
      el.appendChild(probe);
      const result = {
        actual: getComputedStyle(el).color,
        primary: getComputedStyle(probe).color,
        parent: getComputedStyle(el.closest('[data-testid="muted-command"]')!).color,
      };
      probe.remove();
      return result;
    });
    expect(colors.actual).toBe(colors.primary);
    expect(colors.actual).not.toBe(colors.parent);
  }
});
