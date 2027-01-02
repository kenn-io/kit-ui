import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// VirtualList acceptance (docs/components/virtual-list.md): windowing,
// container-owned keyboard nav with aria-activedescendant, Enter
// activation, and scrollToIndex over measured variable heights.

test("windows 10k rows and navigates from the container", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  const list = page.locator(".kit-virtual-list");
  const rows = page.locator(".kit-virtual-list__row");

  // Only the window (plus overscan) is in the DOM.
  const rendered = await rows.count();
  expect(rendered).toBeGreaterThan(3);
  expect(rendered).toBeLessThan(60);

  await list.focus();
  await page.keyboard.press("ArrowDown");
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-0$/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const active = await list.getAttribute("aria-activedescendant");
  expect(active).toMatch(/-row-2$/);
  await expect(page.locator(`[id="${active}"]`)).toHaveAttribute("aria-selected", "true");

  // Enter activates the active row (demo flashes the title).
  await page.keyboard.press("Enter");
  await expect(page.locator(".kit-flash-banner")).toContainText("Opened Session #2");

  // End jumps to the last row and keeps it rendered + announced.
  await page.keyboard.press("End");
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-9999$/);
  await expect(page.locator(".kit-virtual-list__row[aria-selected='true']")).toContainText(
    "Session #9999",
  );
});

test("scrollToIndex reaches deep rows with measured heights", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  await page.getByRole("spinbutton", { name: "Jump to" }).fill("5000");
  await page.getByRole("button", { name: "scrollToIndex" }).click();
  await expect(page.locator(".kit-virtual-list")).toContainText("Session #5000");
});

test("mount-time initial activeIndex renders and announces after measurement", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  // The list mounts with activeIndex=500, far outside the first slice —
  // the scroll must defer until ResizeObserver measures the viewport,
  // then leave the row rendered, selected, and announced.
  await page.getByRole("button", { name: "Mount with active row #500" }).click();
  const list = page.locator('.kit-virtual-list[aria-label="Restored selection"]');
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-500$/);
  const activeRow = list.locator(".kit-virtual-list__row[aria-selected='true']");
  await expect(activeRow).toContainText("Session #500");
  // Scrolled within the list's own scroll container (the page viewport
  // is irrelevant — the demo section may sit below the fold).
  await expect
    .poll(() =>
      activeRow.evaluate((row) => {
        const container = row.closest(".kit-virtual-list")!;
        const rowBox = row.getBoundingClientRect();
        const box = container.getBoundingClientRect();
        return rowBox.bottom > box.top && rowBox.top < box.bottom;
      }),
    )
    .toBe(true);
});

test("keys typed into nested demo controls are not stolen", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  const jump = page.getByRole("spinbutton", { name: "Jump to" });
  await jump.fill("123");
  // Arrow keys in the number input must not move the list's active row.
  await jump.press("ArrowDown");
  await expect(page.locator(".kit-virtual-list")).not.toHaveAttribute("aria-activedescendant", /./);
});

test("Page keys move the active row by a page and keep it in view", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  await page.getByRole("button", { name: "Mount with active row #500" }).click();
  // 28px rows in a 200px box: seven rows fit.
  const list = page.locator('.kit-virtual-list[aria-label="Restored selection"]');
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-500$/);
  await list.focus();
  const inView = () =>
    list.evaluate((el) => {
      const row = el.querySelector("[aria-selected='true']")!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
    });
  for (const [key, row] of [
    ["PageDown", 507],
    ["PageDown", 514],
    ["ArrowDown", 515],
    ["PageUp", 508],
    ["End", 9999],
    ["PageDown", 9999],
    ["Home", 0],
    ["PageUp", 0],
  ] as const) {
    await page.keyboard.press(key);
    await expect(list).toHaveAttribute("aria-activedescendant", new RegExp(`-row-${row}$`));
    expect(await inView()).toBe(true);
  }
});

test("a key keeps its row in view when the rows turn out taller than estimated", async ({
  page,
}) => {
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualList } = await import("/src/lib/components/VirtualList.svelte");
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:200px";
    document.body.append(host);
    mount(VirtualList<number>, {
      target: host,
      props: {
        items: Array.from({ length: 300 }, (_, i) => i),
        estimateHeight: 20,
        ariaLabel: "Tall rows",
        row: createRawSnippet((item: () => number) => ({
          render: () => `<div style="height:${50 + (item() % 4) * 15}px">Row ${item()}</div>`,
        })),
      },
    });
  });
  const list = page.getByRole("listbox", { name: "Tall rows" });
  // Two frames after the list stops to measure, the active row is fully in view.
  const settled = () =>
    list.evaluate(async (el) => {
      for (let same = 0, last = ""; same < 3;) {
        await new Promise(requestAnimationFrame);
        const now = `${el.scrollTop} ${el.scrollHeight}`;
        same = now === last ? same + 1 : 0;
        last = now;
      }
      const row = el.querySelector("[aria-selected='true']")?.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return !!row && row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
    });
  await list.focus();
  for (const key of ["PageDown", "PageDown", "PageDown", "End", "PageUp", "PageUp", "Home"]) {
    await page.keyboard.press(key);
    expect(await settled(), key).toBe(true);
  }
  // Someone who scrolls away stays there while more rows are measured.
  await page.keyboard.press("PageDown");
  await settled();
  await list.hover();
  await page.mouse.wheel(0, 3000);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(2000);
  await settled();
  expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(2000);
});

/** Mounts 300 rows of 40 to 80px that the list takes for 32px ones, in a 480px
 * box. */
async function mountUnderestimated(page: Page) {
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualList } = await import("/src/lib/components/VirtualList.svelte");
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:480px";
    document.body.append(host);
    mount(VirtualList<number>, {
      target: host,
      props: {
        items: Array.from({ length: 300 }, (_, i) => i),
        ariaLabel: "Tall rows",
        row: createRawSnippet((item: () => number) => ({
          render: () =>
            `<div data-n="${item()}" style="height:${40 + (item() % 3) * 20}px">Row ${item()}</div>`,
        })),
      },
    });
  });
  return page.getByRole("listbox", { name: "Tall rows" });
}

const frames = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });

/** The rows fully in view, first and last. */
const shown = (list: Locator) =>
  list.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const rows = [...el.querySelectorAll<HTMLElement>("[data-n]")].filter((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return top >= box.top - 1 && bottom <= box.bottom + 1;
    });
    return [rows[0], rows.at(-1)].map((row) => Number(row?.dataset["n"]));
  });

test("paging shows every row, also those not measured yet", async ({ page }) => {
  const list = await mountUnderestimated(page);
  const active = async () =>
    Number((await list.getAttribute("aria-activedescendant"))?.match(/-row-(\d+)$/)?.[1]);
  await list.focus();
  // Up starts at the end, where nothing above has been measured.
  for (const [edge, key, step] of [
    ["Home", "PageDown", 1],
    ["End", "PageUp", -1],
  ] as const) {
    await page.keyboard.press(edge);
    await frames(page);
    let before = await shown(list);
    let row = await active();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press(key);
      await frames(page);
      const now = await shown(list);
      const next = await active();
      expect((next - row) * step).toBeGreaterThan(4);
      expect(next).toBeGreaterThanOrEqual(now[0]!);
      expect(next).toBeLessThanOrEqual(now[1]!);
      // No row between the two views.
      if (step === 1) expect(now[0]).toBeLessThanOrEqual(before[1]! + 1);
      else expect(now[1]).toBeGreaterThanOrEqual(before[0]! - 1);
      [before, row] = [now, next];
    }
  }
});

test("a list that shrinks while a page is measured keeps working", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const [{ mountReactive }, { default: VirtualList }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/VirtualList.svelte"),
    ]);
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:200px";
    document.body.append(host);
    const { update } = mountReactive(VirtualList<number>, host, {
      items: Array.from({ length: 300 }, (_, i) => i),
      ariaLabel: "Filtered",
      onrangechange: (start) => {
        if (start >= 7) update({ items: [0, 1, 2, 3, 4] });
      },
      row: createRawSnippet((item: () => number) => ({
        render: () => `<div style="height:40px">Row ${item()}</div>`,
      })),
    });
  });
  const list = page.getByRole("listbox", { name: "Filtered" });
  await list.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) await page.keyboard.press("PageDown");
  await expect(list.getByRole("option")).toHaveCount(5);
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-4$/);
  await page.keyboard.press("ArrowUp");
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-3$/);
});

test("a row that grows does not bring back a row chosen before", async ({ page }) => {
  const list = await mountUnderestimated(page);
  await list.focus();
  await page.keyboard.press("End");
  await frames(page);
  await list.getByRole("option", { name: "Row 293" }).click();
  await list.locator("[data-n='296']").evaluate((row) => (row.style.height = "300px"));
  await frames(page);
  expect((await shown(list))[0]).toBeLessThanOrEqual(293);
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-293$/);
});

test("a row that grows does not undo the app's own scrolling", async ({ page }) => {
  const list = await mountUnderestimated(page);
  await list.focus();
  await page.keyboard.press("PageDown");
  await frames(page);
  // Within a frame, the row is measured before the list hears of the scroll.
  await list.evaluate(async (el) => {
    await new Promise(requestAnimationFrame);
    el.scrollTop = 3200;
    el.querySelector<HTMLElement>("[data-n]")!.style.height = "90px";
  });
  await frames(page);
  expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(3000);
});

test("the keys work after a click on a row", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  const list = page.getByRole("listbox", { name: "Sessions" });
  await list.getByRole("option", { name: "Session #3" }).click();
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-3$/);
  await expect(page.locator(".kit-flash-banner")).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(list).toHaveAttribute("aria-activedescendant", /-row-4$/);
  await page.keyboard.press("Enter");
  await expect(page.locator(".kit-flash-banner")).toContainText("Opened Session #4");
});

test("rows give their place in the whole list", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  const list = page.getByRole("listbox", { name: "Sessions" });
  await list.focus();
  await page.keyboard.press("End");
  const last = list.locator("[aria-selected='true']");
  await expect(last).toHaveAttribute("aria-posinset", "10000");
  await expect(last).toHaveAttribute("aria-setsize", "10000");
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  async function mountCounted(page: Page) {
    await gotoPage(page, "virtual-list");
    await page.evaluate(async () => {
      const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: VirtualList } = await import("/src/lib/components/VirtualList.svelte");
      const host = document.createElement("div");
      host.id = "tapped";
      host.dataset["opened"] = "";
      host.style.cssText =
        "position:fixed;inset:16px auto auto 16px;width:320px;height:240px;z-index:2000;background:var(--bg-surface)";
      document.body.append(host);
      mount(VirtualList<string>, {
        target: host,
        props: {
          items: Array.from({ length: 50 }, (_, i) => `Row ${i}`),
          itemHeight: 40,
          ariaLabel: "Tapped",
          onactivate: (item: string) => {
            host.dataset["opened"] += `${item};`;
          },
          row: createRawSnippet((item: () => string) => ({
            render: () =>
              `<div style="height:40px"><span>${item()}</span> <button>Pin</button></div>`,
          })),
        },
      });
    });
    return page.locator("#tapped");
  }

  test("one tap opens a row, and a double tap opens it once", async ({ page }) => {
    const host = await mountCounted(page);
    const label = host.getByText("Row 2", { exact: true });
    await label.tap();
    await expect(host).toHaveAttribute("data-opened", "Row 2;");
    await expect(host.getByRole("listbox")).toHaveAttribute("aria-activedescendant", /-row-2$/);
    // The mouse still takes two clicks.
    await host.getByText("Row 3", { exact: true }).click();
    await expect(host.getByRole("listbox")).toHaveAttribute("aria-activedescendant", /-row-3$/);
    await expect(host).toHaveAttribute("data-opened", "Row 2;");
    await host.getByText("Row 3", { exact: true }).dblclick();
    await expect(host).toHaveAttribute("data-opened", "Row 2;Row 3;");
    await host.getByText("Row 4", { exact: true }).evaluate((el) => {
      const send = (type: string, detail: number) =>
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, detail }));
      // Firefox counts each tap as a first click.
      for (const detail of [1, 1]) {
        el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        send("click", detail);
      }
      send("dblclick", 2);
    });
    await expect(host).toHaveAttribute("data-opened", "Row 2;Row 3;Row 4;");
  });

  for (const keys of ["in the items", "in a list beside them"]) {
    test(`a tap on the row that took an opened one's place opens it, with keys ${keys}`, async ({
      page,
    }) => {
      await gotoPage(page, "virtual-list");
      await page.evaluate(async (keys) => {
        const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
        const [{ mountReactive }, { default: VirtualList }] = await Promise.all([
          import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
          import("/src/lib/components/VirtualList.svelte"),
        ]);
        const host = document.createElement("div");
        host.id = "inbox";
        host.dataset["opened"] = "";
        host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:240px";
        document.body.append(host);
        let items = Array.from({ length: 9 }, (_, i) => ({ id: i }));
        const { update } = mountReactive(VirtualList<{ id: number }>, host, {
          items,
          rowKey: ({ id }, index) => (keys === "in the items" ? id : items[index]!.id),
          itemHeight: 40,
          ariaLabel: "Inbox",
          onactivate: ({ id }) => {
            host.dataset["opened"] += `${id};`;
            items = items.filter((item) => item.id !== id);
            update({ items });
          },
          row: createRawSnippet((item: () => { id: number }) => ({
            render: () => `<div style="height:40px">Mail ${item().id}</div>`,
          })),
        });
      }, keys);
      await page.locator("#inbox").getByText("Mail 2").tap();
      await expect(page.locator("#inbox")).toHaveAttribute("data-opened", "2;");
      await page.locator("#inbox").getByText("Mail 3").tap();
      await expect(page.locator("#inbox")).toHaveAttribute("data-opened", "2;3;");
    });
  }

  test("without row keys, a double tap opens one row, and equal rows are told apart", async ({
    page,
  }) => {
    await gotoPage(page, "virtual-list");
    await page.evaluate(async () => {
      const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
      const [{ mountReactive }, { default: VirtualList }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/VirtualList.svelte"),
      ]);
      const host = document.createElement("div");
      host.id = "log";
      host.dataset["opened"] = "";
      host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:240px";
      document.body.append(host);
      let items: (string | { read: number })[] = ["a", "b", "retry", "c", "retry", { read: 0 }];
      const { update } = mountReactive(VirtualList<(typeof items)[number]>, host, {
        items,
        itemHeight: 40,
        ariaLabel: "Log",
        onactivate: (item, index) => {
          host.dataset["opened"] += `${index};`;
          if (item === "a") {
            // Another line comes in.
            items = [...items, "z"];
          } else if (typeof item !== "string") {
            // Marks the message as read, in a new object.
            items = items.map((old, i) => (i === index ? { read: item.read + 1 } : old));
            host.dataset["read"] = String(item.read + 1);
          }
          update({ items });
        },
        row: createRawSnippet((item: () => (typeof items)[number], index: () => number) => ({
          render: () => `<div style="height:40px">${index()}: ${JSON.stringify(item())}</div>`,
        })),
      });
    });
    const log = page.locator("#log");
    await log.getByText("2:").tap();
    await log.getByText("4:").tap();
    await expect(log).toHaveAttribute("data-opened", "2;4;");
    await log.getByText("5:").tap();
    await expect(log).toHaveAttribute("data-read", "1");
    await log.getByText("5:").tap();
    await log.getByText("0:").tap();
    await log.getByText("0:").tap();
    await log.getByText("1:").tap();
    await expect(log).toHaveAttribute("data-opened", "2;4;5;0;1;");
  });

  test("a tap on a control in a row stays with the control", async ({ page }) => {
    const host = await mountCounted(page);
    await host.getByRole("button", { name: "Pin" }).nth(1).tap();
    await host.getByText("Row 5", { exact: true }).tap();
    await expect(host).toHaveAttribute("data-opened", "Row 5;");
  });
});

test("controlled activeIndex inside overscan scrolls into view", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const [{ mountReactive }, { default: VirtualList }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/VirtualList.svelte"),
    ]);
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:160px";
    document.body.append(host);
    // 5 rows visible (160 / 32), overscan 6 puts rows 5..10 in the DOM but out of view.
    const api = mountReactive(VirtualList<number>, host, {
      items: Array.from({ length: 100 }, (_, i) => i),
      itemHeight: 32,
      overscan: 6,
      activeIndex: 0,
      ariaLabel: "Overscan active",
      row: createRawSnippet((item: () => number) => ({
        render: () => `<div style="height:32px">Item ${item()}</div>`,
      })),
    });
    Object.assign(window, { setOverscanActive: (idx: number) => api.update({ activeIndex: idx }) });
  });

  const list = page.getByRole("listbox", { name: "Overscan active" });
  await expect(list.getByRole("option", { name: "Item 8" })).toBeAttached();
  await page.evaluate(() =>
    (window as unknown as { setOverscanActive: (idx: number) => void }).setOverscanActive(8),
  );
  await expect
    .poll(() =>
      list.evaluate((el) => {
        const active = el.querySelector("[aria-selected='true']")?.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return !!active && active.top >= box.top - 1 && active.bottom <= box.bottom + 1;
      }),
    )
    .toBe(true);
});

test("scrollToIndex called immediately after mount places the row inside the viewport", async ({
  page,
}) => {
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualList } = await import("/src/lib/components/VirtualList.svelte");
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:200px";
    document.body.append(host);
    const list = mount(VirtualList<number>, {
      target: host,
      props: {
        items: Array.from({ length: 200 }, (_, i) => i),
        itemHeight: 32,
        ariaLabel: "Mount scroll",
        row: createRawSnippet((item: () => number) => ({
          render: () => `<div data-idx="${item()}" style="height:32px">Row ${item()}</div>`,
        })),
      },
    });
    await list.scrollToIndex(50);
  });

  const list = page.getByRole("listbox", { name: "Mount scroll" });
  await expect(list.locator('[data-idx="50"]')).toBeVisible();
  const aligned = await list.evaluate((el) => {
    const row = el.querySelector('[data-idx="50"]')!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    // Nearest-edge alignment puts row 50 at the bottom of the 200px box, not at the top.
    return {
      inView: row.top >= box.top - 1 && row.bottom <= box.bottom + 1,
      nearBottom: Math.abs(row.bottom - box.bottom) < 2,
    };
  });
  expect(aligned).toEqual({ inView: true, nearBottom: true });
});

test("fractional row heights avoid accumulated scroll drift", async ({ page }) => {
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualList } = await import("/src/lib/components/VirtualList.svelte");
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:16px auto auto 16px;width:320px;height:195px";
    document.body.append(host);
    const list = mount(VirtualList<number>, {
      target: host,
      props: {
        items: Array.from({ length: 200 }, (_, i) => i),
        estimateHeight: 24,
        ariaLabel: "Fractional list",
        row: createRawSnippet((item: () => number) => ({
          render: () => `<div data-idx="${item()}" style="height:24.375px">Row ${item()}</div>`,
        })),
      },
    });
    Object.assign(window, { jumpFractional: (idx: number) => list.scrollToIndex(idx) });
  });

  const list = page.getByRole("listbox", { name: "Fractional list" });
  await frames(page);
  // Walk through chunks so every row up to 150 is measured at 24.375px.
  for (const idx of [20, 40, 60, 80, 100, 120, 140, 150]) {
    await page.evaluate(
      (i) =>
        (window as unknown as { jumpFractional: (n: number) => Promise<void> }).jumpFractional(i),
      idx,
    );
    await frames(page);
  }
  const inView = await list.evaluate((el) => {
    const row = el.querySelector('[data-idx="150"]')?.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return !!row && row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
  });
  expect(inView).toBe(true);
});

test("keyboard navigation scrolls the page when the active row lies below the fold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 400 });
  await gotoPage(page, "virtual-list");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualList } = await import("/src/lib/components/VirtualList.svelte");
    document.body.replaceChildren();
    const spacer = document.createElement("div");
    spacer.style.height = "260px";
    document.body.append(spacer);
    const host = document.createElement("div");
    host.style.cssText = "width:320px;height:500px";
    document.body.append(host);
    mount(VirtualList<number>, {
      target: host,
      props: {
        items: Array.from({ length: 80 }, (_, i) => i),
        itemHeight: 36,
        ariaLabel: "Below fold list",
        row: createRawSnippet((item: () => number) => ({
          render: () => `<div style="height:36px">Row ${item()}</div>`,
        })),
      },
    });
  });

  const list = page.getByRole("listbox", { name: "Below fold list" });
  await list.focus();
  for (let i = 0; i < 8; i += 1) await page.keyboard.press("ArrowDown");
  await expect
    .poll(() =>
      list.evaluate((el) => {
        const active = el.querySelector("[aria-selected='true']")?.getBoundingClientRect();
        return !!active && active.top >= 0 && active.bottom <= window.innerHeight + 1;
      }),
    )
    .toBe(true);
});

test("scrolling up into unmeasured taller rows does not jump the visible rows", async ({
  page,
}) => {
  const list = await mountUnderestimated(page);
  await frames(page);
  await list.focus();
  await page.keyboard.press("End");
  await frames(page);
  await expect(list.locator('[data-n="299"]')).toBeVisible();

  const drift = await list.evaluate(async (el) => {
    const box = el.getBoundingClientRect();
    const visible = [...el.querySelectorAll<HTMLElement>("[data-n]")].find((row) => {
      const r = row.getBoundingClientRect();
      return r.top >= box.top && r.top < box.bottom - 20;
    })!;
    const n = visible.dataset["n"]!;
    const beforeTop = visible.getBoundingClientRect().top;
    const step = 180;
    el.scrollTop -= step;
    for (let i = 0; i < 6; i += 1) await new Promise(requestAnimationFrame);
    const after = el.querySelector<HTMLElement>(`[data-n="${n}"]`);
    if (!after) return Infinity;
    return Math.abs(after.getBoundingClientRect().top - (beforeTop + step));
  });
  expect(drift).toBeLessThan(8);
});
