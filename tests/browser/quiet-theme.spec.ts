import { expect, test, type Locator, type Page } from "@playwright/test";
import { contrastOf, gotoPage, resolvedStyle, setTheme, useTheme } from "./helpers.js";

// The workspace family (quiet, slate, manila, evergreen, default, stone) drops uppercase
// label styling through the --label-transform token; the default Workbench
// pair must keep it. Every palette in the family keeps the same promises.
const WORKSPACE_THEMES = ["quiet", "slate", "manila", "evergreen", "default", "stone"];

for (const [theme, dark, primary, surface, accent] of [
  ["quiet", true, "rgb(21, 22, 24)", "rgb(28, 29, 32)", "rgb(77, 156, 255)"],
  ["default", false, "rgb(240, 240, 238)", "rgb(250, 250, 248)", "rgb(46, 92, 99)"],
  ["default", true, "rgb(12, 13, 16)", "rgb(20, 21, 26)", "rgb(142, 192, 197)"],
  ["stone", false, "rgb(238, 239, 241)", "rgb(251, 251, 252)", "rgb(43, 90, 98)"],
  ["stone", true, "rgb(28, 30, 34)", "rgb(37, 40, 45)", "rgb(157, 202, 205)"],
] as const) {
  test(`${theme} palette in ${dark ? "dark" : "light"} mode`, async ({ page }) => {
    await gotoPage(page, "chip");
    await useTheme(page, theme);
    await setTheme(page, { dark });
    expect(await resolvedStyle(page, "background-color", "var(--bg-primary)")).toBe(primary);
    expect(await resolvedStyle(page, "background-color", "var(--bg-surface)")).toBe(surface);
    expect(await resolvedStyle(page, "color", "var(--accent-blue)")).toBe(accent);
  });
}

for (const theme of ["default", "stone"]) {
  test(`${theme} dark info states use a distinct info accent`, async ({ page }) => {
    await gotoPage(page, "themes");
    await useTheme(page, theme);
    await setTheme(page, { dark: true });
    const accent = await resolvedStyle(page, "border-top-color", "var(--accent-info)");
    expect(accent).toBe("rgb(130, 180, 255)");
    expect(accent).not.toBe(await resolvedStyle(page, "border-top-color", "var(--accent-blue)"));
    await expect(page.locator(".kit-spinner").first()).toHaveCSS("border-top-color", accent);
    const ink = await resolvedStyle(
      page,
      "color",
      "color-mix(in srgb, var(--accent-info) 72%, var(--text-primary))",
    );
    await expect(page.getByRole("button", { name: "Review", exact: true })).toHaveCSS("color", ink);
    await expect(page.locator('.tone-band[data-kit-tone="info"]')).toHaveCSS("color", ink);
    const chipInk = await resolvedStyle(
      page,
      "color",
      "color-mix(in srgb, var(--accent-info) 65%, var(--text-primary))",
    );
    await expect(page.locator(".kit-chip--tone-info")).toHaveCSS("color", chipInk);
    const workspaceInk = await resolvedStyle(
      page,
      "color",
      "color-mix(in srgb, var(--accent-teal) 65%, var(--text-primary))",
    );
    expect(workspaceInk).not.toBe(chipInk);
    await expect(page.locator(".kit-chip--tone-workspace")).toHaveCSS("color", workspaceInk);
    for (const selector of [
      ".kit-button--soft.kit-button--info",
      ".kit-chip--tone-info",
      ".kit-chip--tone-workspace",
      ".tone-band[data-kit-tone=info]",
    ]) {
      expect(await contrastOf(page.locator(selector).first()), selector).toBeGreaterThanOrEqual(
        4.5,
      );
    }
    await setTheme(page, { dark: true, highContrast: true });
    await expect(page.locator(".kit-spinner").first()).toHaveCSS(
      "border-top-color",
      "rgb(138, 184, 255)",
    );
  });
}

test("info accents reach component labels, marks, and controls", async ({ page }) => {
  await gotoPage(page, "card");
  await page.evaluate(async () => {
    const [{ mount }, { default: Card }, { default: MetricCard }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Card.svelte"),
      import("/src/lib/components/MetricCard.svelte"),
    ]);
    mount(Card, { target: document.body, props: { eyebrow: "Info", eyebrowTone: "info" } });
    mount(MetricCard, {
      target: document.body,
      props: { label: "Info", value: "1", tone: "info" },
    });
  });
  await useTheme(page, "default");
  await setTheme(page, { dark: true });
  const ink = await resolvedStyle(
    page,
    "color",
    "color-mix(in srgb, var(--accent-info) 65%, var(--text-primary))",
  );
  await expect(page.locator(".kit-card__eyebrow--tone-info")).toHaveCSS("color", ink);
  await expect(page.locator(".kit-metric-card__label--tone-info")).toHaveCSS("color", ink);

  await gotoPage(page, "timeline");
  await useTheme(page, "default");
  await setTheme(page, { dark: true });
  await expect(
    page.locator(".kit-timeline-item--tone-info .kit-timeline-item__dot").first(),
  ).toHaveCSS("background-color", "rgb(130, 180, 255)");
  await expect(page.locator(".kit-card__eyebrow--tone-info").first()).toHaveCSS("color", ink);

  await gotoPage(page, "day-lane");
  await useTheme(page, "default");
  await setTheme(page, { dark: true });
  const item = page.locator(".kit-day-lane__item--tone-info").first();
  await expect(item).toBeVisible();
  expect(
    await item.evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--kit-day-lane-accent").trim(),
    ),
  ).toBe("#82b4ff");

  await gotoPage(page, "notice");
  await useTheme(page, "default");
  await setTheme(page, { dark: true });
  await expect(page.locator('.kit-notice[data-tone="info"] .kit-notice__mark').first()).toHaveCSS(
    "background-color",
    "rgb(130, 180, 255)",
  );

  await gotoPage(page, "icon-button");
  await useTheme(page, "default");
  await setTheme(page, { dark: true });
  const button = page.getByRole("button", { name: "Refresh", exact: true }).first();
  await button.hover();
  await expect(button).toHaveCSS("color", "rgb(130, 180, 255)");
});

/** Contrast of `color` text on a `background` fill under the current theme. */
async function tokenContrast(page: Page, color: string, background: string): Promise<number> {
  const probe = await page.evaluate(
    ([ink, fill]) => {
      document.querySelector("[data-theme-contrast-probe]")?.remove();
      const host = document.createElement("div");
      host.dataset["themeContrastProbe"] = "";
      host.style.background = fill;
      host.style.position = "fixed";
      host.style.inset = "0 auto auto 0";
      const text = document.createElement("span");
      text.textContent = "Probe";
      text.style.color = ink;
      host.append(text);
      document.body.append(host);
      return "[data-theme-contrast-probe] span";
    },
    [color, background] as const,
  );
  return contrastOf(page.locator(probe));
}

/** The computed background as rounded 0–255 sRGB channels, whether the
 * browser serializes it as rgb() or as color(srgb …) from color-mix(). */
async function backgroundChannels(locator: Locator): Promise<number[]> {
  const color = await locator.evaluate((el) => getComputedStyle(el).backgroundColor);
  const srgb = color.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (srgb) return srgb.slice(1, 4).map((channel) => Math.round(Number(channel) * 255));
  const rgb = color.match(/rgba?\(([^)]+)\)/);
  if (!rgb) throw new Error(`unsupported color: ${color}`);
  return rgb[1]!
    .split(",")
    .slice(0, 3)
    .map((channel) => Math.round(Number(channel)));
}

async function labelStyle(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return { transform: style.textTransform, spacing: style.letterSpacing };
    });
}

test("default theme keeps uppercase chip and eyebrow labels", async ({ page }) => {
  await gotoPage(page, "chip");
  await useTheme(page, null);
  expect((await labelStyle(page, ".kit-chip:not(.kit-chip--plain-case)")).transform).toBe(
    "uppercase",
  );

  await gotoPage(page, "card");
  await useTheme(page, null);
  expect((await labelStyle(page, ".kit-card__eyebrow")).transform).toBe("uppercase");
});

for (const theme of WORKSPACE_THEMES) {
  test(`${theme} theme renders chip and eyebrow labels in sentence case`, async ({ page }) => {
    await gotoPage(page, "chip");
    await useTheme(page, theme);
    expect(await labelStyle(page, ".kit-chip:not(.kit-chip--plain-case)")).toEqual({
      transform: "none",
      spacing: "normal",
    });

    await gotoPage(page, "card");
    await useTheme(page, theme);
    expect(await labelStyle(page, ".kit-card__eyebrow")).toEqual({
      transform: "none",
      spacing: "normal",
    });
  });
}

for (const theme of WORKSPACE_THEMES) {
  for (const dark of [false, true]) {
    const mode = dark ? "dark" : "light";

    test(`${theme} muted text clears AA on every surface (${mode})`, async ({ page }) => {
      await gotoPage(page, "chip");
      await useTheme(page, theme);
      await setTheme(page, { dark });
      // The last entry is the fill of a raised control.
      for (const surface of [
        "var(--bg-inset)",
        "var(--bg-primary)",
        "var(--bg-surface)",
        "var(--bg-surface-hover)",
        "var(--bg-raised, var(--bg-inset))",
      ]) {
        expect(
          await tokenContrast(page, "var(--text-muted)", surface),
          surface,
        ).toBeGreaterThanOrEqual(4.5);
      }
    });

    // Each palette picks its own action color, which is both link ink and
    // the fill under a solid button's surface-colored label.
    test(`${theme} action color clears AA as ink and as a solid fill (${mode})`, async ({
      page,
    }) => {
      await gotoPage(page, "chip");
      await useTheme(page, theme);
      await setTheme(page, { dark });
      for (const surface of ["var(--bg-primary)", "var(--bg-surface)", "var(--bg-surface-hover)"]) {
        expect(
          await tokenContrast(page, "var(--accent-blue)", surface),
          surface,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(
        await tokenContrast(page, "var(--bg-surface)", "var(--accent-blue)"),
      ).toBeGreaterThanOrEqual(4.5);
    });
  }
}

test("default theme keeps GitHub-style solid label fills", async ({ page }) => {
  await gotoPage(page, "color-label");
  await useTheme(page, null);
  const bug = page.locator(".kit-color-label", { hasText: /^bug$/ }).first();
  expect(await backgroundChannels(bug)).toEqual([215, 58, 74]);
});

for (const dark of [false, true]) {
  test(`quiet tinted labels keep AA text across label colors (${dark ? "dark" : "light"})`, async ({
    page,
  }) => {
    await gotoPage(page, "color-label");
    await useTheme(page, "quiet");
    await setTheme(page, { dark });
    const labels = page.locator(".kit-color-label");
    const count = await labels.count();
    expect(count).toBeGreaterThan(8);
    for (let i = 0; i < count; i++) {
      const label = labels.nth(i);
      const name = (await label.textContent()) ?? "";
      expect(await contrastOf(label), name).toBeGreaterThanOrEqual(4.5);
    }
    const bug = page.locator(".kit-color-label", { hasText: /^bug$/ }).first();
    expect(await backgroundChannels(bug)).not.toEqual([215, 58, 74]);
  });
}

/** WCAG relative luminance of a background token under the current theme. */
async function surfaceLuminance(page: Page, token: string): Promise<number> {
  const color = await resolvedStyle(page, "background-color", `var(${token})`);
  const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

for (const theme of WORKSPACE_THEMES) {
  for (const dark of [false, true]) {
    test(`${theme} layers inset below page below surface (${dark ? "dark" : "light"})`, async ({
      page,
    }) => {
      await gotoPage(page, "chip");
      await useTheme(page, theme);
      await setTheme(page, { dark });
      const inset = await surfaceLuminance(page, "--bg-inset");
      const primary = await surfaceLuminance(page, "--bg-primary");
      const surface = await surfaceLuminance(page, "--bg-surface");
      expect(inset).toBeLessThan(primary);
      expect(primary).toBeLessThan(surface);
    });
  }
}
