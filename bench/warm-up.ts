import type { Page } from "@playwright/test";

/**
 * Scrolls a throwaway box under the pointer. When content first moves there,
 * Chromium on macOS asks the system which modifier keys are held, and in a new
 * page's process that call can block for over a second. It happens once per
 * process, so without this it lands in whichever interaction causes it first.
 */
export async function warmUp(page: Page): Promise<void> {
  await page.evaluate(() => {
    const box = document.createElement("div");
    box.id = "warm-up";
    box.style.cssText = "position: fixed; inset: 0; overflow: auto";
    box.innerHTML = '<div style="height: 9000px"></div>';
    document.body.append(box);
    return window.bench.settle();
  });
  await page.mouse.move(300, 300);
  for (let i = 0; i < 3; i += 1) {
    await page.mouse.wheel(0, 240);
    await page.evaluate(() => window.bench.settle());
  }
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    document.getElementById("warm-up")!.remove();
    return window.bench.settle();
  });
}
