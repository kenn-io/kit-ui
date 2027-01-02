import { expect, test } from "@playwright/test";
import { colorContrast, contrastOf, gotoPage, setTheme } from "./helpers.js";

// WCAG AA contrast for the tone system, computed from real rendered
// colors (alpha-composited over the actual page background) — the tone
// audit only a browser can verify. Chip/button labels are small text,
// so the target is 4.5:1.
//
// KNOWN_FAILURES is the measured baseline at the time this suite landed
// (kata 7mxs) — real findings, tracked for remediation in kata y1v0.
// The suite fails on any NEW failing combination or any known one
// degrading further; fixing a tone should remove its entry here.

const MODES = [
  { name: "light", dark: false, highContrast: false },
  { name: "dark", dark: true, highContrast: false },
  { name: "light-hc", dark: false, highContrast: true },
  { name: "dark-hc", dark: true, highContrast: true },
  { name: "quiet-light", dark: false, highContrast: false, theme: "quiet" },
  { name: "quiet-dark", dark: true, highContrast: false, theme: "quiet" },
] as const;

async function applyMode(
  page: import("@playwright/test").Page,
  mode: (typeof MODES)[number],
): Promise<void> {
  await setTheme(page, mode);
  const theme = "theme" in mode ? mode.theme : null;
  await page.evaluate((name) => {
    if (name) document.documentElement.dataset["kitTheme"] = name;
    else delete document.documentElement.dataset["kitTheme"];
  }, theme);
}

/** Stable identity for a tone combination: tone/surface modifier classes
 * without size modifiers or the svelte scoping hash. */
function keyOf(className: string): string {
  return (className.match(/kit-(?:chip|button)--[a-z-]+/g) ?? [])
    .filter((c) => !/--(?:xs|sm|md|lg)$/.test(c))
    .sort()
    .join(".");
}

// Worst measured ratio per failing tone combination per mode.
// Lifecycle: entries are ADDED only from capture output
// (CAPTURE_CONTRAST=1 bun run playwright test contrast — review the printed
// JSON before committing) and must be REMOVED when a tone reaches AA —
// the suite fails on stale entries so a fixed tone can't silently
// regress behind an old baseline.
// Remediated in kata y1v0: the chip/button tone inks were retuned to the
// band-ink principle (accent mixed toward --text-primary — 72% for
// buttons, 65% for chips over their stronger 15% tint) and every SEMANTIC
// tone now clears AA in all four modes.
//
// The remaining entries are DELIBERATE, not backlog: muted/canceled chips
// exist to de-emphasize, and an AA-passing grey reads as a regular label.
// Muted additionally dips below --text-muted (75% mix toward its own
// background) so it stays visibly quieter than the retuned tone inks in
// every theme. Any other entry appearing here is a regression.
const KNOWN_FAILURES: Record<string, Record<string, number>> = {
  light: {
    "kit-chip--tone-muted": 2.97,
  },
  "light-hc": {
    "kit-chip--tone-muted": 4.1,
  },
  dark: {
    "kit-chip--tone-muted": 3.95,
  },
  "dark-hc": {},
  "quiet-light": {
    "kit-chip--tone-muted": 2.91,
    "kit-chip--tone-canceled": 4.25,
  },
  "quiet-dark": {
    "kit-chip--tone-muted": 3.99,
    // The restored gray palette gives this de-emphasized chip 4.13:1 contrast.
    "kit-chip--tone-canceled": 4.13,
  },
};

async function collectFailures(
  page: import("@playwright/test").Page,
  selector: string,
): Promise<{ failures: Map<string, number>; seen: Set<string> }> {
  const elements = page.locator(selector);
  const count = await elements.count();
  expect(count).toBeGreaterThan(0);
  const failures = new Map<string, number>();
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    const el = elements.nth(i);
    if (await el.isDisabled().catch(() => false)) continue; // disabled is AA-exempt
    const key = keyOf((await el.getAttribute("class")) ?? "");
    if (!key) continue;
    seen.add(key);
    const ratio = await contrastOf(el);
    if (ratio < 4.5) {
      const existing = failures.get(key);
      if (existing === undefined || ratio < existing) failures.set(key, ratio);
    }
  }
  return { failures, seen };
}

// Ratios move slightly with rendering differences (font smoothing,
// compositing rounding); a drop beyond this is a real regression.
const DEGRADE_TOLERANCE = 0.15;

for (const mode of MODES) {
  test(`tone contrast in ${mode.name}: no new or degraded AA failures`, async ({ page }) => {
    const baseline = KNOWN_FAILURES[mode.name] ?? {};
    const all = new Map<string, number>();
    const seen = new Set<string>();

    await gotoPage(page, "chip");
    await applyMode(page, mode);
    const chips = await collectFailures(page, ".kit-chip");
    for (const [k, v] of chips.failures) all.set(k, v);
    for (const k of chips.seen) seen.add(k);

    await gotoPage(page, "button");
    await applyMode(page, mode);
    const buttons = await collectFailures(page, ".kit-button");
    for (const [k, v] of buttons.failures) all.set(k, v);
    for (const k of buttons.seen) seen.add(k);

    if (process.env["CAPTURE_CONTRAST"]) {
      // Baseline regeneration: CAPTURE_CONTRAST=1 bun run playwright test contrast
      console.log(
        `CONTRAST-BASELINE ${mode.name} ${JSON.stringify(
          Object.fromEntries([...all.entries()].map(([k, r]) => [k, Number(r.toFixed(2))])),
        )}`,
      );
      return;
    }

    const fresh = [...all.entries()].filter(([key]) => !(key in baseline));
    expect(
      fresh.map(([k, r]) => `${k}: ${r.toFixed(2)}`),
      "new AA contrast failures (not in the known baseline)",
    ).toEqual([]);

    // Known failures must not get worse than their measured baseline.
    const degraded = [...all.entries()].filter(
      ([key, r]) => key in baseline && r < baseline[key]! - DEGRADE_TOLERANCE,
    );
    expect(
      degraded.map(([k, r]) => `${k}: ${r.toFixed(2)} (baseline ${baseline[k]})`),
      "known failures degraded beyond tolerance",
    ).toEqual([]);

    // A baseline combination that is no longer rendered at all is lost
    // COVERAGE, not a fix — deleting its entry would hide a still-broken
    // tone. Restore the demo variant (or retire the entry deliberately).
    const unrendered = Object.keys(baseline).filter((key) => !seen.has(key));
    expect(
      unrendered,
      "baseline combinations no longer rendered by the demo — coverage lost, not fixed",
    ).toEqual([]);

    // A baseline entry that renders but no longer fails is stale: the
    // tone reached AA and the entry must go, or a later drop back below
    // 4.5 would hide behind the old baseline.
    const stale = Object.keys(baseline).filter((key) => seen.has(key) && !all.has(key));
    expect(stale, "stale KNOWN_FAILURES entries — these tones now pass AA; remove them").toEqual(
      [],
    );
  });
}

for (const mode of MODES) {
  test(`filter dropdown count badge reaches AA · ${mode.name}`, async ({ page }) => {
    await gotoPage(page, "filter-dropdown");
    await applyMode(page, mode);
    const badge = page.locator(".kit-filter-dropdown__badge").first();
    await expect(badge).toBeVisible();
    expect(await contrastOf(badge), `filter badge in ${mode.name}`).toBeGreaterThanOrEqual(4.5);
  });
}

test("filter dropdown count badge reaches AA across dark named themes", async ({ page }) => {
  await gotoPage(page, "filter-dropdown");
  const badge = page.locator(".kit-filter-dropdown__badge").first();
  await expect(badge).toBeVisible();
  for (const theme of ["slate", "manila", "evergreen", "terminal", "control-room"]) {
    await setTheme(page, { dark: true, highContrast: false });
    await page.evaluate((name) => {
      document.documentElement.dataset["kitTheme"] = name;
    }, theme);
    expect(await contrastOf(badge), `filter badge in ${theme} dark`).toBeGreaterThanOrEqual(4.5);
  }
});

for (const mode of MODES) {
  test(`search by meaning hint contrast · ${mode.name}`, async ({ page }) => {
    await gotoPage(page, "search-by-meaning");
    await applyMode(page, mode);
    expect(
      await contrastOf(page.locator(".kit-search-by-meaning-hint button")),
    ).toBeGreaterThanOrEqual(4.5);
  });
}

for (const mode of MODES) {
  test(`toned flash banners reach AA · ${mode.name}`, async ({ page }) => {
    await gotoPage(page, "flash-banner");
    await applyMode(page, mode);
    for (const tone of ["info", "success", "warning", "danger"] as const) {
      await page.getByRole("button", { name: tone, exact: true }).click();
      const banner = page.locator(`.kit-flash-banner[data-kit-tone="${tone}"]`).last();
      await expect(banner).toBeVisible();
      expect(await contrastOf(banner), `flash banner ${tone}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

// Default-palette checks (light, dark, high-contrast); quiet-theme.spec.ts
// covers the quiet theme.
for (const mode of MODES.filter((m) => !("theme" in m))) {
  test(`semantic chips on recessed inset fill reach AA · ${mode.name}`, async ({ page }) => {
    await gotoPage(page, "chip");
    await applyMode(page, mode);
    const tones = [
      "neutral",
      "success",
      "warning",
      "danger",
      "info",
      "merged",
      "workspace",
    ] as const;
    await page.evaluate(() => {
      const section = document.querySelector(".kit-chip--tone-workspace")?.parentElement;
      if (section) (section as HTMLElement).style.background = "var(--bg-inset)";
    });
    for (const tone of tones) {
      const chip = page.locator(`.kit-chip--tone-${tone}`).first();
      await expect(chip).toBeVisible();
      expect(await contrastOf(chip), `chip ${tone} on --bg-inset`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test(`selected highlighted select-dropdown option reaches AA · ${mode.name}`, async ({
    page,
  }) => {
    await gotoPage(page, "select-dropdown");
    await applyMode(page, mode);
    await page.locator(".kit-select-dropdown__trigger").first().click();
    const active = page.locator(".kit-select-dropdown__option.selected.highlighted").first();
    await expect(active).toBeVisible();
    expect(await contrastOf(active), "selected highlighted option").toBeGreaterThanOrEqual(4.5);
  });
}

// Muted ink carries placeholders, metadata, and secondary labels, so it is
// text and needs 4.5:1 on every neutral fill it sits on. quiet-theme.spec.ts
// covers the quiet theme.
for (const mode of MODES.filter((m) => !("theme" in m))) {
  test(`muted ink reaches AA on the neutral fills · ${mode.name}`, async ({ page }) => {
    await gotoPage(page, "theme");
    await applyMode(page, mode);
    for (const fill of ["--bg-surface", "--bg-primary", "--bg-inset", "--bg-surface-hover"]) {
      const probe = page.locator("[data-test-muted-probe]");
      await page.evaluate((background) => {
        document.querySelector("[data-test-muted-probe]")?.remove();
        const el = document.createElement("span");
        el.dataset["testMutedProbe"] = "";
        el.textContent = "muted";
        el.style.color = "var(--text-muted)";
        el.style.background = `var(${background})`;
        document.body.append(el);
      }, fill);
      expect(await contrastOf(probe), `--text-muted on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test("dark neutral surfaces, inset wells, and hairlines stay distinct", async ({ page }) => {
  await gotoPage(page, "theme");
  await applyMode(page, { name: "dark", dark: true, highContrast: false });
  const pairs: readonly [string, string, number][] = [
    ["--bg-surface", "--bg-primary", 1.06],
    ["--bg-inset", "--bg-primary", 1.02],
    ["--bg-surface", "--bg-inset", 1.07],
    ["--border-default", "--bg-surface", 1.3],
    ["--border-muted", "--bg-surface", 1.13],
  ];
  for (const [fg, bg, min] of pairs) {
    const probe = page.locator("[data-test-surface-probe]");
    await page.evaluate(
      ([foreground, background]) => {
        document.querySelector("[data-test-surface-probe]")?.remove();
        const el = document.createElement("span");
        el.dataset["testSurfaceProbe"] = "";
        el.textContent = "probe";
        el.style.color = `var(${foreground})`;
        el.style.background = `var(${background})`;
        document.body.append(el);
      },
      [fg, bg] as const,
    );
    expect(await contrastOf(probe), `${fg} vs ${bg}`).toBeGreaterThanOrEqual(min);
  }
});

// The fills these controls sit on: a card, the page, a toolbar or file header,
// and a hovered row.
const CHOICE_FILLS = ["--bg-surface", "--bg-primary", "--bg-inset", "--bg-surface-hover"];

test("the edge of an unchecked checkbox and radio reaches 3:1 in every theme", async ({ page }) => {
  await gotoPage(page, "checkbox");
  const measured = await page.evaluate(async (fills) => {
    const [{ mountReactive }, { default: Checkbox }, { default: RadioGroup }, { KIT_THEMES }] =
      await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/Checkbox.svelte"),
        import("/src/lib/components/RadioGroup.svelte"),
        import("/src/lib/stores/theme.svelte.ts"),
      ]);
    const hosts = ["page", "popover"].map((place) => {
      const host = document.createElement("div");
      if (place === "popover") host.className = "kit-popover-card";
      mountReactive(Checkbox, host, { label: "Box" });
      mountReactive(RadioGroup, host, { legend: "Choice", options: [{ value: "a", label: "A" }] });
      const marks = [...host.querySelectorAll(".kit-checkbox__box, .kit-radio-group__mark")];
      const swatch = host.appendChild(document.createElement("i"));
      return { place, host, marks, swatch };
    });
    document.body.replaceChildren(...hosts.map(({ host }) => host));
    const root = document.documentElement;
    root.style.setProperty("--transition-fast", "0s");
    return ["", ...KIT_THEMES.map((theme) => theme.name)].flatMap((theme) =>
      ["", "dark", "high-contrast", "dark high-contrast"].flatMap((mode) => {
        root.className = mode;
        root.dataset["kitTheme"] = theme;
        return hosts.flatMap(({ place, marks, swatch }) =>
          (place === "page" ? fills : ["--bg-popover", "--bg-surface-hover"]).flatMap((fill) => {
            swatch.style.backgroundColor = `var(${fill})`;
            const behind = getComputedStyle(swatch).backgroundColor;
            return marks.map((mark) => ({
              at: `${theme || "default"} ${mode || "light"} ${mark.className.split(" ")[0]} on the ${place}'s ${fill}`,
              edge: getComputedStyle(mark).borderTopColor,
              behind,
            }));
          }),
        );
      }),
    );
  }, CHOICE_FILLS);
  expect(measured.length).toBeGreaterThan(600);
  const faint = measured
    .map(({ at, edge, behind }) => ({ at, ratio: colorContrast(edge, behind) }))
    .filter(({ ratio }) => !(ratio >= 3))
    .map(({ at, ratio }) => `${at}: ${ratio.toFixed(2)}`);
  expect(faint).toEqual([]);
});
