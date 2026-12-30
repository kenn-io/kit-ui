import type { Page } from "@playwright/test";
import type { BenchCase } from "./cases.ts";

const settle = (page: Page, frames = 2) => page.evaluate((n) => window.bench.settle(n), frames);

/** Real key presses, one per frame. */
const keys =
  (...pressed: string[]) =>
  async (page: Page): Promise<void> => {
    for (const key of pressed) {
      await page.keyboard.press(key);
      await settle(page, 1);
    }
    await settle(page);
  };

const hold = (key: string, times: number) => keys(...Array<string>(times).fill(key));

/** Types a query and deletes it again. */
const search = keys("f", "i", "x", "Backspace", "Backspace", "Backspace");

const openList = async (page: Page): Promise<void> => {
  await page.locator(".kit-typeahead__trigger").click();
  await page.locator(".kit-typeahead__input").waitFor();
  await settle(page);
};

export const pickerCases: BenchCase[] = [
  {
    name: "multi picker: hold ArrowDown",
    about: "Moving through 5,000 options with 1,000 chosen",
    scenario: "Pickers",
    prepare: openList,
    run: hold("ArrowDown", 20),
  },
  {
    name: "multi picker: choose 10 options",
    about: "Choosing several of 5,000 options in a row",
    scenario: "Pickers",
    prepare: openList,
    run: keys(...Array.from({ length: 10 }, () => ["ArrowDown", "Enter"]).flat()),
  },
  {
    name: "multi picker: type a query",
    about: "Searching 5,000 options with 1,000 chosen",
    scenario: "Pickers",
    prepare: openList,
    run: search,
  },
  {
    name: "multi picker: type a remote query",
    about: "Searching a remote source with 1,000 options chosen",
    scenario: "Pickers",
    props: { remote: true },
    prepare: openList,
    run: search,
  },
  {
    name: "picker: hold ArrowDown",
    about: "Moving through 2,000 options",
    scenario: "Pickers",
    props: { kind: "single" },
    prepare: openList,
    run: hold("ArrowDown", 20),
  },
  {
    name: "picker: choose an option",
    about: "Choosing one of 2,000 options, which closes the list",
    scenario: "Pickers",
    props: { kind: "single" },
    prepare: openList,
    run: keys("ArrowDown", "Enter"),
  },
  {
    name: "picker: type a query",
    about: "Searching 2,000 options",
    scenario: "Pickers",
    props: { kind: "single" },
    prepare: openList,
    run: search,
  },
  {
    name: "palette: hold ArrowDown",
    about: "Moving through 1,000 commands",
    scenario: "Pickers",
    props: { kind: "palette" },
    run: hold("ArrowDown", 20),
  },
  {
    name: "palette: type a query",
    about: "Searching 1,000 commands, which hides the recent ones",
    scenario: "Pickers",
    props: { kind: "palette" },
    run: search,
  },
];
