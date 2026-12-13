import { afterEach, beforeEach, expect, test } from "bun:test";
import { Drafts, draftKey } from "../../src/lib/utils/drafts.svelte";

Reflect.set(globalThis, "$state", (value: unknown) => value);
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const originalSession = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
let values: Map<string, string>;
let storage: Storage;
let windowEvents: EventTarget;

beforeEach(() => {
  values = new Map();
  storage = {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  windowEvents = new EventTarget();
  Object.defineProperty(globalThis, "window", { configurable: true, value: windowEvents });
});

afterEach(() => {
  if (originalSession) Object.defineProperty(globalThis, "sessionStorage", originalSession);
  else Reflect.deleteProperty(globalThis, "sessionStorage");
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

test("session drafts persist separately from local drafts", () => {
  const entries = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
    },
  });
  const session = new Drafts("comments", { storage: "session" });
  const local = new Drafts("comments");
  session.set("a", "session text");
  expect(new Drafts("comments", { storage: "session" }).get("a")).toBe("session text");
  expect(local.get("a")).toBeUndefined();
  local.set("a", "local text");
  session.discard("a");
  expect(session.get("a")).toBeUndefined();
  expect(local.get("a")).toBe("local text");
});

test("blocked session storage keeps drafts in memory and restores failed sends", async () => {
  let accessCount = 0;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      accessCount++;
      throw new Error("denied");
    },
  });
  const session = new Drafts("comments", { storage: "session" });
  session.set("a", "text");
  const result = await session
    .send("a", () => Promise.reject(new Error("failed")))
    .then(
      () => "success",
      (error: Error) => error.message,
    );
  expect(result).toBe("failed");
  expect(session.get("a")).toBe("text");
  expect(accessCount).toBeGreaterThan(0);
  const local = new Drafts("comments");
  local.set("a", "local");
  expect(new Drafts("comments").get("a")).toBe("local");
});

test("persists separate strings, including whitespace, and discards empty text", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "  ");
  drafts.set("b", "text");
  expect(new Drafts("comments").get("a")).toBe("  ");
  drafts.discard("b");
  expect(new Drafts("comments").get("b")).toBeUndefined();
  drafts.set("a", "");
  expect(drafts.get("a")).toBeUndefined();
});

test("restores a failed send before newer text and refuses overlapping saves", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "first");
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  expect(drafts.sending("a")).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  drafts.set("a", "second");
  expect(await drafts.send("a", () => {})).toBe(false);
  reject(new Error("failed"));
  expect(
    await send.then(
      () => "success",
      (error: Error) => error.message,
    ),
  ).toBe("failed");
  expect(new Drafts("comments").get("a")).toBe("first\nsecond");
  expect(drafts.sending("a")).toBe(false);
  drafts.set("a", "restore alone");
  await expect(drafts.send("a", () => Promise.reject(new Error("failed alone")))).rejects.toThrow(
    "failed alone",
  );
  expect(drafts.get("a")).toBe("restore alone");
  drafts.set("a", "first\nsecond");
  let resolve!: () => void;
  const successfulSend = drafts.send(
    "a",
    () =>
      new Promise<void>((done) => {
        resolve = done;
      }),
  );
  drafts.set("a", "second");
  resolve();
  expect(await successfulSend).toBe(true);
  expect(drafts.get("a")).toBe("second");
  drafts.discard("a");
  expect(
    await drafts.send("a", () => {
      throw new Error("called");
    }),
  ).toBe(false);
});

test("encodes store and field keys without collisions", () => {
  new Drafts("foo:bar").set("baz", "one");
  new Drafts("foo").set("bar:baz", "two");
  expect(new Drafts("foo:bar").get("baz")).toBe("one");
  expect(new Drafts("foo").get("bar:baz")).toBe("two");
  const drafts = new Drafts("fields");
  drafts.set(draftKey("a:b", "c"), "one");
  drafts.set(draftKey("a", "b:c"), "two");
  expect(drafts.get(draftKey("a:b", "c"))).toBe("one");
  expect(drafts.get(draftKey("a", "b:c"))).toBe("two");
});

test("memory overrides storage after failed writes until a successful write", async () => {
  const drafts = new Drafts("comments");
  const key = "kit-ui:draft:comments:a";
  drafts.set("a", "old");
  const save = storage.setItem;
  const remove = storage.removeItem;
  storage.setItem = () => {
    throw new Error("blocked");
  };
  storage.removeItem = () => {
    throw new Error("blocked");
  };
  drafts.set("a", "new");
  expect(drafts.get("a")).toBe("new");
  drafts.discard("a");
  expect(drafts.get("a")).toBeUndefined();
  storage.setItem = save;
  storage.removeItem = remove;
  drafts.set("a", "saved");
  storage.setItem(key, "later external edit");
  expect(drafts.get("a")).toBe("later external edit");

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("denied");
    },
  });
  expect(drafts.get("missing")).toBeUndefined();
  drafts.set("a", "memory");
  expect(drafts.get("a")).toBe("memory");
  expect(await drafts.send("a", () => {})).toBe(true);
  drafts.set("a", "stale");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  storage.setItem(key, "other tab");
  windowEvents.dispatchEvent(Object.assign(new Event("storage"), { key }));
  expect(drafts.get("a")).toBe("stale");
  drafts.discard("a");
  expect(drafts.get("a")).toBeUndefined();
});
