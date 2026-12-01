import { defineConfig } from "@playwright/test";
import net from "node:net";

// Browser tests drive the demo gallery — component behavior only
// verifiable in a real browser (focus traps, measurement loops,
// computed-color contrast). See docs/testing.md.
//
// Each run claims an OS-assigned ephemeral port (bind to 0, read the
// assignment, release it for Vite) so parallel checkouts/worktrees can't
// reuse each other's dev server and silently test the wrong code. The
// port is stashed in the environment because Playwright re-evaluates
// this file in worker processes, which inherit env and must agree on it.
// Pin KIT_UI_TEST_PORT to keep a server alive across runs instead.
if (!process.env["KIT_UI_TEST_PORT"]) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const claimed = (probe.address() as net.AddressInfo).port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  process.env["KIT_UI_TEST_PORT"] = String(claimed);
}
const port = Number(process.env["KIT_UI_TEST_PORT"]);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 2 : 0,
  // CI keeps GitHub annotations and lists every test by name. It also
  // writes a JSON report, uploaded as an artifact, where a test that failed
  // and then passed on a retry is marked "flaky".
  reporter: process.env["CI"]
    ? [["list"], ["github"], ["json", { outputFile: "test-results/playwright/browser.json" }]]
    : "list",
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    // Keep the failing attempt, even when a later retry passes.
    trace: process.env["CI"] ? "retain-on-failure" : "off",
  },
  webServer: {
    command: `vp run dev --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env["CI"],
    // A cold CI runner can spend over a minute pre-bundling dependencies
    // before Vite answers; a healthy start returns as soon as it is up.
    timeout: 180_000,
  },
});
