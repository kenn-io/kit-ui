import type { BenchCase } from "./cases.ts";

export const dockCases: BenchCase[] = [
  {
    name: "dock: resize the window",
    about: "Resizing the window with 5,000 elements in an open BottomDock",
    scenario: "Docks",
    props: { kind: "dock" },
    run: async (page) => {
      for (let i = 0; i < 8; i += 1) {
        await page.setViewportSize({ width: 1280, height: 800 - (i + 1) * 20 });
        await page.evaluate(() => window.bench.settle());
      }
    },
  },
  {
    name: "sidebar: footer text ticks",
    about: "A live count changes in AppSidebar's footer beside a large page",
    scenario: "Docks",
    props: { kind: "sidebar" },
    run: (page) => page.evaluate(() => window.bench.callEachFrame("tick", 40)),
  },
  {
    name: "title: unread count changes",
    about: "The page title changes while the host asks for a theme the app lacks",
    scenario: "Docks",
    props: { kind: "title" },
    run: (page) => page.evaluate(() => window.bench.callEachFrame("retitle", 40)),
  },
];
