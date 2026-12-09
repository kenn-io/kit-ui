import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("lets the panes on both sides touch the 1px line", async ({ page }) => {
  await gotoPage(page, "split-resize");

  // Each demo host holds a pane, the handle, and a pane, in that order.
  const children = (testId: string) =>
    page.getByTestId(testId).evaluate((host) =>
      [...host.children].map((child) => {
        const { x, y, width, height } = child.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );

  const [left, hHandle, right] = await children("horizontal-split");
  if (!left || !hHandle || !right) throw new Error("Horizontal split is missing a child");
  expect(hHandle.width).toBe(1);
  expect(hHandle.x).toBe(left.x + left.width);
  expect(right.x).toBe(hHandle.x + hHandle.width);

  const [top, vHandle, bottom] = await children("vertical-split");
  if (!top || !vHandle || !bottom) throw new Error("Vertical split is missing a child");
  expect(vHandle.height).toBe(1);
  expect(vHandle.y).toBe(top.y + top.height);
  expect(bottom.y).toBe(vHandle.y + vHandle.height);
});

test("resizes horizontal and vertical panes on their active axes", async ({ page }) => {
  await gotoPage(page, "split-resize");

  const horizontal = page.getByRole("separator", { name: "Resize left pane" });
  await expect(horizontal).toHaveAttribute("aria-orientation", "vertical");
  await expect(horizontal).toHaveCSS("cursor", "col-resize");
  await expect(horizontal).toHaveCSS("touch-action", "pan-y");
  await horizontal.focus();
  await page.keyboard.press("ArrowRight");
  await expect(horizontal).toHaveAttribute("aria-valuenow", "224");
  await page.keyboard.press("ArrowDown");
  await expect(horizontal).toHaveAttribute("aria-valuenow", "224");

  const horizontalBox = await horizontal.boundingBox();
  if (!horizontalBox) throw new Error("Horizontal split handle is not visible");
  await page.mouse.move(
    horizontalBox.x + horizontalBox.width / 2,
    horizontalBox.y + horizontalBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    horizontalBox.x + horizontalBox.width / 2 + 24,
    horizontalBox.y + horizontalBox.height / 2,
  );
  await page.mouse.up();
  await expect(horizontal).toHaveAttribute("aria-valuenow", "248");

  const vertical = page.getByRole("separator", { name: "Resize top pane" });
  await expect(vertical).toHaveAttribute("aria-orientation", "horizontal");
  await expect(vertical).toHaveCSS("cursor", "row-resize");
  await expect(vertical).toHaveCSS("touch-action", "pan-x");
  await vertical.focus();
  await page.keyboard.press("ArrowDown");
  await expect(vertical).toHaveAttribute("aria-valuenow", "112");
  await page.keyboard.press("ArrowRight");
  await expect(vertical).toHaveAttribute("aria-valuenow", "112");

  await vertical.hover();
  const box = await vertical.boundingBox();
  if (!box) throw new Error("Vertical split handle is not visible");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 24);
  await page.mouse.up();
  await expect(vertical).toHaveAttribute("aria-valuenow", "136");
});

test("ignores non-primary pointer buttons", async ({ page }) => {
  await gotoPage(page, "split-resize");

  const vertical = page.getByRole("separator", { name: "Resize top pane" });
  const box = await vertical.boundingBox();
  if (!box) throw new Error("Vertical split handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  for (const button of ["right", "middle"] as const) {
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    await page.mouse.move(x, y + 24);
    await page.mouse.up({ button });
    await expect(vertical).toHaveAttribute("aria-valuenow", "88");
  }
});

test("resizes again after cleanup when pointer capture is unavailable", async ({ page }) => {
  await gotoPage(page, "split-resize");
  const handle = page.getByRole("separator", { name: "Resize left pane" });
  await handle.evaluate((element) => {
    Object.defineProperties(element, {
      setPointerCapture: { value: undefined },
      hasPointerCapture: { value: undefined },
      releasePointerCapture: { value: undefined },
    });
  });

  for (const [pointerId, start, end, value] of [
    [1, 10, 30, "220"],
    [2, 50, 80, "250"],
  ] as const) {
    await handle.dispatchEvent("pointerdown", { pointerId, button: 0, clientX: start });
    await handle.dispatchEvent("pointermove", { pointerId, clientX: end });
    await handle.dispatchEvent("pointerup", { pointerId, clientX: end });
    await expect(handle).toHaveAttribute("aria-valuenow", value);
  }
});

test("keeps one active pointer and commits the last valid delta on cancellation", async ({
  page,
}) => {
  await gotoPage(page, "split-resize");

  const vertical = page.getByRole("separator", { name: "Resize top pane" });
  const box = await vertical.boundingBox();
  if (!box) throw new Error("Vertical split handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await vertical.dispatchEvent("pointerdown", {
    pointerId: 2,
    pointerType: "touch",
    isPrimary: false,
    clientX: x,
    clientY: y,
  });
  await page.mouse.move(x, y + 24);
  await vertical.dispatchEvent("pointercancel", {
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    clientX: x,
    clientY: y + 96,
  });
  await page.mouse.up();

  await expect(vertical).toHaveAttribute("aria-valuenow", "112");
});

test("ends the active resize when pointer capture is lost", async ({ page }) => {
  await gotoPage(page, "split-resize");

  const vertical = page.getByRole("separator", { name: "Resize top pane" });
  const box = await vertical.boundingBox();
  if (!box) throw new Error("Vertical split handle is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 24);
  await vertical.evaluate((element) => {
    const handle = element as HTMLButtonElement;
    if (!handle.hasPointerCapture(1)) throw new Error("Expected pointer capture");
    handle.releasePointerCapture(1);
  });
  await page.mouse.move(x + 100, y + 100);
  await page.mouse.up();
  await expect(vertical).toHaveAttribute("aria-valuenow", "112");

  const resizedBox = await vertical.boundingBox();
  if (!resizedBox) throw new Error("Vertical split handle is not visible after capture loss");
  await page.mouse.move(resizedBox.x + resizedBox.width / 2, resizedBox.y + resizedBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    resizedBox.x + resizedBox.width / 2,
    resizedBox.y + resizedBox.height / 2 + 24,
  );
  await page.mouse.up();
  await expect(vertical).toHaveAttribute("aria-valuenow", "136");
});

test("draws every handle at the shared thickness, whatever an app stylesheet says", async ({
  page,
}) => {
  await gotoPage(page, "split-resize");
  await page.addStyleTag({
    content: `main .kit-split-resize-handle.kit-split-resize-handle { width: 10px; height: 10px; min-width: 10px; min-height: 10px; }`,
  });

  const horizontal = page.getByRole("separator", { name: "Resize left pane" });
  const vertical = page.getByRole("separator", { name: "Resize top pane" });
  await expect(horizontal).toHaveCSS("width", "1px");
  await expect(vertical).toHaveCSS("height", "1px");
});

test("accepts a grab up to 2px outside the visible line", async ({ page }) => {
  await gotoPage(page, "split-resize");

  const horizontal = page.getByRole("separator", { name: "Resize left pane" });
  const vertical = page.getByRole("separator", { name: "Resize top pane" });
  const hits = (handle: typeof horizontal, axis: "x" | "y") =>
    handle.evaluate((node, axis) => {
      const rect = node.getBoundingClientRect();
      const at = (offset: number) =>
        axis === "x"
          ? document.elementFromPoint(rect.left + offset, rect.top + rect.height / 2)
          : document.elementFromPoint(rect.left + rect.width / 2, rect.top + offset);
      // The line is the pixel at offset 0: -2 and 2 are the second pixel past
      // each side of it, -3 and 3 the third.
      return [-3, -2, 2, 3].map((offset) => at(offset) === node);
    }, axis);
  expect(await hits(horizontal, "x")).toEqual([false, true, true, false]);
  expect(await hits(vertical, "y")).toEqual([false, true, true, false]);

  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy);
    await page.mouse.up();
  };

  const hBox = await horizontal.boundingBox();
  if (!hBox) throw new Error("Horizontal split handle is not visible");
  const hy = hBox.y + hBox.height / 2;
  await drag(hBox.x - 2, hy, 24, 0);
  await expect(horizontal).toHaveAttribute("aria-valuenow", "224");
  await drag(hBox.x + 24 + 2, hy, 24, 0);
  await expect(horizontal).toHaveAttribute("aria-valuenow", "248");

  const vBox = await vertical.boundingBox();
  if (!vBox) throw new Error("Vertical split handle is not visible");
  const vx = vBox.x + vBox.width / 2;
  await drag(vx, vBox.y - 2, 0, 24);
  await expect(vertical).toHaveAttribute("aria-valuenow", "112");
  await drag(vx, vBox.y + 24 + 2, 0, 24);
  await expect(vertical).toHaveAttribute("aria-valuenow", "136");
});

test("draws a 1px resting hairline that widens to a muted 2px hover and 2px accent drag line", async ({
  page,
}) => {
  await gotoPage(page, "split-resize");

  const horizontal = page.getByRole("separator", { name: "Resize left pane" });
  const end = page.getByRole("separator", { name: "Resize right pane" });
  const vertical = page.getByRole("separator", { name: "Resize top pane" });

  const lineStyle = (el: typeof horizontal) =>
    el.evaluate((node) => {
      const host = getComputedStyle(node);
      const before = getComputedStyle(node, "::before");
      const probe = document.createElement("span");
      probe.style.color = "var(--accent-blue)";
      document.body.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      return {
        hostBg: host.backgroundColor,
        width: before.width,
        height: before.height,
        left: before.left,
        top: before.top,
        slot: host.width,
        bg: before.backgroundColor,
        accent,
      };
    });

  // Resting pane handles stay transparent on their 1px box and draw a 1px hairline.
  const hRest = await lineStyle(horizontal);
  expect(hRest.hostBg).toBe("rgba(0, 0, 0, 0)");
  expect(hRest.width).toBe("1px");
  expect(hRest.left).toBe("0px");
  expect(hRest.bg).not.toBe(hRest.accent);
  const endRest = await lineStyle(end);
  expect(parseFloat(endRest.left) + parseFloat(endRest.width)).toBe(parseFloat(endRest.slot));

  const vRest = await lineStyle(vertical);
  expect(vRest.hostBg).toBe("rgba(0, 0, 0, 0)");
  expect(vRest.height).toBe("1px");
  expect(vRest.top).toBe("0px");

  // Disable the background transition so hover and drag checks read settled colors
  // instead of a mid-transition frame.
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--transition-fast", "0s");
  });

  // Hovering widens the line to 2px with a muted tint rather than full --accent-blue.
  const box = await horizontal.boundingBox();
  if (!box) throw new Error("Horizontal split handle is not visible");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(async () => (await lineStyle(horizontal)).width).toBe("2px");
  const hHover = await lineStyle(horizontal);
  expect(hHover.left).toBe("0px");
  expect(hHover.bg).not.toBe(hRest.bg);
  expect(hHover.bg).not.toBe(hHover.accent);

  // Dragging promotes the 2px line to full --accent-blue while keeping the 1px box.
  await page.mouse.down();
  await expect.poll(async () => (await lineStyle(horizontal)).bg).toBe(hHover.accent);
  expect((await lineStyle(horizontal)).width).toBe("2px");
  await expect(horizontal).toHaveCSS("width", "1px");
  await page.mouse.up();
  await end.hover();
  await expect.poll(async () => (await lineStyle(end)).width).toBe("2px");
  const endHover = await lineStyle(end);
  expect(parseFloat(endHover.left) + parseFloat(endHover.width)).toBe(parseFloat(endHover.slot));

  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  const startLine = await lineStyle(horizontal);
  const endLine = await lineStyle(end);
  expect(parseFloat(startLine.left) + parseFloat(startLine.width)).toBe(parseFloat(startLine.slot));
  expect(endLine.left).toBe("0px");
});
