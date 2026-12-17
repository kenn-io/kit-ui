import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Locator, Page, Request, Response } from "@playwright/test";
import {
  CAPTURE_STYLE,
  type SettleOptions,
  attachCaptureTracker,
  mergeCaptureStyle,
  settleForCapture,
  snapLocator,
  snapPage,
} from "../../src/lib/playwright/capture.mjs";

function fakeRequest(url: string, resourceType = "fetch", accept = "application/json"): Request {
  const request = {
    url: () => url,
    resourceType: () => resourceType,
    headers: () => ({ accept }),
  };
  return request as unknown as Request;
}

function fakeResponse(request: Request, contentType: string): Response {
  const response = {
    request: () => request,
    headers: () => ({ "content-type": contentType }),
  };
  return response as unknown as Response;
}

interface FakeImage {
  complete: boolean;
  loading?: string;
  src?: string;
}

// The page state the settle check reads, rebuilt as `document` on every
// evaluate so the page-side functions run for real.
interface PageState {
  pending?: string;
  fonts?: string;
  images: FakeImage[];
  animations: Array<{ playState: string; endTime: number }>;
}

type RequestEvent = "request" | "requestfinished" | "requestfailed";

interface FakePage {
  page: Page;
  state: PageState;
  emit(event: RequestEvent, request: Request): void;
  respond(response: Response): void;
  /** Runs before each page-side evaluate, as page activity would. */
  beforeEvaluate: () => void;
  fixedTimes: unknown[];
  evaluations: number;
  screenshots: unknown[];
}

function installDocument(state: PageState): void {
  Reflect.set(globalThis, "document", {
    documentElement: {
      dataset: state.pending === undefined ? {} : { kitCapturePending: state.pending },
    },
    fonts: { status: state.fonts ?? "loaded", ready: Promise.resolve() },
    images: state.images.map((image) =>
      Object.assign(image, { currentSrc: "", naturalWidth: 0, decode: async () => {} }),
    ),
    getAnimations: () =>
      state.animations.map(({ playState, endTime }) => ({
        playState,
        effect: { getComputedTiming: () => ({ endTime }) },
      })),
  });
}

function fakePage(): FakePage {
  const listeners = new Map<string, Array<(value: unknown) => void>>();
  const fake: FakePage = {
    page: undefined as unknown as Page,
    state: { images: [], animations: [] },
    emit(event, request) {
      for (const listener of listeners.get(event) ?? []) listener(request);
    },
    respond(response) {
      for (const listener of listeners.get("response") ?? []) listener(response);
    },
    beforeEvaluate: () => {},
    fixedTimes: [],
    evaluations: 0,
    screenshots: [],
  };
  const page = {
    on(event: string, listener: (value: unknown) => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
    clock: {
      async setFixedTime(time: unknown) {
        fake.fixedTimes.push(time);
      },
    },
    async evaluate(pageFunction: () => unknown) {
      fake.beforeEvaluate();
      fake.evaluations += 1;
      installDocument(fake.state);
      return pageFunction();
    },
    async screenshot(options: unknown) {
      fake.screenshots.push(options);
      return Buffer.from("page");
    },
  };
  fake.page = page as unknown as Page;
  return fake;
}

function fakeLocator(page: Page, screenshots: unknown[]): Locator {
  const locator = {
    page: () => page,
    async screenshot(options: unknown) {
      screenshots.push(options);
      return Buffer.from("locator");
    },
  };
  return locator as unknown as Locator;
}

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  Reflect.set(globalThis, "requestAnimationFrame", (callback: () => void) =>
    setTimeout(callback, 0),
  );
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "requestAnimationFrame");
});

async function settleError(
  fake: FakePage,
  options: SettleOptions = { quietMs: 0, timeoutMs: 50 },
): Promise<string> {
  return settleForCapture(fake.page, options).then(
    () => "settled",
    (error: unknown) => String(error),
  );
}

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

describe("settleForCapture API tracking", () => {
  test("waits for an in-flight API request to finish and go quiet", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const request = fakeRequest("http://localhost/api/sessions");
    fake.emit("request", request);

    let settled = false;
    const settling = settleForCapture(fake.page, { quietMs: 20 }).then(() => (settled = true));
    await tick(60);
    expect(settled).toBe(false);
    expect(fake.evaluations).toBe(0);

    fake.emit("requestfinished", request);
    await settling;
    expect(settled).toBe(true);
  });

  test("ignores event streams and requests outside the API prefix", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page, { apiPathPrefix: "/rpc/" });
    fake.emit("request", fakeRequest("http://localhost/rpc/events", "eventsource"));
    fake.emit("request", fakeRequest("http://localhost/rpc/stream", "fetch", "text/event-stream"));
    fake.emit("request", fakeRequest("http://localhost/api/sessions"));
    expect(await settleError(fake, { quietMs: 0, timeoutMs: 200 })).toBe("settled");
  });

  test("stops tracking a stream once its response says text/event-stream", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const stream = fakeRequest("http://localhost/api/updates", "fetch", "*/*");
    fake.emit("request", stream);
    fake.respond(fakeResponse(stream, "text/event-stream; charset=utf-8"));
    expect(await settleError(fake, { quietMs: 0, timeoutMs: 200 })).toBe("settled");
  });

  test("keeps tracking a request whose response is ordinary JSON", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const request = fakeRequest("http://localhost/api/sessions");
    fake.emit("request", request);
    fake.respond(fakeResponse(request, "application/json"));
    expect(await settleError(fake)).toContain(
      "API requests in flight: http://localhost/api/sessions",
    );
  });

  test("a failed request counts as finished", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const request = fakeRequest("http://localhost/api/sessions");
    fake.emit("request", request);
    fake.emit("requestfailed", request);
    expect(await settleError(fake, { quietMs: 0, timeoutMs: 200 })).toBe("settled");
  });

  // Evaluate 1 is the page check, evaluate 2 the final frames.
  for (const [phase, evaluation] of [
    ["the page check", 1],
    ["the final frames", 2],
  ] as const) {
    test(`waits again for a request that starts during ${phase}`, async () => {
      const fake = fakePage();
      await attachCaptureTracker(fake.page);
      const late = fakeRequest("http://localhost/api/late");
      let started = false;
      fake.beforeEvaluate = () => {
        if (started || fake.evaluations !== evaluation - 1) return;
        started = true;
        fake.emit("request", late);
      };

      let settled = false;
      const settling = settleForCapture(fake.page, { quietMs: 0 }).then(() => (settled = true));
      await tick(60);
      expect(started).toBe(true);
      expect(settled).toBe(false);

      fake.emit("requestfinished", late);
      await settling;
      expect(settled).toBe(true);
    });
  }

  test("names the stuck requests when the API never goes quiet", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    fake.emit("request", fakeRequest("http://localhost/api/slow"));
    expect(await settleError(fake)).toContain(
      "settleForCapture: not settled after 50ms: API requests in flight: http://localhost/api/slow",
    );
  });

  test("names the latest request when polling keeps the API busy", async () => {
    const fake = fakePage();
    await attachCaptureTracker(fake.page);
    const poll = setInterval(() => {
      const request = fakeRequest("http://localhost/api/poll");
      fake.emit("request", request);
      fake.emit("requestfinished", request);
    }, 5);
    const message = await settleError(fake, { quietMs: 100, timeoutMs: 80 });
    clearInterval(poll);
    expect(message).toContain(
      "API requests within the last 100ms, latest http://localhost/api/poll",
    );
  });
});

describe("settleForCapture page checks", () => {
  test("settles once nothing is pending", async () => {
    const fake = fakePage();
    expect(await settleError(fake)).toBe("settled");
    fake.state.pending = "0";
    expect(await settleError(fake)).toBe("settled");
  });

  test("names pending kit-ui renderers", async () => {
    const fake = fakePage();
    fake.state.pending = "2";
    expect(await settleError(fake)).toContain("2 kit-ui renderers pending");
  });

  test("names loading fonts and images", async () => {
    const fake = fakePage();
    fake.state.fonts = "loading";
    fake.state.images = [{ complete: true }, { complete: false, src: "/avatar.png" }];
    const message = await settleError(fake);
    expect(message).toContain("fonts loading");
    expect(message).toContain("images loading: /avatar.png");
  });

  test("checks the page again after the final frames", async () => {
    const fake = fakePage();
    // Evaluate 2 is the final frames; a renderer starts during them.
    fake.beforeEvaluate = () => {
      if (fake.evaluations === 1) fake.state.pending = "1";
    };

    let settled = false;
    const settling = settleForCapture(fake.page, { quietMs: 0 }).then(() => (settled = true));
    await tick(60);
    expect(settled).toBe(false);

    fake.state.pending = "0";
    await settling;
    expect(settled).toBe(true);
  });

  test("switches lazy images to eager and waits for them", async () => {
    const fake = fakePage();
    const lazy: FakeImage = { complete: false, loading: "lazy", src: "/below-fold.png" };
    fake.state.images = [lazy];

    let settled = false;
    const settling = settleForCapture(fake.page, { quietMs: 0 }).then(() => (settled = true));
    await tick(60);
    expect(lazy.loading).toBe("eager");
    expect(settled).toBe(false);

    lazy.complete = true;
    await settling;
    expect(settled).toBe(true);
  });

  test("waits on running finite animations only", async () => {
    const fake = fakePage();
    fake.state.animations = [{ playState: "running", endTime: 300 }];
    expect(await settleError(fake)).toContain("1 finite animations running");
    fake.state.animations = [
      { playState: "finished", endTime: 300 },
      { playState: "running", endTime: Infinity },
    ];
    expect(await settleError(fake)).toBe("settled");
  });
});

describe("snapPage and snapLocator", () => {
  test("screenshot with animations disabled and the merged capture style", async () => {
    const fake = fakePage();
    await snapPage(fake.page, "out/page.png", { fullPage: true, style: ".x { color: red }" });
    expect(fake.evaluations).toBeGreaterThan(0);
    expect(fake.screenshots).toEqual([
      {
        fullPage: true,
        path: "out/page.png",
        animations: "disabled",
        style: mergeCaptureStyle(".x { color: red }"),
      },
    ]);
  });

  test("snapLocator settles the locator's page", async () => {
    const fake = fakePage();
    const shots: unknown[] = [];
    await snapLocator(fakeLocator(fake.page, shots), "out/card.png");
    expect(fake.evaluations).toBeGreaterThan(0);
    expect(shots).toEqual([{ path: "out/card.png", animations: "disabled", style: CAPTURE_STYLE }]);
  });

  test("settle: false screenshots without waiting", async () => {
    const fake = fakePage();
    const shots: unknown[] = [];
    await snapLocator(fakeLocator(fake.page, shots), "out/card.png", { settle: false });
    expect(fake.evaluations).toBe(0);
    expect(shots).toEqual([{ path: "out/card.png", animations: "disabled", style: CAPTURE_STYLE }]);
  });
});
