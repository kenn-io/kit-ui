import { expect, test, type Locator } from "@playwright/test";
import { gotoPage, resolvedStyle, setTheme } from "./helpers";

const actionSystemProperties = [
  "height",
  "borderRadius",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "columnGap",
  "paddingInlineStart",
  "paddingInlineEnd",
  "borderColor",
] as const;

async function actionSystemStyle(button: Locator): Promise<Record<string, string>> {
  return button.evaluate((element, properties) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(properties.map((property) => [property, style[property]]));
  }, actionSystemProperties);
}

async function paintedVerticalCenter(button: Locator, selector: string): Promise<number> {
  const rendered = await button.screenshot({ scale: "css" });
  const target = button.locator(selector);
  await target.evaluate((element) => {
    (element as HTMLElement).style.visibility = "hidden";
  });
  const withoutTarget = await button.screenshot({ scale: "css" });
  await target.evaluate((element) => {
    (element as HTMLElement).style.visibility = "";
  });

  return button.page().evaluate(
    async ({ renderedUrl, withoutTargetUrl }) => {
      const decode = async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const renderedImage = await decode(renderedUrl);
      const withoutTargetImage = await decode(withoutTargetUrl);
      const canvas = document.createElement("canvas");
      canvas.width = renderedImage.width;
      canvas.height = renderedImage.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas context is unavailable");

      context.drawImage(renderedImage, 0, 0);
      const renderedPixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(withoutTargetImage, 0, 0);
      const backgroundPixels = context.getImageData(0, 0, canvas.width, canvas.height).data;

      // Midpoint of the painted rows. Weighting by color contrast would pull a
      // multicolor mark toward its darker parts.
      let top = -1;
      let bottom = -1;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          const offset = (y * canvas.width + x) * 4;
          const red = renderedPixels[offset]! - backgroundPixels[offset]!;
          const green = renderedPixels[offset + 1]! - backgroundPixels[offset + 1]!;
          const blue = renderedPixels[offset + 2]! - backgroundPixels[offset + 2]!;
          if (Math.max(Math.abs(red), Math.abs(green), Math.abs(blue)) < 8) continue;
          if (top < 0) top = y;
          bottom = y;
          break;
        }
      }

      if (top < 0) throw new Error(`no painted pixels found for ${selector}`);
      return (top + bottom + 1) / 2;
    },
    {
      renderedUrl: `data:image/png;base64,${rendered.toString("base64")}`,
      withoutTargetUrl: `data:image/png;base64,${withoutTarget.toString("base64")}`,
    },
  );
}

test("provider marks choose official, configured, and neutral sources", async ({ page }) => {
  await gotoPage(page, "provider-brand");

  const google = page.getByRole("img", { name: "Google" });
  await expect(google.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/);
  await expect(google).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  const enterprise = page.getByRole("img", { name: "Enterprise SSO" });
  await expect(enterprise.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/);
  expect(
    await enterprise.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBe(20);

  await expect(page.getByRole("img", { name: "Neutral SSO" }).locator("svg")).toBeVisible();
  await expect(
    page.locator('[data-demo="decorative-provider-mark"] .kit-provider-brand-mark'),
  ).toHaveAttribute("aria-hidden", "true");
});

test("provider buttons keep a coherent Google surface in every state", async ({ page }) => {
  await gotoPage(page, "provider-brand");
  await setTheme(page, { dark: true });

  const enabled = page.getByRole("button", { name: "Continue with Google" });
  const disabled = page.getByRole("button", { name: "Unavailable Google" });
  await expect(enabled).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const restingColor = await enabled.evaluate((element) => getComputedStyle(element).color);
  await enabled.hover();
  await expect(enabled).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(enabled).toHaveCSS("color", restingColor);
  await expect(disabled).toBeDisabled();
  await expect(disabled).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(disabled).toHaveCSS("opacity", "1");

  for (const button of [enabled, disabled]) {
    const mark = button.locator(".kit-provider-brand-mark");
    await expect(mark).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(mark).toHaveCSS("opacity", "1");
  }

  await enabled.click();
  await disabled.click({ force: true });
  await expect(page.locator('[data-demo="provider-activations"]')).toHaveText("1");
});

test("provider buttons use the large kit action geometry and type", async ({ page }) => {
  await gotoPage(page, "button");
  const systemStyle = await actionSystemStyle(
    page.getByRole("button", { name: "Large", exact: true }),
  );

  await gotoPage(page, "provider-brand");
  const provider = page.getByRole("button", { name: "Continue with Google" });
  await expect(provider).toHaveCSS("background-color", "rgb(255, 255, 255)");
  expect(await actionSystemStyle(provider)).toEqual(systemStyle);
});

test("provider button label capitals share the Google mark optical center", async ({ page }) => {
  await gotoPage(page, "provider-brand");
  await page.evaluate(() => document.fonts.ready);

  const provider = page.locator(".kit-provider-button--google").first();
  const markCenter = await paintedVerticalCenter(provider, ".kit-provider-brand-mark");
  // Midpoint between the label's cap height and baseline, relative to the button.
  const labelCenter = await provider.evaluate((button) => {
    const text = button.querySelector<HTMLElement>(".kit-button__label-text");
    const node = text?.firstChild;
    if (!text || !(node instanceof Text)) throw new Error("label text node is missing");
    const context = document.createElement("canvas").getContext("2d");
    if (!context) throw new Error("canvas context is unavailable");
    const style = getComputedStyle(text);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const metrics = context.measureText("H");
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 1);
    const baseline = range.getBoundingClientRect().bottom - metrics.fontBoundingBoxDescent;
    const top = button.getBoundingClientRect().top;
    return baseline - metrics.actualBoundingBoxAscent / 2 - top;
  });

  expect(
    Math.abs(labelCenter - markCenter),
    JSON.stringify({ markCenter, labelCenter }),
  ).toBeLessThan(1);
});

test("configured image failure and public surface variables remain functional", async ({
  page,
}) => {
  await gotoPage(page, "provider-brand");

  const missing = page.getByRole("button", { name: "Continue with SSO" });
  await expect(missing.locator(".kit-provider-brand-mark svg")).toBeVisible();

  const custom = page.getByRole("button", { name: "Styled provider" });
  await expect(custom).toHaveCSS(
    "background-color",
    await resolvedStyle(page, "background-color", "var(--bg-surface)"),
  );
  await expect(custom).toHaveCSS(
    "border-color",
    await resolvedStyle(page, "border-color", "var(--accent-teal)"),
  );
  await expect(custom).toHaveCSS("color", await resolvedStyle(page, "color", "var(--accent-blue)"));

  const customDisabled = page.getByRole("button", { name: "Styled unavailable provider" });
  await expect(customDisabled).toHaveCSS(
    "background-color",
    await resolvedStyle(page, "background-color", "var(--bg-primary)"),
  );
  await expect(customDisabled).toHaveCSS(
    "border-color",
    await resolvedStyle(page, "border-color", "var(--border-muted)"),
  );
  await expect(customDisabled).toHaveCSS(
    "color",
    await resolvedStyle(page, "color", "var(--text-muted)"),
  );
});
