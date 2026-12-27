import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Comments and the composer inside a diff (docs/components/pierre-file-diff.md).

declare global {
  interface Window {
    __comments?: import("./fixtures/mount-commented-diff.js").CommentedDiff;
  }
}

const patch = [
  "--- a/a.txt",
  "+++ b/a.txt",
  "@@ -1,6 +1,7 @@",
  " const one = 1;",
  " const two = 2;",
  "-const three = 3;",
  "+const third = 3;",
  "+extra",
  " four",
  " five",
  " six",
  "",
].join("\n");

const at = (id: string, lineNumber: number) => ({
  side: "additions" as const,
  lineNumber,
  metadata: { id },
});
type Annotation = ReturnType<typeof at>;

async function mountDiff(
  page: Page,
  props: {
    viewMode?: "unified" | "split";
    lineAnnotations?: Annotation[];
    transientLineAnnotation?: Annotation;
  },
  highlight = false,
): Promise<void> {
  // Automated browsers get plain text unless the page asks for colors.
  if (highlight) {
    await page.addInitScript(() => Reflect.set(globalThis, "__kitUiForceSyntaxHighlight", true));
  }
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(
    async ({ props, patch, highlight }) => {
      const { mountCommentedDiff } =
        await import("/tests/browser/fixtures/mount-commented-diff.ts");
      window.__comments = mountCommentedDiff({
        file: { path: highlight ? "a.ts" : "a.txt", patch },
        ...(!highlight && { workerPool: null }),
        ...props,
      });
    },
    { props, patch: highlight ? patch.replaceAll("a.txt", "a.ts") : patch, highlight },
  );
  const colors = page.locator("diffs-container [data-line] span[style]");
  if (highlight) await expect(colors.first()).toBeVisible();
  else await expect(colors).toHaveCount(0);
}

const setComments = (page: Page, lineAnnotations: Annotation[]) =>
  page.evaluate((next) => window.__comments!.update({ lineAnnotations: next }), lineAnnotations);
const box = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

for (const viewMode of ["unified", "split"] as const) {
  for (const highlight of [false, true]) {
    const colors = highlight ? "highlighted" : "plain";
    test(`a comment that arrives leaves the composer alone in a ${colors} ${viewMode} diff`, async ({
      page,
    }) => {
      await mountDiff(page, { viewMode, transientLineAnnotation: at("composer", 2) }, highlight);
      await box(page, "composer").click();
      await page.keyboard.type("Please re");

      await setComments(page, [at("first", 1)]);
      await page.keyboard.type("name");
      await expect(box(page, "first")).toBeVisible();
      await expect(box(page, "composer")).toBeFocused();
      await page.keyboard.type(" this");
      await expect(box(page, "composer")).toHaveValue("Please rename this");
      await expect(box(page, "composer")).toBeVisible();
    });
  }
}

test("a reply being typed in a comment survives other comments that come and go", async ({
  page,
}) => {
  await mountDiff(page, { lineAnnotations: [at("mine", 2)] });
  await box(page, "mine").click();
  await page.keyboard.type("I agr");

  await setComments(page, [at("before", 2), at("mine", 2), at("after", 2)]);
  await expect(box(page, "after")).toBeVisible();
  await expect(page.locator("diffs-container textarea")).toHaveCount(3);
  await page.keyboard.type("ee");
  await expect(box(page, "mine")).toBeFocused();
  await expect(box(page, "mine")).toHaveValue("I agree");
  const names = await page
    .locator("diffs-container textarea")
    .evaluateAll((all) => all.map((el) => el.getAttribute("aria-label")));
  expect(names).toEqual(["before", "mine", "after"]);

  await setComments(page, [at("mine", 2)]);
  await expect(page.locator("diffs-container textarea")).toHaveCount(1);
  await expect(box(page, "mine")).toHaveValue("I agree");
  await expect(box(page, "mine")).toBeFocused();
});

test("text in a comment survives a change of layout", async ({ page }) => {
  await mountDiff(page, { viewMode: "unified", lineAnnotations: [at("mine", 2)] });
  await box(page, "mine").fill("Draft");
  await page.evaluate(() => window.__comments!.update({ viewMode: "split" }));
  await expect(page.locator('diffs-container pre[data-diff-type="split"]')).toBeVisible();
  await expect(box(page, "mine")).toHaveValue("Draft");
  await expect(box(page, "mine")).toBeVisible();
});

test("another file does not keep the text of a comment", async ({ page }) => {
  await mountDiff(page, { lineAnnotations: [at("mine", 2)] });
  await box(page, "mine").fill("Draft");
  await page.evaluate(
    (patch) => window.__comments!.update({ file: { path: "b.txt", patch } }),
    patch.replaceAll("a.txt", "b.txt"),
  );
  await expect(box(page, "mine")).toHaveValue("");
});
