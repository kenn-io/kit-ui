import { afterEach, describe, expect, test } from "bun:test";
import type { Locator, Page, Request } from "@playwright/test";
import {
  CAPTURE_STYLE,
  attachCaptureTracker,
  mergeCaptureStyle,
  settleForCapture,
  snapLocator,
  snapPage,
} from "../../src/lib/playwright/capture.js";

type Listener = (request: Request) => void;

function fakeRequest(url: string, resourceType = "fetch", accept = "application/json"): Request {
  const request = {
    url: () => url,
    resourceType: () => resourceType,
    headers: () => ({ accept }),
  };
  return request as unknown as Request;
}

interface FakePage {
  page: Page;
  emit(event: "request" | "requestfinished" | "requestfailed", request: Request): void;
  fixedTimes: unknown[];
  predicates: Array<() => boolean>;
  evaluations: number;
  screenshots: unknown[];
}

function fakePage(): FakePage {
  const listeners = new Map<string, Listener[]>();
  const fake: FakePage = {
    page: undefined as unknown as Page,
    emit(event, request) {
      for (const listener of listeners.get(event) ?? []) listener(request);
    },
    fixedTimes: [],
    predicates: [],
    evaluations: 0,
    screenshots: [],
  };
  const page = {
    on(event: string, listener: Listener) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
    clock: {
      async setFixedTime(time: unknown) {
        fake.fixedTimes.push(time);
      },
    },
    async waitForFunction(predicate: () => boolean) {
      fake.predicates.push(predicate);
    },
    async evaluate() {
      fake.evaluations += 1;
    },
    async screenshot(options: unknown) {
      fake.screenshots.push(options);
      return Buffer.from("page");
    },
  };
  fake.page = page as unknown as Page;
  return fake;
}

function fakeLocator(screenshots: unknown[]): Locator {
  const locator = {
    async screenshot(options: unknown) {
      screenshots.push(options);
      return Buffer.from("locator");
    },
  };
  return locator as unknown as Locator;
}

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("mergeCaptureStyle", () => {
  test("appends app rules after the capture rules", () => {
    expect(mergeCaptureStyle()).toBe(CAPTURE_STYLE);
    expect(mergeCaptureStyle(".clock { display: none }")).toBe(
      `${CAPTURE_STYLE}\n.clock { display: none }`,
    );
  });
});

describe("attachCaptureTracker", () => {
  test("freezes the clock only when fixedNow is given", async () => {
    const plain = fakePage();
    await attachCaptureTracker(plain.page);
    expect(plain.fixedTimes).toEqual([]);

    const frozen = fakePage();
    await attachCaptureTracker(frozen.page, { fixedNow: "2026-01-15T12:00:00Z" });
    expect(frozen.fixedTimes).toEqual(["2026-01-15T12:00:00Z"]);
  });
});

describe("settleForCapture", () => {
  test("waits for an in-flight API request to finish and go quiet", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const request = fakeRequest("http://localhost/api/sessions");
    fake.emit("request", request);

    let settled = false;
    const settling = settleForCapture(fake.page, { quietMs: 20 }).then(() => (settled = true));
    await tick(60);
    expect(settled).toBe(false);

    fake.emit("requestfinished", request);
    await settling;
    expect(fake.predicates).toHaveLength(1);
    expect(fake.evaluations).toBe(1);
  });

  test("ignores event streams and requests outside the API prefix", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page, { apiPathPrefix: "/rpc/" });
    fake.emit("request", fakeRequest("http://localhost/rpc/events", "eventsource"));
    fake.emit("request", fakeRequest("http://localhost/rpc/stream", "fetch", "text/event-stream"));
    fake.emit("request", fakeRequest("http://localhost/api/sessions"));
    await settleForCapture(fake.page, { quietMs: 0, timeoutMs: 200 });
    expect(fake.evaluations).toBe(1);
  });

  test("a failed request counts as finished", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const request = fakeRequest("http://localhost/api/sessions");
    fake.emit("request", request);
    fake.emit("requestfailed", request);
    await settleForCapture(fake.page, { quietMs: 0, timeoutMs: 200 });
    expect(fake.evaluations).toBe(1);
  });

  test("names the stuck requests when the API never goes quiet", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    fake.emit("request", fakeRequest("http://localhost/api/slow"));
    const settled = settleForCapture(fake.page, { quietMs: 0, timeoutMs: 50 });
    expect(await settled.then(String, String)).toContain(
      "not quiet after 50ms: http://localhost/api/slow",
    );
  });
});

describe("settle predicate", () => {
  interface PageState {
    pending?: string;
    fonts?: string;
    images?: Array<{ complete: boolean }>;
    animations?: Array<{ playState: string; endTime: number }>;
  }

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "document");
  });

  async function predicateResult(state: PageState): Promise<boolean> {
    const fake = fakePage();
    await settleForCapture(fake.page);
    const predicate = fake.predicates[0];
    if (!predicate) throw new Error("settleForCapture did not wait on the page");
    Reflect.set(globalThis, "document", {
      documentElement: {
        dataset: state.pending === undefined ? {} : { kitCapturePending: state.pending },
      },
      fonts: { status: state.fonts ?? "loaded" },
      images: state.images ?? [],
      getAnimations: () =>
        (state.animations ?? []).map(({ playState, endTime }) => ({
          playState,
          effect: { getComputedTiming: () => ({ endTime }) },
        })),
    });
    return predicate();
  }

  test("passes once nothing is pending", async () => {
    expect(await predicateResult({})).toBe(true);
    expect(await predicateResult({ pending: "0" })).toBe(true);
  });

  test("waits on kit-ui renderers", async () => {
    expect(await predicateResult({ pending: "2" })).toBe(false);
  });

  test("waits on fonts and images", async () => {
    expect(await predicateResult({ fonts: "loading" })).toBe(false);
    expect(await predicateResult({ images: [{ complete: true }, { complete: false }] })).toBe(
      false,
    );
  });

  test("waits on running finite animations only", async () => {
    expect(await predicateResult({ animations: [{ playState: "running", endTime: 300 }] })).toBe(
      false,
    );
    expect(await predicateResult({ animations: [{ playState: "finished", endTime: 300 }] })).toBe(
      true,
    );
    expect(
      await predicateResult({ animations: [{ playState: "running", endTime: Infinity }] }),
    ).toBe(true);
  });
});

describe("snapPage and snapLocator", () => {
  test("screenshot with animations disabled and the merged capture style", async () => {
    const fake = fakePage();
    await snapPage(fake.page, "out/page.png", { fullPage: true, style: ".x { color: red }" });
    expect(fake.evaluations).toBe(1);
    expect(fake.screenshots).toEqual([
      {
        fullPage: true,
        path: "out/page.png",
        animations: "disabled",
        style: mergeCaptureStyle(".x { color: red }"),
      },
    ]);
  });

  test("settle: false screenshots without waiting", async () => {
    const fake = fakePage();
    const shots: unknown[] = [];
    await snapLocator(fake.page, fakeLocator(shots), "out/card.png", { settle: false });
    expect(fake.predicates).toHaveLength(0);
    expect(shots).toEqual([{ path: "out/card.png", animations: "disabled", style: CAPTURE_STYLE }]);
  });
});
