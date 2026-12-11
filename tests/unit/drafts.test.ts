import { afterEach, beforeEach, expect, test } from "bun:test";
import { Drafts, draftKey } from "../../src/lib/utils/drafts.svelte";

Reflect.set(globalThis, "$state", (value: unknown) => value);
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
let values: Map<string, string>;
let storage: Storage;
let events: EventTarget;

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
  events = new EventTarget();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  Object.defineProperty(globalThis, "window", { configurable: true, value: events });
});

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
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
  expect(await drafts.send("a", () => {})).toBe(true);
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

test("failed writes and removals override old storage until a successful write", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "old");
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
  storage.setItem = (key, value) => {
    values.set(key, value);
  };
  storage.removeItem = (key) => {
    values.delete(key);
  };
  drafts.set("a", "saved");
  expect(new Drafts("comments").get("a")).toBe("saved");
});

test("handles a throwing storage getter and cross-tab updates", async () => {
  const drafts = new Drafts("comments");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("denied");
    },
  });
  drafts.set("a", "memory");
  expect(drafts.get("a")).toBe("memory");
  expect(await drafts.send("a", () => {})).toBe(true);
  drafts.set("a", "stale");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  storage.setItem("kit-ui:draft:comments:a", "other tab");
  const event = new Event("storage");
  Object.defineProperty(event, "key", { value: "kit-ui:draft:comments:a" });
  events.dispatchEvent(event);
  expect(drafts.get("a")).toBe("stale");
  drafts.discard("a");
  expect(drafts.get("a")).toBeUndefined();
});

test("delayed storage events preserve failed local writes until a successful write", () => {
  const drafts = new Drafts("comments");
  const key = "kit-ui:draft:comments:a";
  storage.setItem(key, "other tab earlier");
  const save = storage.setItem;
  storage.setItem = () => {
    throw new Error("quota");
  };
  drafts.set("a", "my newer longer edit");
  for (const eventKey of [key, null]) {
    const event = new Event("storage");
    Object.defineProperty(event, "key", { value: eventKey });
    events.dispatchEvent(event);
    expect(drafts.get("a")).toBe("my newer longer edit");
  }
  storage.setItem = save;
  drafts.set("a", "saved");
  storage.setItem(key, "later external edit");
  const event = new Event("storage");
  Object.defineProperty(event, "key", { value: key });
  events.dispatchEvent(event);
  expect(drafts.get("a")).toBe("later external edit");
});
