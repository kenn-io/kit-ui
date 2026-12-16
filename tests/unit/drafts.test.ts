import { afterEach, beforeEach, expect, test } from "bun:test";
import { jsonCodec } from "../../src/lib/utils/settings.svelte";
import { Drafts, draftKey, type DraftCodec } from "../../src/lib/utils/drafts.svelte";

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

test("custom string codecs control validation, empty values, and failed send merging", async () => {
  const codec: DraftCodec<string> = {
    parse: (text) => (text.startsWith("valid:") ? text.slice(6) : undefined),
    format: (text) => `valid:${text}`,
    isEmpty: (text) => text.trim() === "",
    merge: (failed, newer) => `${failed}|${newer}`,
  };
  const drafts = new Drafts("custom-text", { codec });
  drafts.set("a", " ");
  expect(drafts.get("a")).toBeUndefined();
  storage.setItem("kit-ui:draft:custom-text:a", "invalid");
  expect(drafts.get("a")).toBeUndefined();
  drafts.set("a", "first");
  expect(drafts.get("a")).toBe("first");
  await drafts
    .send("a", () => {
      drafts.set("a", "second");
      throw new Error("failed");
    })
    .catch(() => {});
  expect(drafts.get("a")).toBe("first|second");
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
  expect(
    await drafts
      .send("a", () => Promise.reject(new Error("failed alone")))
      .catch((error: Error) => error.message),
  ).toBe("failed alone");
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
  const save = storage.setItem.bind(storage);
  const remove = storage.removeItem.bind(storage);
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

type Chat = { text: string; images: string[] };
const isChat = (value: unknown): value is Chat => {
  if (typeof value !== "object" || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft["text"] === "string" &&
    Array.isArray(draft["images"]) &&
    draft["images"].every((image) => typeof image === "string")
  );
};
const codec = {
  ...jsonCodec(isChat),
  isEmpty: (draft: Chat) => !draft.text && draft.images.length === 0,
  merge: (failed: Chat, newer: Chat): Chat => ({
    text: [failed.text, newer.text].filter(Boolean).join("\n"),
    images: [...failed.images, ...newer.images],
  }),
};

test("structured drafts persist and validate", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  drafts.set("a", { text: "", images: ["image"] });
  expect(new Drafts<Chat>("chat", { codec }).get("a")).toEqual({ text: "", images: ["image"] });
  drafts.set("a", { text: "", images: [] });
  expect(drafts.get("a")).toBeUndefined();
  storage.setItem("kit-ui:draft:chat:a", "invalid");
  expect(drafts.get("a")).toBeUndefined();
  expect(await drafts.send("a", () => {})).toBe(false);
});

test("structured sends restore independent values after mutation", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const original = { text: "first", images: ["one", "two"] };
  drafts.set("a", original);
  let reject!: (error: Error) => void;
  const sending = drafts.send("a", (value) => {
    expect(value).toEqual(original);
    value.images.shift();
    return new Promise((_, fail) => {
      reject = fail;
    });
  });
  expect(drafts.get("a")).toBeUndefined();
  drafts.set("a", { text: "second", images: ["three"] });
  reject(new Error("failed"));
  expect(await sending.catch((error: Error) => error.message)).toBe("failed");
  expect(drafts.get("a")).toEqual({ text: "first\nsecond", images: ["one", "two", "three"] });
});

test("blocked storage holds structured snapshots", () => {
  storage.setItem = () => {
    throw new Error("blocked");
  };
  storage.removeItem = () => {
    throw new Error("blocked");
  };
  const drafts = new Drafts<Chat>("chat", { codec });
  const original = { text: "first", images: ["one"] };
  drafts.set("a", original);
  original.images.push("changed");
  drafts.get("a")?.images.push("changed");
  expect(drafts.get("a")).toEqual({ text: "first", images: ["one"] });
  drafts.discard("a");
  expect(drafts.get("a")).toBeUndefined();
});

test("moves and merges drafts, including structured values", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "moved");
  expect(drafts.move("a", "a")).toBe(true);
  expect(drafts.get("a")).toBe("moved");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  expect(new Drafts("comments").get("b")).toBe("moved");
  drafts.set("a", "first");
  drafts.move("a", "b");
  expect(drafts.get("b")).toBe("first\nmoved");

  const chat = new Drafts<Chat>("chat", { codec });
  chat.set("a", { text: "first", images: ["one"] });
  chat.set("b", { text: "second", images: ["two"] });
  chat.move("a", "b");
  expect(chat.get("b")).toEqual({ text: "first\nsecond", images: ["one", "two"] });
});

test("moves pending sends through multiple keys and restores failures at the current key", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "sent");
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.sending("a")).toBe(false);
  expect(drafts.sending("b")).toBe(true);
  drafts.move("b", "c");
  drafts.set("c", "newer");
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  expect(drafts.get("a")).toBeUndefined();
  expect(drafts.get("b")).toBeUndefined();
  expect(drafts.get("c")).toBe("sent\nnewer");
  expect(drafts.sending("c")).toBe(false);
  drafts.move("c", "d");
  expect(drafts.get("d")).toBe("sent\nnewer");
});

test("moving a successful send preserves newer text", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "sent");
  let resolve!: () => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise<void>((done) => {
        resolve = done;
      }),
  );
  drafts.move("a", "b");
  drafts.set("b", "newer");
  resolve();
  expect(await send).toBe(true);
  expect(drafts.sending("b")).toBe(false);
  expect(drafts.get("b")).toBe("newer");
});

test("moves onto a pending send but refuses to combine two pending sends", async () => {
  const drafts = new Drafts("comments");
  drafts.set("b", "sent b");
  let resolveB!: () => void;
  const sendB = drafts.send(
    "b",
    () =>
      new Promise<void>((done) => {
        resolveB = done;
      }),
  );
  drafts.set("a", "moved");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.sending("b")).toBe(true);
  expect(drafts.get("b")).toBe("moved");
  drafts.set("a", "sent a");
  let resolveA!: () => void;
  const sendA = drafts.send(
    "a",
    () =>
      new Promise<void>((done) => {
        resolveA = done;
      }),
  );
  drafts.set("a", "new a");
  expect(drafts.move("a", "b")).toBe(false);
  expect(drafts.get("a")).toBe("new a");
  expect(drafts.get("b")).toBe("moved");
  expect(drafts.sending("a")).toBe(true);
  expect(drafts.sending("b")).toBe(true);
  resolveA();
  resolveB();
  await Promise.all([sendA, sendB]);
});

test("moves drafts in memory when storage is blocked", () => {
  storage.setItem = () => {
    throw new Error("blocked");
  };
  storage.removeItem = () => {
    throw new Error("blocked");
  };
  const drafts = new Drafts("comments");
  drafts.set("a", "text");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  expect(drafts.get("b")).toBe("text");
  expect(new Drafts("comments").get("b")).toBeUndefined();
});

test("sending a quota-blocked moved draft does not resurrect the source", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "text");
  const save = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (values.has("kit-ui:draft:comments:a")) throw new Error("quota");
    save(key, value);
  };
  expect(drafts.move("a", "b")).toBe(true);
  expect(await drafts.send("b", () => {})).toBe(true);
  const reloaded = new Drafts("comments");
  expect(reloaded.get("a")).toBeUndefined();
  expect(reloaded.get("b")).toBeUndefined();
});

test("resending a restored draft preserves an unreadable stored destination", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  drafts.set("a", { text: "sent", images: [] });
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  expect(drafts.move("a", "b")).toBe(true);
  const key = "kit-ui:draft:chat:b";
  storage.setItem(key, '{"version":2}');
  reject(new Error("failed"));
  await send.catch(() => {});
  expect(await drafts.send("b", () => {})).toBe(true);
  expect(storage.getItem(key)).toBe('{"version":2}');
});

test("frees the source to persist a move that exceeds storage quota", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "text");
  const save = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (values.has("kit-ui:draft:comments:a")) throw new Error("quota");
    save(key, value);
  };
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  expect(drafts.get("b")).toBe("text");
  const reloaded = new Drafts("comments");
  expect(reloaded.get("a")).toBeUndefined();
  expect(reloaded.get("b")).toBe("text");
});

test("repeating a blocked move preserves the in-memory destination", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "text");
  storage.setItem = () => {
    throw new Error("quota");
  };
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("b")).toBe("text");
  expect(new Drafts("comments").get("a")).toBeUndefined();
});

test("refuses to move codec-rejected stored drafts without changing either key", () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const a = "kit-ui:draft:chat:a";
  const b = "kit-ui:draft:chat:b";
  drafts.set("b", { text: "destination", images: [] });
  storage.setItem(a, "invalid source");
  const destination = storage.getItem(b);
  expect(drafts.move("a", "b")).toBe(false);
  expect(storage.getItem(a)).toBe("invalid source");
  expect(storage.getItem(b)).toBe(destination);
  drafts.set("a", { text: "source", images: [] });
  storage.setItem(b, "invalid destination");
  const source = storage.getItem(a);
  expect(drafts.move("a", "b")).toBe(false);
  expect(storage.getItem(a)).toBe(source);
  expect(storage.getItem(b)).toBe("invalid destination");
  drafts.discard("a");
  expect(drafts.move("a", "b")).toBe(true);
  expect(storage.getItem(b)).toBe("invalid destination");
});

test("refuses to move a pending send onto a codec-rejected destination", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const sent = { text: "sent", images: ["one"] };
  drafts.set("a", sent);
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  storage.setItem("kit-ui:draft:chat:b", "invalid destination");
  expect(drafts.move("a", "b")).toBe(false);
  expect(drafts.sending("a")).toBe(true);
  expect(drafts.sending("b")).toBe(false);
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  expect(drafts.get("a")).toEqual(sent);
  expect(storage.getItem("kit-ui:draft:chat:b")).toBe("invalid destination");
});

test("preserves an unreadable destination when a moved send fails", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const sent = { text: "sent", images: ["one"] };
  drafts.set("a", sent);
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  expect(drafts.move("a", "b")).toBe(true);
  const key = "kit-ui:draft:chat:b";
  storage.setItem(key, '{"version":2}');
  windowEvents.dispatchEvent(Object.assign(new Event("storage"), { key }));
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  expect(storage.getItem(key)).toBe('{"version":2}');
  expect(drafts.get("b")).toEqual(sent);
});

test("refuses to move onto a restored draft masking unreadable storage", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const sent = { text: "sent", images: ["one"] };
  const source = { text: "source", images: ["two"] };
  drafts.set("b", sent);
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "b",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  const key = "kit-ui:draft:chat:b";
  storage.setItem(key, '{"version":2}');
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  drafts.set("a", source);
  expect(drafts.move("a", "b")).toBe(false);
  expect(drafts.get("a")).toEqual(source);
  expect(drafts.get("b")).toEqual(sent);
  expect(storage.getItem(key)).toBe('{"version":2}');
});

test("restores a moved failed send before newer source and destination drafts", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "sent");
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  drafts.set("a", "typed-a");
  drafts.set("b", "existing-b");
  expect(drafts.move("a", "b")).toBe(true);
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  expect(drafts.get("b")).toBe("sent\ntyped-a\nexisting-b");
});

test("restores a moved pending send when storage is blocked", async () => {
  storage.setItem = () => {
    throw new Error("blocked");
  };
  storage.removeItem = () => {
    throw new Error("blocked");
  };
  const drafts = new Drafts("comments");
  drafts.set("a", "sent");
  let reject!: (error: Error) => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  drafts.set("a", "newer");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.sending("b")).toBe(true);
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  expect(drafts.get("a")).toBeUndefined();
  expect(drafts.get("b")).toBe("sent\nnewer");
  expect(drafts.sending("b")).toBe(false);
});

function checkDraftTypes() {
  // @ts-expect-error Structured drafts require a codec.
  new Drafts<Chat>("chat");
  // @ts-expect-error Narrow string drafts require a codec.
  new Drafts<"a" | "b">("narrow");
}
void checkDraftTypes;
