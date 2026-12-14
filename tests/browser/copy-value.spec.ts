import { expect, test } from "@playwright/test";
import { clipboardReader, gotoPage, setTheme } from "./helpers.js";

test("copies an inline value and resets when it changes", async ({ page, context }) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  const section = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Changing value" }) });
  const value = section.getByRole("button", { name: /Copy project:/ });
  await expect(value).toHaveAttribute("title", "project-a");
  await expect(value).toHaveAccessibleName("Copy project: project-a");
  await value.click();
  expect(await read()).toBe("project-a");
  const live = value.locator("..").getByRole("status");
  await expect(live).toHaveText("Copied");
  expect(await live.evaluate((el) => el.closest("button"))).toBeNull();
  await page.getByRole("button", { name: "Change value" }).click();
  await expect(value).toHaveAttribute("title", "project-b");
  await expect(value).toHaveAccessibleName("Copy project: project-b");
  await expect(value.locator("..").getByRole("status")).toBeEmpty();
});

test("announces copy failure", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: /Copy project:/ }).last();
  await value.click();
  await expect(value.locator("..").getByRole("status")).toHaveText("Couldn't copy");
});

test("shows the failure icon and tooltip on a wrapped value", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  await gotoPage(page, "copy-value");
  const value = page.getByTestId("wrapped-value").getByRole("button");
  const bounds = await value.boundingBox();
  await value.click();
  await expect(value.locator(".kit-copy-value__icon .lucide-circle-alert")).toBeVisible();
  await expect(value).toHaveAttribute("title", "Couldn't copy");
  expect(await value.boundingBox()).toEqual(bounds);
});

test("sizes a short wrapped value like an unwrapped one", async ({ page }) => {
  await gotoPage(page, "copy-value");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: CopyValue }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/CopyValue.svelte"),
    ]);
    const host = document.createElement("p");
    document.body.replaceChildren(host);
    mountReactive(CopyValue, host, { value: "make check", label: "plain" });
    mountReactive(CopyValue, host, { value: "make check", label: "wrapped", wrap: true });
  });
  const plain = page.getByRole("button", { name: "Copy plain: make check" });
  const wrapped = page.getByRole("button", { name: "Copy wrapped: make check" });
  const width = async () => (await wrapped.boundingBox())!.width;
  const before = await width();
  expect(Math.abs(before - (await plain.boundingBox())!.width)).toBeLessThan(1);
  await wrapped.click();
  await expect(wrapped.locator(".kit-copy-value__icon .lucide-check")).toBeVisible();
  expect(await width()).toBe(before);
});

test("stays inline in its sentence", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const project = page.getByRole("button", { name: /Copy project:/ }).first();
  const path = page.getByRole("button", { name: "Copy path: /tmp/example" });
  await expect(project.locator("..")).toHaveCSS("display", "inline-flex");
  const a = (await project.boundingBox())!;
  const b = (await path.boundingBox())!;
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(a.x + a.width).toBeLessThan(b.x);
  await expect(project.locator(".kit-copy-value__feedback")).toHaveCount(0);
  const text = (await project.locator(".kit-copy-value__value").boundingBox())!;
  const icon = (await project.locator(".kit-copy-value__icon").boundingBox())!;
  const gap = await project.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.width = "var(--space-3)";
    probe.style.display = "block";
    el.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  });
  expect(Math.abs(icon.x - (text.x + text.width) - gap)).toBeLessThan(1);
  expect(a.x + a.width - (icon.x + icon.width)).toBeLessThan(12);
  await project.click();
  await expect(project.locator(".kit-copy-value__icon .lucide-check")).toBeVisible();
  expect(await project.locator(".kit-copy-value__icon").boundingBox()).toEqual(icon);
  expect(await project.boundingBox()).toEqual(a);
  expect(Math.abs((await project.boundingBox())!.y - (await path.boundingBox())!.y)).toBeLessThan(
    1,
  );
});

test("keeps short values on their first line in a 320px provenance row", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: CopyValue }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/CopyValue.svelte"),
    ]);
    document.body.style.margin = "0";
    const entry = document.createElement("div");
    entry.style.cssText = "display: grid; gap: 8px; padding: 16px; font-size: 13px";
    const heading = document.createElement("div");
    heading.style.cssText = "display: flex; align-items: center; flex-wrap: wrap; gap: 4px";
    heading.dataset["testid"] = "provenance-heading";
    mountReactive(CopyValue, heading, { value: "a1b2c3d4e5f6", label: "commit" });
    const time = document.createElement("time");
    time.dataset["testid"] = "provenance-time";
    time.textContent = "Dec 7, 2026, 5:54 PM";
    heading.append(time);
    const detail = document.createElement("dl");
    detail.style.cssText =
      "display: grid; grid-template-columns: 100px minmax(0, 1fr); gap: 6px; margin: 0";
    const term = document.createElement("dt");
    term.textContent = "Document ID";
    const definition = document.createElement("dd");
    definition.style.cssText = "min-width: 0; margin: 0; overflow-wrap: anywhere";
    detail.append(term, definition);
    mountReactive(CopyValue, definition, { value: "7", label: "document ID", wrap: true });
    entry.append(heading, detail);
    document.body.replaceChildren(entry);
  });
  const value = page.getByRole("button", { name: "Copy commit: a1b2c3d4e5f6" });
  const text = value.locator(".kit-copy-value__value");
  const time = page.getByTestId("provenance-time");
  const before = { value: (await value.boundingBox())!, time: (await time.boundingBox())! };
  expect(
    Math.abs(before.value.y + before.value.height / 2 - (before.time.y + before.time.height / 2)),
  ).toBeLessThan(2);
  expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(
    await text.evaluate(
      (el) => el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).fontSize) * 2,
    ),
  ).toBe(true);
  await value.click();
  await expect(value.locator("..").getByRole("status")).toHaveText("Copied");
  await expect(value.locator(".kit-copy-value__icon .lucide-check")).toBeVisible();
  expect(await read()).toBe("a1b2c3d4e5f6");
  expect({ value: await value.boundingBox(), time: await time.boundingBox() }).toEqual(before);

  const id = page.getByRole("button", { name: "Copy document ID: 7" });
  const offset = await id.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector(".kit-copy-value__value")!);
    const style = getComputedStyle(el);
    const contentTop =
      el.getBoundingClientRect().y +
      parseFloat(style.borderTopWidth) +
      parseFloat(style.paddingTop);
    return range.getBoundingClientRect().y - contentTop;
  });
  expect(offset).toBeLessThanOrEqual(4);
});

test("shows and announces copied feedback for 1.5 seconds", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-value");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const value = page.getByRole("button", { name: /Copy project:/ }).first();
  await value.click();
  const status = value.locator("..").getByRole("status");
  await expect(status).toHaveText("Copied");
  const check = value.locator(".kit-copy-value__icon .lucide-check");
  await expect(check).toBeVisible();
  await expect(value.locator(".kit-copy-value__feedback")).toHaveCount(0);
  await page.clock.runFor(1500);
  await expect(status).toBeEmpty();
  await expect(check).toHaveCount(0);
});

test("outlines inline values without a gap before punctuation", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy path: /tmp/example" });
  const icon = value.locator(".kit-copy-value__icon");
  await expect(value).toHaveCSS("border-top-width", "1px");
  const colors = await value.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.background = "var(--bg-inset)";
    el.appendChild(probe);
    const expected = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { actual: getComputedStyle(el).backgroundColor, expected };
  });
  expect(colors.actual).toBe(colors.expected);
  // Dimmed at rest so the reserved slot never reads as empty space.
  await expect(icon).toBeVisible();
  const opacity = () => icon.evaluate((el) => Number(getComputedStyle(el).opacity));
  const restOpacity = await opacity();
  expect(restOpacity).toBeGreaterThan(0);
  expect(restOpacity).toBeLessThan(1);
  const spacing = await value.evaluate((el) => {
    const wrapper = el.parentElement!;
    let punctuation = wrapper.nextSibling;
    while (punctuation && !punctuation.textContent?.includes("."))
      punctuation = punctuation.nextSibling;
    if (!punctuation) throw new Error("Missing punctuation");
    const range = document.createRange();
    const offset = punctuation.textContent!.indexOf(".");
    range.setStart(punctuation, offset);
    range.setEnd(punctuation, offset + 1);
    return range.getBoundingClientRect().left - wrapper.getBoundingClientRect().right;
  });
  expect(Math.abs(spacing)).toBeLessThan(1);
  await value.hover();
  await expect.poll(opacity).toBe(1);
  const iconBox = (await icon.boundingBox())!;
  const valueBox = (await value.boundingBox())!;
  expect(iconBox.x + iconBox.width).toBeLessThanOrEqual(valueBox.x + valueBox.width);
  await page.mouse.move(0, 0);
  await expect.poll(opacity).toBe(restOpacity);
  await value.focus();
  await expect.poll(opacity).toBe(1);
});

// 64px makes the cap height taller than the box's 24px minimum.
for (const rootSize of ["", "64px"]) {
  test(`centers the letters and the icon in the box${rootSize ? ` at a ${rootSize} root font` : ""}`, async ({
    page,
  }) => {
    await gotoPage(page, "copy-value");
    await page.evaluate(async (rootSize) => {
      document.documentElement.style.fontSize = rootSize;
      const [{ mountReactive }, { default: CopyValue }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/CopyValue.svelte"),
      ]);
      const host = document.createElement("div");
      host.style.width = "260px";
      document.body.replaceChildren(host);
      mountReactive(CopyValue, host, { value: "a3f9c21", label: "plain" });
      mountReactive(CopyValue, host, { value: "a3f9c21", label: "wrapped", wrap: true });
      mountReactive(CopyValue, host, {
        value: "0123456789abcdef".repeat(4),
        label: "long",
        wrap: true,
      });
    }, rootSize);
    for (const name of [/Copy plain:/, /Copy wrapped:/, /Copy long:/]) {
      const gaps = await page.getByRole("button", { name }).evaluate((el) => {
        const value = el.querySelector(".kit-copy-value__value")!;
        const style = getComputedStyle(value);
        const context = document.createElement("canvas").getContext("2d")!;
        context.font = `${style.fontSize} ${style.fontFamily}`;
        const metrics = context.measureText("H");
        const text = value.firstChild!;
        const glyph = (index: number) => {
          const range = document.createRange();
          range.setStart(text, index);
          range.setEnd(text, index + 1);
          return range.getBoundingClientRect().top + metrics.fontBoundingBoxAscent;
        };
        const firstBaseline = glyph(0);
        const lastBaseline = glyph(text.textContent!.length - 1);
        const capTop = firstBaseline - metrics.actualBoundingBoxAscent;
        const box = el.getBoundingClientRect();
        const border = parseFloat(getComputedStyle(el).borderTopWidth);
        const icon = el.querySelector(".kit-copy-value__icon")!.getBoundingClientRect();
        return {
          above: capTop - box.top - border,
          below: box.bottom - border - lastBaseline,
          icon: (icon.top + icon.bottom) / 2 - (capTop + firstBaseline) / 2,
        };
      });
      expect(Math.abs(gaps.above - gaps.below)).toBeLessThan(1);
      expect(Math.abs(gaps.icon)).toBeLessThan(1);
    }
  });
}

test.describe("on a touch device", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("shows the icon at full strength at rest", async ({ page }) => {
    await gotoPage(page, "copy-value");
    const icon = page
      .getByRole("button", { name: "Copy path: /tmp/example" })
      .locator(".kit-copy-value__icon");
    await expect(icon).toHaveCSS("opacity", "1");
  });
});

test("accepts an accessible name override", async ({ page }) => {
  await gotoPage(page, "copy-value");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: CopyValue }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/CopyValue.svelte"),
    ]);
    document.body.replaceChildren();
    const view = mountReactive(CopyValue, document.body, {
      value: "project-a",
      label: "project",
      ariaLabel: "Copiar proyecto",
    });
    (window as unknown as { resetName: () => void }).resetName = () =>
      view.update({ ariaLabel: undefined });
  });
  await expect(page.getByRole("button", { name: "Copiar proyecto", exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as { resetName: () => void }).resetName());
  await expect(
    page.getByRole("button", { name: "Copy project: project-a", exact: true }),
  ).toBeVisible();
});

test("value text stays primary inside a muted parent", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const parent = page.getByTestId("muted-value");
  const value = parent.locator(".kit-copy-value__value");
  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    const colors = await value.evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-primary)";
      el.appendChild(probe);
      const result = {
        actual: getComputedStyle(el).color,
        primary: getComputedStyle(probe).color,
        parent: getComputedStyle(el.closest('[data-testid="muted-value"]')!).color,
      };
      probe.remove();
      return result;
    });
    expect(colors.actual).toBe(colors.primary);
    expect(colors.actual).not.toBe(colors.parent);
  }
});

test("wraps a long value with its icon inside the box", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  await page.getByTestId("wrapped-value").evaluate((host) => document.body.append(host));
  expect((await page.getByTestId("wrapped-value").boundingBox())!.width).toBe(260);
  const value = page.getByTestId("wrapped-value").getByRole("button", { name: /Copy hash:/ });
  const text = value.locator(".kit-copy-value__value");
  await expect(text).toHaveCSS("white-space", "pre-wrap");
  expect((await text.boundingBox())!.width).toBeGreaterThan(100);
  const lines = await text.evaluate((el) => {
    const node = el.firstChild!;
    const first = document.createRange();
    const last = document.createRange();
    first.setStart(node, 0);
    first.setEnd(node, 1);
    last.setStart(node, node.textContent!.length - 1);
    last.setEnd(node, node.textContent!.length);
    return { first: first.getBoundingClientRect().top, last: last.getBoundingClientRect().top };
  });
  expect(lines.last).toBeGreaterThan(lines.first);
  await value.hover();
  const box = (await value.boundingBox())!;
  const icon = (await value.locator(".kit-copy-value__icon").boundingBox())!;
  expect(icon.x).toBeGreaterThanOrEqual(box.x);
  expect(icon.x + icon.width).toBeLessThanOrEqual(box.x + box.width);
  await value.click();
  const check = value.locator(".kit-copy-value__icon .lucide-check");
  await expect(check).toBeVisible();
  const firstLine = await text.evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild!, 0);
    range.setEnd(el.firstChild!, 1);
    const rect = range.getBoundingClientRect();
    return rect.top + rect.height / 2;
  });
  const iconBox = (await check.boundingBox())!;
  expect(Math.abs(iconBox.y + iconBox.height / 2 - firstLine)).toBeLessThan(2);
  await expect.poll(read).toBe("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
  await expect(
    page.getByRole("button", { name: "Copy path: /tmp/example" }).locator(".kit-copy-value__value"),
  ).toHaveCSS("white-space", "nowrap");
});

test("gives later lines of a wrapped value the icon's width", async ({ page }) => {
  await gotoPage(page, "copy-value");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: CopyValue }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/CopyValue.svelte"),
    ]);
    const host = document.createElement("div");
    host.style.width = "260px";
    document.body.replaceChildren(host);
    mountReactive(CopyValue, host, {
      value: "0123456789abcdef".repeat(8),
      label: "hash",
      wrap: true,
    });
  });
  const text = page.getByRole("button", { name: /Copy hash:/ }).locator(".kit-copy-value__value");
  const charactersPerLine = await text.evaluate((el) => {
    const node = el.firstChild!;
    const range = document.createRange();
    const counts = new Map<number, number>();
    for (let i = 0; i < node.textContent!.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const top = range.getBoundingClientRect().top;
      counts.set(top, (counts.get(top) ?? 0) + 1);
    }
    return [...counts.values()];
  });
  // The last line holds whatever is left, so compare only full middle lines.
  const middle = charactersPerLine.slice(1, -1);
  expect(middle.length).toBeGreaterThan(0);
  for (const count of middle) expect(count).toBeGreaterThan(charactersPerLine[0]!);
});

test("fits truncated and wrapped values in grid columns at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await gotoPage(page, "copy-value");
  const grid = page.getByTestId("value-grid");
  await grid.evaluate((el) => {
    document.body.style.margin = "0";
    document.body.append(el);
  });
  const gridBox = (await grid.boundingBox())!;
  expect(gridBox.width).toBe(320);
  const path = grid.getByRole("button", { name: /Copy path:/ });
  const hash = grid.getByRole("button", { name: /Copy hash:/ });
  for (const value of [path, hash]) {
    const bounds = (await value.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(gridBox.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(gridBox.x + gridBox.width);
  }
  const pathBox = (await path.boundingBox())!;
  const hashBox = (await hash.boundingBox())!;
  expect(pathBox.x + pathBox.width).toBeLessThanOrEqual(hashBox.x);
  const pathText = path.locator(".kit-copy-value__value");
  expect(await pathText.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  const hashText = hash.locator(".kit-copy-value__value");
  expect(
    await hashText.evaluate(
      (el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("dragging across the value selects it without copying, and keys still copy", async ({
  page,
  context,
}) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  await page.evaluate(() => navigator.clipboard.writeText("before"));
  const value = page.getByRole("button", { name: "Copy path: /tmp/example" });
  await expect(value).toHaveJSProperty("tagName", "SPAN");
  const text = (await value.locator(".kit-copy-value__value").boundingBox())!;
  await page.mouse.move(text.x + 1, text.y + text.height / 2);
  await page.mouse.down();
  await page.mouse.move(text.x + text.width - 1, text.y + text.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("/tmp/example");
  await expect(value.locator("..").getByRole("status")).toBeEmpty();
  expect(await read()).toBe("before");
  await value.focus();
  await page.keyboard.press("Enter");
  await expect.poll(read).toBe("/tmp/example");
  await page.evaluate(() => navigator.clipboard.writeText("before"));
  await page.keyboard.press(" ");
  await expect.poll(read).toBe("/tmp/example");
});

for (const ok of [true, false]) {
  test(`keeps its size when ${ok ? "a copy succeeds" : "a copy fails"}`, async ({ page }) => {
    if (!ok)
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: () => Promise.reject(new Error("denied")) },
        });
        document.execCommand = () => false;
      });
    await gotoPage(page, "copy-value");
    const value = page.getByRole("button", { name: "Copy path: /tmp/example" });
    const text = value.locator(".kit-copy-value__value");
    await value.evaluate((el) => {
      const next = document.createElement("span");
      next.dataset["testid"] = "next-inline";
      next.textContent = "next";
      el.parentElement!.after(next);
    });
    const neighbor = page.getByTestId("next-inline");
    const neighborBefore = await neighbor.boundingBox();
    const rest = { box: (await value.boundingBox())!, text: (await text.boundingBox())! };
    await value.hover();
    expect(await value.boundingBox()).toEqual(rest.box);
    expect(await neighbor.boundingBox()).toEqual(neighborBefore);
    const icon = value.locator(".kit-copy-value__icon");
    const iconBox = await icon.boundingBox();
    await value.click();
    await expect(value.locator("..").getByRole("status")).toHaveText(
      ok ? "Copied" : "Couldn't copy",
    );
    await page.mouse.move(0, 0);
    await expect(icon.locator(ok ? ".lucide-check" : ".lucide-circle-alert")).toBeVisible();
    await expect(value).toHaveAttribute("title", ok ? "/tmp/example" : "Couldn't copy");
    if (!ok) {
      const colors = await icon.evaluate((el) => {
        const probe = document.createElement("span");
        probe.style.color = "var(--accent-red)";
        el.appendChild(probe);
        const result = [getComputedStyle(el).color, getComputedStyle(probe).color];
        probe.remove();
        return result;
      });
      expect(colors[0]).toBe(colors[1]);
    }
    expect(await value.boundingBox()).toEqual(rest.box);
    expect(await text.boundingBox()).toEqual(rest.text);
    expect(await icon.boundingBox()).toEqual(iconBox);
    if (!ok) await expect(value).toHaveAttribute("title", "/tmp/example");
  });
}

test("leaves usable text width in a narrow fixed-width parent", async ({ page }) => {
  await gotoPage(page, "copy-value");
  await page.evaluate(() => {
    const host = document.createElement("div");
    host.dataset["testid"] = "narrow";
    host.style.width = "100px";
    const value = document.querySelector('[aria-label^="Copy path: /projects/"]')!.parentElement!;
    host.append(value);
    document.body.replaceChildren(host);
  });
  const value = page.getByTestId("narrow").getByRole("button");
  const host = (await page.getByTestId("narrow").boundingBox())!;
  const box = (await value.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(host.x + host.width);
  const text = value.locator(".kit-copy-value__value");
  expect(await text.evaluate((el) => el.clientWidth)).toBeGreaterThanOrEqual(24);
});

test("announces repeated copies of the same value", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy path: /tmp/example" });
  await value
    .locator("..")
    .getByRole("status")
    .evaluate((status) => {
      const state = window as unknown as { announcements: string[] };
      state.announcements = [];
      new MutationObserver(() => state.announcements.push(status.textContent ?? "")).observe(
        status,
        {
          childList: true,
          characterData: true,
          subtree: true,
        },
      );
    });
  const copied = () =>
    page.evaluate(
      () =>
        (window as unknown as { announcements: string[] }).announcements.filter(
          (text) => text === "Copied",
        ).length,
    );
  await value.focus();
  await page.keyboard.press("Enter");
  await expect.poll(copied).toBe(1);
  await page.keyboard.press("Enter");
  await expect.poll(copied).toBe(2);
});

test("keeps a wrapped value and following row in place after copying at 390px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoPage(page, "copy-value");
  const host = page.getByTestId("wrapped-value");
  await host.evaluate((el) => {
    document.body.replaceChildren(el);
    const next = document.createElement("div");
    next.textContent = "Next row";
    el.append(next);
  });
  const value = host.getByRole("button");
  const next = host.getByText("Next row");
  const before = { value: await value.boundingBox(), next: await next.boundingBox() };
  await value.click();
  await expect(value.locator("..").getByRole("status")).toHaveText("Copied");
  const after = { value: await value.boundingBox(), next: await next.boundingBox() };
  expect(after).toEqual(before);
});

test("keeps a long value and its neighbor in place after copying at 1440px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoPage(page, "copy-value");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: CopyValue }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/CopyValue.svelte"),
    ]);
    const row = document.createElement("div");
    row.style.cssText = "display: flex; width: max-content; align-items: center";
    document.body.replaceChildren(row);
    mountReactive(CopyValue, row, {
      value: "/projects/example/configuration/settings.toml",
      label: "path",
    });
    const next = document.createElement("span");
    next.textContent = "Next";
    row.append(next);
  });
  const value = page.getByRole("button", { name: /Copy path:/ });
  const neighbor = page.getByText("Next", { exact: true });
  const before = { value: await value.boundingBox(), neighbor: await neighbor.boundingBox() };
  await value.click();
  await expect(value.locator("..").getByRole("status")).toHaveText("Copied");
  const after = { value: await value.boundingBox(), neighbor: await neighbor.boundingBox() };
  expect(after).toEqual(before);
});
