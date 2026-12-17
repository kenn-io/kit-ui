import { afterEach, describe, expect, test } from "bun:test";
import { beginCapturePending, trackCapturePending } from "../../src/lib/utils/capture.js";

interface FakeDocument {
  documentElement: { dataset: Record<string, string | undefined> };
}

function installDocument(): FakeDocument {
  const fake: FakeDocument = { documentElement: { dataset: {} } };
  Reflect.set(globalThis, "document", fake);
  return fake;
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
});

describe("capture pending count", () => {
  test("counts without a document (SSR)", () => {
    expect(typeof document).toBe("undefined");
    const release = beginCapturePending();
    release();
    const fake = installDocument();
    // The SSR release left nothing pending.
    beginCapturePending()();
    expect(fake.documentElement.dataset["kitCapturePending"]).toBe("0");
  });

  test("mirrors overlapping work to the root dataset", () => {
    const { dataset } = installDocument().documentElement;
    const first = beginCapturePending();
    expect(dataset["kitCapturePending"]).toBe("1");
    const second = beginCapturePending();
    expect(dataset["kitCapturePending"]).toBe("2");
    first();
    expect(dataset["kitCapturePending"]).toBe("1");
    second();
    expect(dataset["kitCapturePending"]).toBe("0");
  });

  test("a release called twice releases once", () => {
    const { dataset } = installDocument().documentElement;
    const held = beginCapturePending();
    const release = beginCapturePending();
    release();
    release();
    expect(dataset["kitCapturePending"]).toBe("1");
    held();
    held();
    expect(dataset["kitCapturePending"]).toBe("0");
  });

  test("trackCapturePending holds until the promise resolves", async () => {
    const { dataset } = installDocument().documentElement;
    let resolve!: (value: string) => void;
    const tracked = trackCapturePending(new Promise<string>((r) => (resolve = r)));
    expect(dataset["kitCapturePending"]).toBe("1");
    resolve("done");
    expect(await tracked).toBe("done");
    expect(dataset["kitCapturePending"]).toBe("0");
  });

  test("trackCapturePending releases and rethrows on rejection", async () => {
    const { dataset } = installDocument().documentElement;
    const tracked = trackCapturePending(Promise.reject(new Error("render failed")));
    expect(dataset["kitCapturePending"]).toBe("1");
    expect(await tracked.then(String, String)).toBe("Error: render failed");
    expect(dataset["kitCapturePending"]).toBe("0");
  });
});
