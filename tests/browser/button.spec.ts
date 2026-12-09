import { expect, test, type Locator, type Page } from "@playwright/test";
import { contrastOf, gotoPage, resolvedStyle, setTheme } from "./helpers";

test("focusable disabled buttons match native disabled colors in forced colors", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoPage(page, "button");
  const demo = page.locator('[data-demo="focusable-disabled"]');
  for (const [action, native] of [
    ["Continue", "Solid disabled"],
    ["Outline action", "Outline disabled"],
    ["Soft action", "Soft disabled"],
  ]) {
    const button = demo.getByRole("button", { name: action });
    const comparison = demo.getByRole("button", { name: native });
    for (const property of ["color", "border-color"]) {
      expect(
        await button.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property),
      ).toBe(
        await comparison.evaluate(
          (el, prop) => getComputedStyle(el).getPropertyValue(prop),
          property,
        ),
      );
    }
  }
});

test("a focusable disabled button exposes its reason and blocks activation", async ({ page }) => {
  await gotoPage(page, "button");
  const demo = page.locator('[data-demo="focusable-disabled"]');
  const toggle = demo.getByRole("switch", { name: "Unavailable" });
  const button = demo.getByRole("button", { name: "Continue" });
  const output = demo.locator("output").first();
  await demo.evaluate((element) => {
    element.setAttribute("data-native-clicks", "0");
    element.addEventListener("click", (event) => {
      if ((event.target as HTMLElement).closest("button")?.textContent?.trim() !== "Continue")
        return;
      element.setAttribute(
        "data-native-clicks",
        String(Number(element.getAttribute("data-native-clicks")) + 1),
      );
    });
  });
  await toggle.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveAccessibleDescription("Unavailable: Choose an option first.");
  await button.click({ force: true });
  await button.press("Enter");
  await button.press("Space");
  await demo.getByRole("textbox", { name: "Option" }).press("Enter");
  await expect(output).toHaveText("0");
  await expect(demo).toHaveAttribute("data-native-clicks", "0");
  await page.getByRole("switch", { name: "All busy" }).check();
  await button.click({ force: true });
  await button.press("Enter");
  await button.press("Space");
  await expect(demo).toHaveAttribute("data-native-clicks", "3");
  await page.getByRole("switch", { name: "All busy" }).uncheck();
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await toggle.uncheck();
  await expect(button).not.toHaveAttribute("aria-disabled", "true");
  await button.click();
  await expect(output).toHaveText("1");
  await expect(demo).toHaveAttribute("data-native-clicks", "4");
});

test("kit-control-states preserves native structural controls and shared interaction states", async ({
  page,
}) => {
  await gotoPage(page, "button");

  const button = page.getByRole("menuitemcheckbox", { name: "Move to project" });
  await expect(button).toHaveAttribute("aria-checked", "false");
  await expect(button).toHaveAttribute("aria-busy", "false");
  await expect(button).toHaveAttribute("data-structural-control", "move-project");

  await button.focus();
  const styles = await button.evaluate((element) => ({
    outlineStyle: getComputedStyle(element).outlineStyle,
    backgroundColor: getComputedStyle(element).backgroundColor,
    borderWidth: getComputedStyle(element).borderTopWidth,
    paddingTop: getComputedStyle(element).paddingTop,
    width: element.getBoundingClientRect().width,
  }));
  expect(styles).toMatchObject({
    outlineStyle: "solid",
    backgroundColor: "rgba(0, 0, 0, 0)",
    borderWidth: "0px",
  });
  expect(parseFloat(styles.paddingTop)).toBeGreaterThan(0);
  expect(styles.width).toBeGreaterThan(200);

  await button.click();
  await expect(button).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("control-states-element-status")).toHaveText("bound");

  const demo = page.locator('[data-demo="focusable-disabled"]');
  for (const [actionName, comparisonName] of [
    ["Continue", "Solid disabled"],
    ["Outline action", "Outline disabled"],
    ["Soft action", "Soft disabled"],
  ]) {
    const action = demo.getByRole("button", { name: actionName });
    const comparison = demo.getByRole("button", { name: comparisonName });
    for (const property of ["color", "background-color", "border-color", "opacity"]) {
      expect(
        await action.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property),
      ).toBe(
        await comparison.evaluate(
          (el, prop) => getComputedStyle(el).getPropertyValue(prop),
          property,
        ),
      );
    }
  }

  const disabled = page.getByRole("button", { name: "Disabled", exact: true });
  await expect(disabled).toHaveCSS("cursor", "not-allowed");
  expect(
    Number(await disabled.evaluate((element) => getComputedStyle(element).opacity)),
  ).toBeLessThan(1);
});

test("renders the centering approaches at one compact height", async ({ page }) => {
  await gotoPage(page, "button");

  const approaches = page.locator('[data-demo="button-centering-lab"] [data-centering-approach]');
  await expect(approaches).toHaveCount(12);

  const heights = await approaches
    .locator(".kit-button")
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
  expect(new Set(heights)).toEqual(new Set([24]));
});

test("large buttons share the form control height", async ({ page }) => {
  await gotoPage(page, "button");

  const mediumHeight = await page
    .getByRole("button", { name: "Medium", exact: true })
    .evaluate((element) => element.getBoundingClientRect().height);
  const largeHeight = await page
    .getByRole("button", { name: "Large", exact: true })
    .evaluate((element) => element.getBoundingClientRect().height);

  await gotoPage(page, "form-field");
  const formHeight = await page
    .getByLabel("Work email")
    .locator("xpath=..")
    .evaluate((element) => element.getBoundingClientRect().height);

  expect(largeHeight).toBe(formHeight);
  expect(largeHeight).toBeGreaterThan(mediumHeight);
  expect(largeHeight).toBeLessThan(40);
});

test("large controls keep shared metrics through inherited line-height resets", async ({
  page,
}) => {
  await gotoPage(page, "button");
  await page.locator("html").evaluate((element) => {
    element.style.fontSize = "200%";
  });

  const largeGeometry = await page
    .getByRole("button", { name: "Large", exact: true })
    .evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      lineHeight: getComputedStyle(element).lineHeight,
    }));

  await gotoPage(page, "form-field");
  await page.locator("html").evaluate((element) => {
    element.style.fontSize = "200%";
  });
  await page.addStyleTag({
    content: `
      body { line-height: 1.5; }
      input { line-height: inherit; }
    `,
  });

  const input = page.getByLabel("Work email");
  const inputGeometry = await input.evaluate((element) => ({
    formHeight: element.parentElement?.getBoundingClientRect().height,
    lineHeight: getComputedStyle(element).lineHeight,
    contentFits: element.scrollHeight <= element.clientHeight,
  }));

  expect(inputGeometry.formHeight).toBe(largeGeometry.height);
  expect(inputGeometry.formHeight).toBeGreaterThan(36);
  expect(inputGeometry.lineHeight).toBe(largeGeometry.lineHeight);
  expect(inputGeometry.contentFits).toBe(true);
});

for (const [name, selector, wrapper, text] of [
  [
    "a label",
    '[data-demo="button-glyph-safety"] .kit-button >> nth=1',
    ".kit-button__label",
    ".kit-button__label-text",
  ],
  [
    "children text",
    '[data-baseline-size="md"] .kit-button >> nth=1',
    ".kit-button__children",
    ".kit-button__children-text",
  ],
] as const) {
  test(`renders an ellipsis when ${name} is constrained`, async ({ page }) => {
    await gotoPage(page, "button");

    const source = page.locator(selector);
    await source.evaluate(
      (element, [wrapperSelector, textSelector]) => {
        const probe = element.cloneNode(true) as HTMLButtonElement;
        probe.dataset["ellipsisProbe"] = "true";
        probe.style.position = "fixed";
        probe.style.left = "300px";
        probe.style.top = "100px";
        const label = probe.querySelector<HTMLElement>(wrapperSelector);
        const text = probe.querySelector<HTMLElement>(textSelector);
        if (!label || !text) throw new Error("probe label is missing");
        label.style.maxWidth = "52px";
        text.textContent = "Merge workflow request";
        document.body.append(probe);
      },
      [wrapper, text] as const,
    );

    const probe = page.locator("[data-ellipsis-probe]");
    const clippingLayer = probe.locator(text);
    await expect(clippingLayer).toHaveCount(1);
    expect(
      await clippingLayer.evaluate((element) => element.scrollWidth > element.clientWidth),
    ).toBe(true);

    const ellipsis = await probe.screenshot({ scale: "css" });
    await clippingLayer.evaluate((element) => {
      element.style.textOverflow = "clip";
    });
    const hardClip = await probe.screenshot({ scale: "css" });
    expect(ellipsis.equals(hardClip)).toBe(false);
  });
}

test("label, shortLabel, and plain-text children share one baseline", async ({ page }) => {
  await gotoPage(page, "button");
  const demo = page.locator('[data-demo="button-baseline"]');
  const rows = demo.locator("[data-baseline-size]");
  await expect(rows).toHaveCount(3);

  // Top of the "M" in "Merge" relative to its button, for every button in a row.
  const measure = () =>
    rows.evaluateAll((elements) =>
      elements.map((row) => ({
        size: row.getAttribute("data-baseline-size"),
        tops: [...row.querySelectorAll<HTMLElement>(".kit-button")].map((button) => {
          const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node as Text;
            const index = text.data.indexOf("Merge");
            if (index < 0 || !text.parentElement?.checkVisibility()) continue;
            const range = document.createRange();
            range.setStart(text, index);
            range.setEnd(text, index + 1);
            return range.getBoundingClientRect().top - button.getBoundingClientRect().top;
          }
          throw new Error("button text is missing");
        }),
      })),
    );

  for (const theme of [
    "default",
    "control-room",
    "terminal",
    "zine",
    "pebble",
    "gallery",
    "arctic",
    "ember",
    "graphite",
    "quiet",
  ] as const) {
    await page.evaluate((themeName) => {
      if (themeName === "default") delete document.documentElement.dataset["kitTheme"];
      else document.documentElement.dataset["kitTheme"] = themeName;
    }, theme);
    await page.evaluate(() => document.fonts.ready);
    for (const busy of [false, true]) {
      await page.getByRole("switch", { name: "All busy" }).setChecked(busy);
      for (const phase of [0, 0.5]) {
        await demo.evaluate((element, top) => {
          element.style.position = "relative";
          element.style.top = `${top}px`;
        }, phase);
        for (const { size, tops } of await measure()) {
          expect(tops).toHaveLength(4);
          const spread = Math.max(...tops) - Math.min(...tops);
          expect(spread, JSON.stringify({ theme, busy, phase, size, tops })).toBeLessThan(0.1);
        }
      }
    }
  }
});

test("plain-text children take the label's rounded-end insets", async ({ page }) => {
  await gotoPage(page, "button");
  await page
    .locator(".kit-button")
    .first()
    .evaluate((element) => {
      const host = document.createElement("div");
      host.dataset["insetProbe"] = "true";
      host.style.cssText = "position: fixed; left: 20px; top: 100px; --kit-control-radius: 999px";
      for (const button of document.querySelectorAll('[data-baseline-size="md"] .kit-button')) {
        host.append(button.cloneNode(true));
      }
      document.body.append(host);
    });
  const insets = await page.locator("[data-inset-probe] .kit-button").evaluateAll((buttons) =>
    buttons.slice(0, 2).map((button) => {
      const text = button.querySelector<HTMLElement>(
        ".kit-button__label-text, .kit-button__children-text",
      );
      if (!text) throw new Error("button text is missing");
      const outer = button.getBoundingClientRect();
      const inner = text.getBoundingClientRect();
      return { start: inner.left - outer.left, end: outer.right - inner.right };
    }),
  );
  const [label, children] = insets;
  expect(label!.start).toBeGreaterThan(16);
  expect(children!.start).toBeCloseTo(label!.start, 1);
  expect(children!.end).toBeCloseTo(label!.end, 1);
});

test("element children keep their own layout and all render", async ({ page }) => {
  await gotoPage(page, "button");
  const demo = page.locator('[data-demo="button-element-children"]');

  // Both wrappers drop out of layout, so each child lays out as a flex item
  // of the button, as when children rendered directly.
  const wrappers = await demo
    .locator(".kit-button__children, .kit-button__children-text")
    .evaluateAll((elements) => elements.map((element) => getComputedStyle(element).display));
  expect(wrappers).toHaveLength(4);
  expect(new Set(wrappers)).toEqual(new Set(["contents"]));

  const iconText = demo.locator(".element-children__icon-text");
  const icon = await iconText.evaluate((button) => {
    const svg = button.querySelector("svg");
    if (!svg) throw new Error("icon is missing");
    const outer = button.getBoundingClientRect();
    const inner = svg.getBoundingClientRect();
    return {
      width: inner.width,
      centerOffset: inner.top + inner.height / 2 - (outer.top + outer.height / 2),
    };
  });
  expect(icon.width).toBe(14);
  expect(Math.abs(icon.centerOffset)).toBeLessThan(0.5);
  await expect(iconText).toContainText("Merge request");

  // The stacked content keeps both lines, and the button grows to hold them.
  const stack = await demo.locator(".element-children__stack").evaluate((button) => {
    const lines = button.querySelector<HTMLElement>(".element-children__lines");
    const second = lines?.lastElementChild;
    if (!lines || !second) throw new Error("stack is missing");
    const outer = button.getBoundingClientRect();
    const inner = lines.getBoundingClientRect();
    return {
      buttonHeight: outer.height,
      linesHeight: inner.height,
      secondHeight: second.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(button).fontSize) * 1.1,
      contained:
        inner.top >= outer.top &&
        inner.bottom <= outer.bottom &&
        inner.left >= outer.left &&
        inner.right <= outer.right,
    };
  });
  // The second line wraps, as children wrap on the button's own white-space.
  expect(stack.secondHeight).toBeGreaterThan(stack.lineHeight * 1.5);
  expect(stack.buttonHeight).toBeGreaterThan(stack.linesHeight);
  expect(stack.contained).toBe(true);

  // A label and extra children both render.
  const extra = demo.locator(".element-children__label-extra");
  await expect(extra.locator(".kit-button__label")).toHaveText("Save");
  const meter = await extra
    .locator(".element-children__meter")
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(meter).toBe(32);
});

test("children that render nothing add no gap beside a label", async ({ page }) => {
  await gotoPage(page, "button");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/ButtonFalseConditionals.svelte"),
    ]);
    const host = document.createElement("div");
    host.dataset["falseConditionals"] = "true";
    document.body.append(host);
    mountReactive(Fixture, host, {});
  });
  const widths = await page
    .locator("[data-false-conditionals] [data-beside-label] .kit-button")
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().width));
  expect(widths).toHaveLength(2);
  // Without a label wrapper beside them, empty children match main, whose
  // insets differ from a label-only button by under a pixel.
  expect(Math.abs(widths[1]! - widths[0]!)).toBeLessThan(1);

  // Beside a trailing icon or text, empty children add no gap or inset.
  const trailing = await page
    .locator("[data-false-conditionals] [data-beside-trailing] .kit-button")
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().width));
  expect(trailing).toHaveLength(4);
  expect(trailing[1]).toBe(trailing[0]);
  expect(trailing[3]).toBe(trailing[2]);
});

test.describe("button glyph safety", () => {
  async function measureGlyph(page: Page, button: Locator, glyph: "o" | "g") {
    const geometry = await button.evaluate((element, targetGlyph) => {
      const text = element.querySelector<HTMLElement>(".kit-button__label-text");
      const node = text?.firstChild;
      if (!text || !(node instanceof Text)) throw new Error("button text node is missing");
      const index = node.data.indexOf(targetGlyph);
      if (index < 0) throw new Error(`glyph ${targetGlyph} is missing`);
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const buttonRect = element.getBoundingClientRect();
      const glyphRect = range.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        buttonHeight: buttonRect.height,
        buttonTopFraction: buttonRect.top - Math.floor(buttonRect.top),
        glyphLeft: glyphRect.left - buttonRect.left,
        glyphRight: glyphRect.right - buttonRect.left,
        borderTop: parseFloat(style.borderTopWidth),
        borderBottom: parseFloat(style.borderBottomWidth),
      };
    }, glyph);

    const screenshot = await button.screenshot({ scale: "css" });
    await button.locator(".kit-button__label-text").evaluate((text) => {
      text.style.visibility = "hidden";
    });
    const backgroundScreenshot = await button.screenshot({ scale: "css" });
    await button.locator(".kit-button__label-text").evaluate((text) => {
      text.style.visibility = "";
    });

    return page.evaluate(
      async ({ dataUrl, backgroundDataUrl, ...bounds }) => {
        const decode = async (url: string) => {
          const image = new Image();
          image.src = url;
          await image.decode();
          return image;
        };
        const image = await decode(dataUrl);
        const backgroundImage = await decode(backgroundDataUrl);
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("canvas context is unavailable");
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, image.width, image.height).data;
        context.clearRect(0, 0, image.width, image.height);
        context.drawImage(backgroundImage, 0, 0);
        const backgroundPixels = context.getImageData(0, 0, image.width, image.height).data;
        const pixel = (source: Uint8ClampedArray, x: number, y: number) => {
          const offset = (y * image.width + x) * 4;
          return [source[offset]!, source[offset + 1]!, source[offset + 2]!] as const;
        };
        const startX = Math.max(1, Math.floor(bounds.glyphLeft));
        const endX = Math.min(image.width - 2, Math.ceil(bounds.glyphRight));
        const startY = Math.ceil(bounds.borderTop);
        const endY = image.height - Math.ceil(bounds.borderBottom) - 1;
        const rowMax: number[] = [];
        const rowWeight: number[] = [];

        for (let y = startY; y <= endY; y += 1) {
          let maximum = 0;
          let weight = 0;
          for (let x = startX; x <= endX; x += 1) {
            const color = pixel(pixels, x, y);
            const background = pixel(backgroundPixels, x, y);
            const red = color[0] - background[0];
            const green = color[1] - background[1];
            const blue = color[2] - background[2];
            maximum = Math.max(maximum, Math.abs(red), Math.abs(green), Math.abs(blue));
            weight += Math.sqrt(red * red + green * green + blue * blue);
          }
          rowMax[y] = maximum;
          rowWeight[y] = weight;
        }

        const buttonCenter = bounds.buttonTopFraction + bounds.buttonHeight / 2;
        let seed = Math.floor(buttonCenter);
        while ((rowMax[seed] ?? 0) < 8 && seed > startY) seed -= 1;
        if ((rowMax[seed] ?? 0) < 8) throw new Error("painted glyph component not found");
        let top = seed;
        let bottom = seed;
        while ((rowMax[top - 1] ?? 0) >= 8) top -= 1;
        while ((rowMax[bottom + 1] ?? 0) >= 8) bottom += 1;

        let componentWeight = 0;
        let weightedPosition = 0;
        for (let row = top; row <= bottom; row += 1) {
          const weight = rowWeight[row] ?? 0;
          componentWeight += weight;
          weightedPosition += (row + 0.5) * weight;
        }

        return {
          height: bounds.buttonHeight,
          opticalOffset: weightedPosition / componentWeight - buttonCenter,
          paintWeight: rowWeight.reduce((sum, weight) => sum + (weight ?? 0), 0),
        };
      },
      {
        dataUrl: `data:image/png;base64,${screenshot.toString("base64")}`,
        backgroundDataUrl: `data:image/png;base64,${backgroundScreenshot.toString("base64")}`,
        ...geometry,
      },
    );
  }

  // Each theme takes 12 screenshots. Keep their work in separate tests so the
  // full theme matrix cannot exhaust one test's timeout on a busy CI runner.
  for (const theme of [
    "default",
    "control-room",
    "terminal",
    "zine",
    "pebble",
    "gallery",
    "arctic",
    "ember",
    "graphite",
    "quiet",
  ] as const) {
    test(`centers lowercase ink and keeps descenders inside clipped labels in ${theme}`, async ({
      page,
    }) => {
      await gotoPage(page, "button");
      const glyphSafetyButtons = page.locator('[data-demo="button-glyph-safety"] .kit-button');
      if (theme === "default") {
        await page.evaluate(() => document.fonts.ready);
        await expect(glyphSafetyButtons).toHaveCount(7);
        await expect(glyphSafetyButtons.locator(".kit-button__label-text")).toHaveCount(7);
        expect(
          await glyphSafetyButtons.evaluateAll((buttons) =>
            buttons.map((button) => button.getBoundingClientRect().height),
          ),
        ).toEqual([24, 24, 24, 24, 28, 28, 28]);
      }

      const infoSoft = page.locator(".button-matrix .kit-button", { hasText: "info soft" });
      const merge = glyphSafetyButtons.nth(1);

      await page.evaluate((themeName) => {
        if (themeName === "default") delete document.documentElement.dataset["kitTheme"];
        else document.documentElement.dataset["kitTheme"] = themeName;
      }, theme);
      await page.evaluate(() => document.fonts.ready);

      for (const phase of [0, 0.5]) {
        const lowercaseProbe = await infoSoft.evaluate((source, top) => {
          document.querySelector('[data-production-button-probe="lowercase"]')?.remove();
          const button = source.cloneNode(true) as HTMLButtonElement;
          button.dataset["productionButtonProbe"] = "lowercase";
          button.style.position = "fixed";
          button.style.left = "300px";
          button.style.top = `${top}px`;
          button.style.zIndex = "99999";
          document.body.append(button);
          return button.dataset["productionButtonProbe"];
        }, 100 + phase);
        const lowercaseButton = page.locator(`[data-production-button-probe="${lowercaseProbe}"]`);
        const lowercase = await measureGlyph(page, lowercaseButton, "o");
        expect(lowercase.height).toBe(24);

        const mergeProbe = await merge.evaluate((source, top) => {
          document.querySelector('[data-production-button-probe="descender"]')?.remove();
          const button = source.cloneNode(true) as HTMLButtonElement;
          button.dataset["productionButtonProbe"] = "descender";
          button.style.position = "fixed";
          button.style.left = "500px";
          button.style.top = `${top}px`;
          button.style.zIndex = "99999";
          document.body.append(button);
          return button.dataset["productionButtonProbe"];
        }, 100 + phase);
        const mergeButton = page.locator(`[data-production-button-probe="${mergeProbe}"]`);
        const label = mergeButton.locator(".kit-button__label");
        await label.evaluate((element) => {
          element.style.overflow = "hidden";
        });
        const clipped = await measureGlyph(page, mergeButton, "g");
        await label.evaluate((element) => {
          element.style.overflow = "visible";
        });
        const visible = await measureGlyph(page, mergeButton, "g");
        const clippedPaintLoss = Math.max(
          0,
          (visible.paintWeight - clipped.paintWeight) / visible.paintWeight,
        );
        expect(clippedPaintLoss).toBeLessThan(0.001);
        // Raster weights vary by font engine; a whole-pixel drift is a layout regression.
        expect(
          Math.abs(lowercase.opticalOffset),
          JSON.stringify({ theme, phase, lowercase, clippedPaintLoss }),
        ).toBeLessThan(1);
      }

      await page
        .locator("[data-production-button-probe]")
        .evaluateAll((probes) => probes.forEach((probe) => probe.remove()));
    });
  }
});

test("busy buttons keep their box, colors, and neighbors in place", async ({ page }) => {
  await gotoPage(page, "button");

  const demo = page.locator('[data-demo="button-busy"]');
  // The busy-and-disabled button changes its colors on purpose; it has its
  // own test below.
  const buttons = demo.locator(":not([data-busy-disabled]) > .kit-button");
  await expect(buttons).toHaveCount(28);
  const snapshot = () =>
    buttons.evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          box: [rect.x, rect.y, rect.width, rect.height],
          opacity: style.opacity,
          background: style.backgroundColor,
          border: style.borderTopColor,
        };
      }),
    );

  const resting = await snapshot();
  await page.getByRole("switch", { name: "All busy" }).check();
  await expect(buttons.and(page.locator('[aria-busy="true"]'))).toHaveCount(21);
  expect(await snapshot()).toEqual(resting);

  const spinners = await demo.locator('.kit-button[aria-busy="true"]').evaluateAll((elements) =>
    elements.map((element) => {
      const button = element.getBoundingClientRect();
      const spinnerElement = element.querySelector<HTMLElement>(".kit-spinner")!;
      // The rotating box's bounding rect grows mid-turn; its center does not.
      const spinner = spinnerElement.getBoundingClientRect();
      return {
        dx: Math.abs(spinner.x + spinner.width / 2 - (button.x + button.width / 2)),
        dy: Math.abs(spinner.y + spinner.height / 2 - (button.y + button.height / 2)),
        size: spinnerElement.offsetWidth,
      };
    }),
  );
  for (const spinner of spinners) {
    expect(spinner.dx).toBeLessThanOrEqual(0.5);
    expect(spinner.dy).toBeLessThanOrEqual(0.5);
  }
  // 15 default-size tone buttons, the sm / md / lg size row, the three
  // shapes, then the busy-and-disabled button.
  expect(spinners.map((spinner) => spinner.size)).toEqual([
    ...Array<number>(15).fill(12),
    10,
    12,
    16,
    12,
    12,
    12,
    12,
  ]);

  await page.getByRole("switch", { name: "All busy" }).uncheck();
  await expect(demo.locator('.kit-button[aria-busy="true"]')).toHaveCount(0);
  expect(await snapshot()).toEqual(resting);
});

test("a busy button dims its label and icons under a full-strength spinner", async ({ page }) => {
  await gotoPage(page, "button");

  const demo = page.locator('[data-demo="button-busy"]');
  await page.getByRole("switch", { name: "All busy" }).check();
  const busy = demo.locator('.kit-button[aria-busy="true"]');
  await expect(busy).toHaveCount(22);

  const seen = await busy.evaluateAll((elements) =>
    elements.map((element) => ({
      name: element.getAttribute("aria-label"),
      // Opacity of every child element but the spinner's wrapper. Children
      // of a wrapper that drops out of layout count as the button's own.
      content: (function boxes(parent: Element): Element[] {
        return [...parent.children].flatMap((child) =>
          getComputedStyle(child).display === "contents" ? boxes(child) : [child],
        );
      })(element)
        .filter((child) => !child.querySelector(".kit-spinner"))
        .map((child) => getComputedStyle(child).opacity),
      // Bare text nodes, such as a trailing arrow, paint with this fill.
      textFill: getComputedStyle(element).webkitTextFillColor,
      // Label text already sits in a dimmed child; its own fill stays solid.
      labelFill: [...element.querySelectorAll(".kit-button__label-text")].map(
        (text) => getComputedStyle(text).webkitTextFillColor,
      ),
      spinner: getComputedStyle(element.querySelector(".kit-spinner")!.parentElement!).opacity,
    })),
  );
  for (const button of seen) {
    const about = JSON.stringify(button);
    expect(button.content.length, about).toBeGreaterThan(0);
    expect(new Set(button.content), about).toEqual(new Set(["0.35"]));
    expect(button.textFill, about).toMatch(/ \/ 0\.35\)$/);
    for (const fill of button.labelFill) expect(fill, about).not.toMatch(/ \/ 0?\.\d+\)$/);
    expect(button.spinner, about).toBe("1");
  }
});

test("the busy spinner stays centered whatever the button's display and padding", async ({
  page,
}) => {
  await gotoPage(page, "button");
  await page.getByRole("switch", { name: "All busy" }).check();
  const button = page.locator("[data-busy-shapes] .kit-button").nth(2);
  await expect(button).toHaveAttribute("aria-busy", "true");

  // An app rule can turn the button into a block or move its padding; the
  // spinner must not fall back to wherever the label's line box puts it.
  for (const style of [
    "display: block",
    "display: inline-block",
    "display: grid",
    "align-items: baseline",
    "padding-block: 2px 12px",
    "line-height: 3",
  ]) {
    const offset = await button.evaluate((element, css) => {
      element.setAttribute("style", css);
      const box = element.getBoundingClientRect();
      const spinner = element.querySelector(".kit-spinner")!.getBoundingClientRect();
      return {
        dx: Math.abs(spinner.x + spinner.width / 2 - (box.x + box.width / 2)),
        dy: Math.abs(spinner.y + spinner.height / 2 - (box.y + box.height / 2)),
      };
    }, style);
    expect(offset.dx, style).toBeLessThanOrEqual(0.5);
    expect(offset.dy, style).toBeLessThanOrEqual(0.5);
  }
});

test("the busy spinner keeps a distinct arc in forced-colors mode", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoPage(page, "button");
  await page.getByRole("switch", { name: "All busy" }).check();

  const rings = await page
    .locator('[data-demo="button-busy"] .kit-button[aria-busy="true"] .kit-spinner')
    .evaluateAll((spinners) =>
      spinners.map((spinner) => {
        const style = getComputedStyle(spinner);
        return { arc: style.borderTopColor, track: style.borderRightColor };
      }),
    );
  expect(rings.length).toBeGreaterThan(0);
  // A ring drawn in one color does not visibly turn.
  for (const ring of rings) expect(ring.arc, JSON.stringify(ring)).not.toBe(ring.track);
});

test("a busy button that is also disabled renders as busy, then as disabled", async ({ page }) => {
  await gotoPage(page, "button");
  const publish = page.locator("[data-busy-disabled] .kit-button");
  const resting = page.locator('[data-busy-tone="info"] .kit-button').nth(2);
  const allBusy = page.getByRole("switch", { name: "All busy" });

  await expect(publish).toBeDisabled();
  await allBusy.check();
  await expect(publish).toHaveAttribute("aria-busy", "true");
  await expect(publish).toHaveAttribute("aria-disabled", "true");
  await expect(publish).toHaveAccessibleName("Publish");

  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const look = (element: Element) => {
      const style = getComputedStyle(element);
      return {
        disabled: element.matches(":disabled"),
        opacity: style.opacity,
        background: style.backgroundColor,
        color: style.color,
        spinner: getComputedStyle(element.querySelector(".kit-spinner")!).borderTopColor,
      };
    };
    const seen = await publish.evaluate(look);
    const solidInfo = await resting.evaluate(look);
    // The resting solid info look, not the faint disabled one.
    expect(seen, dark ? "dark" : "light").toEqual(solidInfo);
    expect(seen.spinner).toBe(seen.color);
  }

  await allBusy.uncheck();
  await expect(publish).not.toHaveAttribute("aria-busy", "true");
  await expect(publish).toBeDisabled();
});

test("a busy button ignores activation but keeps focus", async ({ page }) => {
  await gotoPage(page, "button");

  const button = page.locator('[data-busy-tone="success"] .kit-button').nth(1);
  const runs = page.getByTestId("busy-runs");

  await button.click();
  await expect(runs).toHaveText("Tasks started: 1");
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toBeFocused();

  // force: Playwright waits for aria-disabled controls to become enabled.
  await button.click({ force: true });
  await button.press("Enter");
  await button.press("Space");
  await expect(button).toBeFocused();
  await expect(runs).toHaveText("Tasks started: 1");

  // The demo task ends after two seconds; the button then activates again.
  await expect(button).not.toHaveAttribute("aria-busy", "true", { timeout: 4000 });
  await expect(button).not.toHaveAttribute("aria-disabled", "true");
  await button.click();
  await expect(runs).toHaveText("Tasks started: 2");
});

test("a busy button is named by busyLabel, falling back to its label", async ({ page }) => {
  await gotoPage(page, "button");

  const refresh = page.locator('[data-busy-tone="neutral"] .kit-button').first();
  const save = page.locator('[data-busy-tone="info"] .kit-button').first();
  await expect(refresh).toHaveAccessibleName("Refresh");

  await page.getByRole("switch", { name: "All busy" }).check();
  await expect(refresh).toHaveAccessibleName("Refreshing");
  await expect(save).toHaveAccessibleName("Save changes");
  await expect(page.locator("[data-busy-shapes] .kit-button").first()).toHaveAccessibleName(
    "Merge",
  );
});

test("a disabled solid button keeps a faint tone fill and a readable label", async ({ page }) => {
  await gotoPage(page, "button");
  const enabled = page.getByRole("button", { name: "Save", exact: true }).last();
  const disabled = page.getByRole("button", { name: "Save draft" });

  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    // The theme switch starts color transitions; read the settled styles.
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const surface = await resolvedStyle(page, "background-color", "var(--bg-surface)");
    const style = await disabled.evaluate((el) => ({
      opacity: getComputedStyle(el).opacity,
      background: getComputedStyle(el).backgroundColor,
    }));
    const enabledBackground = await enabled.evaluate((el) => getComputedStyle(el).backgroundColor);

    // Full opacity: no half-faded accent block.
    expect(style.opacity).toBe("1");
    // A faint fill of its own: neither the surface nor the enabled accent.
    expect(style.background).not.toBe(surface);
    expect(style.background).not.toBe(enabledBackground);
    // The label stays legible on the fill, unlike the old half-opacity look.
    expect(await contrastOf(disabled)).toBeGreaterThan(2);
    // But it reads as disabled: well below the enabled button's contrast.
    expect(await contrastOf(disabled)).toBeLessThan(await contrastOf(enabled));
  }
});
