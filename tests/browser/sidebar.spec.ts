import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("forced overlay styles do not leak into nested sidebars", async ({ page }) => {
  await gotoPage(page, "sidebar");

  await page.getByLabel(/Force overlay/).check();
  const overlayLayout = page.locator(".sidebar-host--overlay .kit-sidebar-layout").first();
  await expect(overlayLayout).toHaveClass(/kit-sidebar-layout--overlay/);

  await page.evaluate(() => {
    const source = document.querySelector(
      ".sidebar-host:not(.sidebar-host--overlay) .kit-sidebar-layout",
    );
    const overlaySidebar = document.querySelector(
      ".sidebar-host--overlay .kit-sidebar-layout--overlay > .kit-sidebar-layout__sidebar",
    );
    if (!(source instanceof HTMLElement) || !(overlaySidebar instanceof HTMLElement)) {
      throw new Error("Sidebar demo markup not found");
    }

    const nested = source.cloneNode(true) as HTMLElement;
    nested.dataset["testid"] = "nested-sidebar";
    nested.style.width = "500px";
    overlaySidebar.appendChild(nested);
  });

  const outerSidebar = page
    .locator(".sidebar-host--overlay .kit-sidebar-layout--overlay > .kit-sidebar-layout__sidebar")
    .first();
  const nestedSidebar = page
    .locator('[data-testid="nested-sidebar"] > .kit-sidebar-layout__sidebar')
    .first();

  await expect(outerSidebar).toHaveCSS("position", "absolute");
  await expect(outerSidebar).toHaveCSS("width", "390px");
  // The overlay hides the handle, so the floating sidebar draws its own edge.
  await expect(outerSidebar).toHaveCSS("border-right-width", "1px");
  await expect(nestedSidebar).toHaveCSS("position", "static");
  await expect(nestedSidebar).toHaveCSS("width", "220px");
});

test("resize separator reports the sidebar width and bounds", async ({ page }) => {
  await gotoPage(page, "sidebar");

  const separator = page.getByRole("separator", { name: "Resize sidebar" }).first();
  await expect(separator).toHaveAttribute("aria-valuemin", "160");
  await expect(separator).toHaveAttribute("aria-valuemax", "360");
  await expect(separator).toHaveAttribute("aria-valuenow", "220");
});

test("the resize handle is the only divider between sidebar and main", async ({ page }) => {
  await gotoPage(page, "sidebar");

  const layout = page
    .locator(".sidebar-host:not(.sidebar-host--overlay) .kit-sidebar-layout")
    .first();
  const sidebar = layout.locator("> .kit-sidebar-layout__sidebar");
  const main = layout.locator("> .kit-sidebar-layout__main");

  await expect(sidebar).toHaveCSS("border-right-width", "0px");
  const sidebarBox = await sidebar.boundingBox();
  const mainBox = await main.boundingBox();
  if (!sidebarBox || !mainBox) throw new Error("Sidebar layout is not visible");
  expect(mainBox.x - (sidebarBox.x + sidebarBox.width)).toBe(1);
});

test("collapsing from inside moves focus to the strip toggle and expanding returns it", async ({
  page,
}) => {
  await gotoPage(page, "sidebar");

  const host = page.locator(".sidebar-host:not(.sidebar-host--overlay)").first();
  const collapseBtn = host.getByRole("button", { name: "Collapse sidebar" });
  await collapseBtn.focus();
  await page.keyboard.press("Enter");

  const expandBtn = host.getByRole("button", { name: "Expand sidebar" });
  await expect(expandBtn).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(collapseBtn).toBeFocused();

  // Collapsing from an outside button keeps focus on that outside button.
  const outsideSection = page.locator("section").last();
  const outsideToggle = outsideSection.locator(".kit-sidebar-toggle");
  await outsideToggle.focus();
  await page.keyboard.press("Enter");
  await expect(outsideToggle).toBeFocused();
  await expect(outsideToggle).toHaveAccessibleName("Expand sidebar");
});

test("overlayOnNarrow keeps Tab inside the open sidebar on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await gotoPage(page, "sidebar");

  const fixture = await page.evaluateHandle(async () => {
    const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { mountReactive } = await import("/tests/browser/fixtures/mount-reactive.svelte.ts");
    const { default: CollapsibleSidebar } =
      await import("/src/lib/components/CollapsibleSidebar.svelte");

    document.body.replaceChildren();
    const host = document.createElement("div");
    host.style.cssText = "height: 100vh; display: flex;";
    document.body.append(host);

    return mountReactive(CollapsibleSidebar, host, {
      isCollapsed: false,
      overlayOnNarrow: true,
      sidebar: createRawSnippet(() => ({
        render: () =>
          `<div><a id="s1" href="#s1">Sidebar 1</a><a id="s2" href="#s2">Sidebar 2</a></div>`,
      })),
      children: createRawSnippet(() => ({
        render: () => `<div><a id="m1" href="#m1">Main 1</a><a id="m2" href="#m2">Main 2</a></div>`,
      })),
    });
  });

  await page.locator("#s1").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#s2")).toBeFocused();

  // Pressing Tab after the last sidebar link wraps inside the overlay instead
  // of moving to links hidden behind it.
  await page.keyboard.press("Tab");
  await expect(page.locator("#s1")).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#s2")).toBeFocused();

  // Once collapsed, main-area links are reachable again.
  await fixture.evaluate((c) => c.update({ isCollapsed: true }));
  await page.locator("#m1").focus();
  await expect(page.locator("#m1")).toBeFocused();
});

test("wide saved sidebar leaves space for main and handle in a smaller window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 600 });
  await gotoPage(page, "sidebar");

  await page.evaluate(async () => {
    const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { mountReactive } = await import("/tests/browser/fixtures/mount-reactive.svelte.ts");
    const { default: CollapsibleSidebar } =
      await import("/src/lib/components/CollapsibleSidebar.svelte");

    document.body.replaceChildren();
    const shell = document.createElement("div");
    shell.style.cssText = "display: flex; width: 100vw; height: 100vh;";
    const rail = document.createElement("div");
    rail.style.cssText = "width: 64px; flex-shrink: 0;";
    const host = document.createElement("div");
    host.style.cssText = "flex: 1; min-width: 0; display: flex;";
    shell.append(rail, host);
    document.body.append(shell);

    mountReactive(CollapsibleSidebar, host, {
      sidebarWidth: 600,
      minSidebarWidth: 200,
      maxSidebarWidth: 600,
      sidebar: createRawSnippet(() => ({
        render: () => `<div style="padding: 8px">Sidebar</div>`,
      })),
      children: createRawSnippet(() => ({
        render: () => `<div style="padding: 8px">Main area</div>`,
      })),
    });
  });

  const sidebar = page.locator(".kit-sidebar-layout__sidebar");
  const main = page.locator(".kit-sidebar-layout__main");
  const handle = page.getByRole("separator", { name: "Resize sidebar" });

  await expect.poll(async () => (await main.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(180);
  const handleBox = await handle.boundingBox();
  const sidebarBox = await sidebar.boundingBox();
  if (!handleBox || !sidebarBox) throw new Error("Layout boxes missing");
  expect(handleBox.x + handleBox.width).toBeLessThanOrEqual(640);
  expect(sidebarBox.width).toBeLessThan(600);

  // Widening the window back restores the saved 600px width.
  await page.setViewportSize({ width: 1200, height: 600 });
  await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(600);
});

test("preserves typed text and scroll position when collapsed and reopened", async ({ page }) => {
  await gotoPage(page, "sidebar");

  const fixture = await page.evaluateHandle(async () => {
    const { createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { mountReactive } = await import("/tests/browser/fixtures/mount-reactive.svelte.ts");
    const { default: CollapsibleSidebar } =
      await import("/src/lib/components/CollapsibleSidebar.svelte");

    document.body.replaceChildren();
    const host = document.createElement("div");
    host.style.cssText = "height: 320px; display: flex;";
    document.body.append(host);

    const items = Array.from(
      { length: 200 },
      (_, i) => `<div style="height: 24px">Session ${i + 1}</div>`,
    ).join("");

    return mountReactive(CollapsibleSidebar, host, {
      isCollapsed: false,
      showCollapsedStrip: true,
      sidebar: createRawSnippet(() => ({
        render: () =>
          `<div style="display:flex;flex-direction:column;height:100%"><input id="filter" type="text" /><div id="sessions" style="flex:1;overflow-y:auto">${items}</div></div>`,
      })),
      children: createRawSnippet(() => ({
        render: () => `<div>Main</div>`,
      })),
    });
  });

  const filter = page.locator("#filter");
  const list = page.locator("#sessions");
  await filter.fill("fix");
  await list.evaluate((el) => {
    el.scrollTop = 900;
  });
  expect(await list.evaluate((el) => el.scrollTop)).toBe(900);

  await fixture.evaluate((c) => c.update({ isCollapsed: true }));
  await expect(page.locator('.kit-sidebar-layout__sidebar[data-collapsed="false"]')).toBeHidden();

  await fixture.evaluate((c) => c.update({ isCollapsed: false }));
  await expect(filter).toBeVisible();
  await expect(filter).toHaveValue("fix");
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(900);
});
