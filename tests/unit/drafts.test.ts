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
  // Discarding this tab's text uncovers the other tab's, which nobody discarded.
  drafts.discard("a");
  expect(drafts.get("a")).toBe("other tab");
  drafts.discard("a");
  expect(drafts.get("a")).toBeUndefined();
});

test("sending text held in memory keeps newer text another tab stored", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "short");
  const save = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error("quota");
  };
  drafts.set("a", "too long for the space left");
  drafts.set("a", "too long for the space left, edited");
  storage.setItem = save;
  const otherTab = new Drafts("comments");
  otherTab.set("a", "from the other tab");

  let sent = "";
  await drafts.send("a", (text) => (sent = text));

  expect(sent).toBe("too long for the space left, edited");
  expect(new Drafts("comments").get("a")).toBe("from the other tab");
  expect(drafts.get("a")).toBe("from the other tab");
});

test("sending text held in memory clears this tab's own older stored text", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "short");
  const save = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error("quota");
  };
  drafts.set("a", "too long for the space left");
  storage.setItem = save;

  await drafts.send("a", () => {});

  expect(drafts.get("a")).toBeUndefined();
  expect(new Drafts("comments").get("a")).toBeUndefined();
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

test("restores a failed send at its new key", async () => {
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
  reject(new Error("failed"));
  expect(await send.catch((error: Error) => error.message)).toBe("failed");
  expect(drafts.get("b")).toBe("sent");
  expect(drafts.sending("b")).toBe(false);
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
  drafts.set("a", "sent");
  let resolve!: () => void;
  const successfulSend = drafts.send(
    "a",
    () =>
      new Promise<void>((done) => {
        resolve = done;
      }),
  );
  drafts.move("a", "b");
  drafts.set("b", "newer");
  resolve();
  expect(await successfulSend).toBe(true);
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
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  expect(drafts.get("b")).toBe("text");
});

test("an empty list and a list with one empty id get different keys", () => {
  expect(draftKey()).toBe("");
  expect(draftKey("")).not.toBe(draftKey());
  expect(draftKey("")).not.toBe(draftKey("%"));
  expect(draftKey("", "")).toBe(":");
});

test("send refuses when the draft is not the text on screen", async () => {
  const editor = new Drafts("comments");
  const other = new Drafts("comments");
  editor.set("a", "First note");
  other.set("a", "Revised note");

  const sent: string[] = [];
  const save = (text: string) => void sent.push(text);
  expect(await editor.send("a", save, "First note")).toBe(false);
  // Pressing Send again does not count as having seen the other text.
  expect(await editor.send("a", save, "First note")).toBe(false);
  expect(sent).toEqual([]);
  expect(editor.get("a")).toBe("Revised note");
  expect(await editor.send("a", save, "Revised note")).toBe(true);
  expect(sent).toEqual(["Revised note"]);

  // An empty editor does not send a draft written elsewhere either.
  other.set("b", "Written elsewhere");
  expect(await editor.send("b", save, "")).toBe(false);
  expect(editor.get("b")).toBe("Written elsewhere");

  // Text restored or moved since the editor last read the draft counts too.
  editor.set("c", "first");
  const failing = editor.send("c", async () => {
    editor.set("c", "second");
    throw new Error("offline");
  });
  await expect(failing).rejects.toThrow("offline");
  expect(await editor.send("c", save, "second")).toBe(false);
  expect(editor.get("c")).toBe("first\nsecond");
});

test("send compares structured drafts by value", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  drafts.set("a", { text: "hello", images: ["one"] });
  expect(await drafts.send("a", () => {}, { text: "hello", images: [] })).toBe(false);
  expect(await drafts.send("a", () => {}, { images: ["one"], text: "hello" })).toBe(true);
  drafts.set("a", { text: "hello", images: ["one", "two"] });
  expect(await drafts.send("a", () => {}, { text: "hello", images: ["two", "one"] })).toBe(false);
});

test("send saves the draft that it compared with the text on screen", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "on screen");
  // Another tab writes at the moment this one sends.
  const read = storage.getItem.bind(storage);
  let reads = 0;
  storage.getItem = (key) => (reads++ === 0 ? "from another tab" : read(key));
  const sent: string[] = [];
  expect(await drafts.send("a", (text) => void sent.push(text), "on screen")).toBe(false);
  expect(sent).toEqual([]);
});

test("moving text held in memory keeps newer text another tab stored", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "short");
  const save = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error("quota");
  };
  drafts.set("a", "too long for the space left");
  storage.setItem = save;
  new Drafts("comments").set("a", "from the other tab");

  expect(drafts.move("a", "b")).toBe(true);
  for (const store of [drafts, new Drafts("comments")]) {
    expect(store.get("a")).toBe("from the other tab");
    expect(store.get("b")).toBe("too long for the space left");
  }
});

test("send accepts the value that get returned, also when parsing tidies it", async () => {
  const trimming: DraftCodec<string> = {
    parse: (text) => text.trim(),
    format: (text) => text,
    isEmpty: (text) => text === "",
    merge: (failed, newer) => `${failed} ${newer}`,
  };
  const drafts = new Drafts("tidy", { codec: trimming });
  drafts.set("a", " padded ");
  expect(await drafts.send("a", () => {}, drafts.get("a"))).toBe(true);
  // The value as the user typed it is that draft too.
  drafts.set("a", " padded ");
  expect(await drafts.send("a", () => {}, " padded ")).toBe(true);

  const oneNewline = { ...trimming, parse: (text: string) => text.replace(/\n$/, "") };
  const lines = new Drafts("lines", { codec: oneNewline });
  lines.set("a", "Example\n\n");
  const shown = lines.get("a");
  new Drafts("lines", { codec: oneNewline }).set("b", "Example");
  expect(await lines.send("b", () => {}, shown)).toBe(false);
  expect(await lines.send("a", () => {}, shown)).toBe(true);

  // A failed send and a move leave the stored text as it was, so that reading
  // it again gives the same value.
  lines.set("a", "Example\n\n");
  await expect(lines.send("a", () => Promise.reject(new Error("offline")))).rejects.toThrow();
  expect(lines.get("a")).toBe("Example\n");
  expect(lines.move("a", "c")).toBe(true);
  const sent: string[] = [];
  expect(await lines.send("c", (text) => void sent.push(text), shown)).toBe(true);
  expect(sent).toEqual(["Example\n"]);
});

test("send tells apart drafts that a codec would write the same way", async () => {
  const codec: DraftCodec<string> = {
    parse: (text) => text,
    format: (text) => text.replace(/\n$/, ""),
    isEmpty: (text) => text === "",
    merge: (failed, newer) => failed + newer,
  };
  const drafts = new Drafts("lines", { codec });
  new Drafts("lines", { codec }).set("a", "Example\n\n");
  expect(await drafts.send("a", () => {}, "Example")).toBe(false);
  expect(await drafts.send("a", () => {}, drafts.get("a"))).toBe(true);
});

test("send compares dates, lists of entries, and class instances by value", async () => {
  class Recipient {
    constructor(readonly name: string) {}
  }
  type Scheduled = { when: Date; labels: Map<string, number>; to: Recipient; body: string };
  type Stored = { when: string; labels: [string, number][]; to: string; body: string };
  const scheduled = (day: number, count: number, name: string): Scheduled => ({
    when: new Date(Date.UTC(2030, 0, day)),
    labels: new Map([["a", count]]),
    to: new Recipient(name),
    body: "hello",
  });
  const drafts = new Drafts<Scheduled>("scheduled", {
    codec: {
      format: ({ when, labels, to, body }) =>
        JSON.stringify({ when, labels: [...labels], to: to.name, body }),
      // Fields in another order than `format` has them.
      parse: (text) => {
        const { when, labels, to, body } = JSON.parse(text) as Stored;
        return { body, to: new Recipient(to), labels: new Map(labels), when: new Date(when) };
      },
      isEmpty: () => false,
      merge: (failed) => failed,
    },
  });
  const codecText = values.get.bind(values, "kit-ui:draft:scheduled:a");
  drafts.set("a", scheduled(1, 1, "Ada"));
  // Written differently, so that only the values themselves are the same.
  storage.setItem("kit-ui:draft:scheduled:a", `${codecText()} `);
  for (const other of [scheduled(2, 1, "Ada"), scheduled(1, 2, "Ada"), scheduled(1, 1, "Bo")]) {
    expect(await drafts.send("a", () => {}, other)).toBe(false);
  }
  expect(await drafts.send("a", () => {}, drafts.get("a"))).toBe(true);
});

test("send sees a change in a field that a class keeps out of sight", async () => {
  // As with a class whose fields are `$state`.
  class Memo {
    #body: string;
    constructor(
      readonly id: string,
      body: string,
    ) {
      this.#body = body;
    }
    get body(): string {
      return this.#body;
    }
  }
  const drafts = new Drafts<Memo>("memos", {
    codec: {
      format: ({ id, body }) => JSON.stringify({ id, body }),
      parse: (text) => {
        const { id, body } = JSON.parse(text) as { id: string; body: string };
        return new Memo(id, body);
      },
      isEmpty: ({ body }) => body === "",
      merge: (failed) => failed,
    },
  });
  drafts.set("a", new Memo("1", "Other tab"));
  expect(await drafts.send("a", () => {}, new Memo("1", "Shown"))).toBe(false);
  expect(await drafts.send("a", () => {}, new Memo("1", "Other tab"))).toBe(true);
});

test("send refuses a changed draft when a codec adds to what jsonCodec writes", async () => {
  const json = jsonCodec(isChat);
  const drafts = new Drafts<Chat>("versioned", {
    codec: {
      ...codec,
      format: (value) => `v1:${json.format(value)}`,
      parse: (text) => json.parse(text.slice(3)),
    },
  });
  drafts.set("a", { text: "stored", images: [] });
  expect(await drafts.send("a", () => {}, { text: "shown", images: [] })).toBe(false);
  expect(await drafts.send("a", () => {}, drafts.get("a"))).toBe(true);
});

test("send tells apart texts that would be the same as JSON", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", '{"b": 1, "a": 2}');
  expect(await drafts.send("a", () => {}, '{"a": 2, "b": 1}')).toBe(false);

  const plain = new Drafts<{ body: string }>("plain", {
    codec: {
      format: ({ body }) => body,
      parse: (body) => ({ body }),
      isEmpty: ({ body }) => body === "",
      merge: (failed) => failed,
    },
  });
  plain.set("a", { body: "1.0" });
  expect(await plain.send("a", () => {}, { body: "1" })).toBe(false);
  plain.set("a", { body: "[1.0]" });
  expect(await plain.send("a", () => {}, { body: "[1]" })).toBe(false);

  // The same format, put in the place of the one that jsonCodec has.
  const adapted = new Drafts<Chat>("adapted", {
    codec: { ...codec, format: ({ text }) => text, parse: (text) => ({ text, images: [] }) },
  });
  adapted.set("a", { text: "[1.0]", images: [] });
  expect(await adapted.send("a", () => {}, { text: "[1]", images: [] })).toBe(false);

  // A class whose text is out of sight, as with a `$state` field.
  class Snippet {
    #body: string;
    constructor(body: string) {
      this.#body = body;
    }
    get body(): string {
      return this.#body;
    }
  }
  const snippets = new Drafts<Snippet>("snippets", {
    codec: {
      format: ({ body }) => body,
      parse: (body) => new Snippet(body),
      isEmpty: ({ body }) => body === "",
      merge: (failed) => failed,
    },
  });
  snippets.set("a", new Snippet("[1.0]"));
  expect(await snippets.send("a", () => {}, new Snippet("[1]"))).toBe(false);
  expect(await snippets.send("a", () => {}, new Snippet("[1.0]"))).toBe(true);
});

test("send looks at each part of a nested draft only a few times", async () => {
  type Node = { children: Node[]; text?: string };
  let reads = 0;
  const leaf: Node = {
    children: [],
    get text() {
      reads += 1;
      return "x";
    },
  };
  const nest = (depth: number, inner: Node): Node =>
    depth === 0 ? inner : { children: [nest(depth - 1, inner)] };
  const drafts = new Drafts<Node>("nested", {
    codec: {
      ...jsonCodec((value): value is Node => typeof value === "object"),
      isEmpty: () => false,
      merge: (failed) => failed,
    },
  });
  drafts.set("a", { ...nest(12, leaf), text: "subject" });
  reads = 0;
  expect(await drafts.send("a", () => {}, { text: "subject", ...nest(12, leaf) })).toBe(true);
  expect(reads).toBeLessThan(10);
});

test("an editor that shows no draft does not send one from another tab", async () => {
  const drafts = new Drafts("comments");
  const shown = drafts.get("a");
  new Drafts("comments").set("a", "Written elsewhere");
  expect(await drafts.send("a", () => {}, shown)).toBe(false);
  expect(drafts.get("a")).toBe("Written elsewhere");
});

test("a codec can keep a draft whose stored text is empty", () => {
  const cleared: DraftCodec<string> = {
    parse: (text) => text,
    format: (text) => text,
    isEmpty: () => false,
    merge: (failed, newer) => failed + newer,
  };
  const drafts = new Drafts("cleared", { codec: cleared });
  drafts.set("a", "");
  expect(new Drafts("cleared", { codec: cleared }).get("a")).toBe("");
  expect(drafts.move("a", "b")).toBe(true);
  expect(new Drafts("cleared", { codec: cleared }).get("b")).toBe("");
  expect(drafts.get("a")).toBeUndefined();
});

test("a move leaves text that another tab stored under the new key", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "moved");
  const save = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error("quota");
  };
  drafts.set("b", "too long for the space left");
  storage.setItem = save;
  new Drafts("comments").set("b", "from the other tab");

  expect(drafts.move("a", "b")).toBe(false);
  expect(drafts.get("a")).toBe("moved");
  expect(drafts.get("b")).toBe("too long for the space left");
  expect(new Drafts("comments").get("b")).toBe("from the other tab");
});

test("a failed send leaves text that another tab stored meanwhile", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "sent");
  const save = storage.setItem.bind(storage);
  const send = drafts.send("a", async () => {
    storage.setItem = () => {
      throw new Error("quota");
    };
    drafts.set("a", "typed");
    storage.setItem = save;
    new Drafts("comments").set("a", "from the other tab");
    throw new Error("offline");
  });
  await expect(send).rejects.toThrow("offline");
  expect(drafts.get("a")).toBe("sent\ntyped");
  expect(drafts.inMemoryOnly("a")).toBe(true);
  expect(new Drafts("comments").get("a")).toBe("from the other tab");
});

/** Lets storage hold this many characters of drafts in all. */
function limitStorage(characters: number): void {
  storage.setItem = (key, value) => {
    const others = [...values].filter(([name]) => name !== key).map(([, text]) => text);
    if ([...others, value].join("").length > characters) throw new Error("quota");
    values.set(key, value);
  };
}

test("a draft and pending send move when storage holds only one copy", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "sent");
  const send = drafts.send("a", async () => {
    throw new Error("offline");
  });
  drafts.set("a", "newer");
  limitStorage(5);
  expect(drafts.move("a", "b")).toBe(true);
  for (const store of [drafts, new Drafts("comments")]) {
    expect(store.get("a")).toBeUndefined();
    expect(store.get("b")).toBe("newer");
  }
  expect(await send.catch((error: Error) => error.message)).toBe("offline");
  expect(drafts.get("b")).toBe("sent\nnewer");
});

test("moving a draft too large to store also moves the last text that fit", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "short");
  limitStorage(5);
  drafts.set("a", "short and more");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  expect(drafts.get("b")).toBe("short and more");
  expect(drafts.inMemoryOnly("b")).toBe(true);
  const reloaded = new Drafts("comments");
  expect(reloaded.get("a")).toBeUndefined();
  expect(reloaded.get("b")).toBe("short");
  expect(reloaded.inMemoryOnly("b")).toBe(false);
});

test("a move merges the saved drafts when the destination grew too large to store", () => {
  const drafts = new Drafts("comments");
  limitStorage(3);
  drafts.set("a", "a");
  drafts.set("b", "b");
  drafts.set("b", "long");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("b")).toBe("a\nlong");
  expect(drafts.inMemoryOnly("b")).toBe(true);
  const reloaded = new Drafts("comments");
  expect(reloaded.get("a")).toBeUndefined();
  expect(reloaded.get("b")).toBe("a\nb");
});

test("a move in memory leaves another tab's draft under the old key", () => {
  const drafts = new Drafts("comments");
  limitStorage(5);
  drafts.set("a", "too long");
  new Drafts("comments").set("a", "other");
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBe("other");
  expect(drafts.get("b")).toBe("too long");
  expect(new Drafts("comments").get("b")).toBeUndefined();
});

test("a move leaves text written under the old key after it freed space", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "moved");
  limitStorage(9);
  const save = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    save(key, value);
    if (key === "kit-ui:draft:comments:b") save("kit-ui:draft:comments:a", "next");
  };
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("a")).toBe("next");
  expect(drafts.get("b")).toBe("moved");
});

test("a failed save during a move leaves another tab's replacement at the old key", () => {
  const drafts = new Drafts("comments");
  const other = new Drafts("comments");
  limitStorage(10);
  drafts.set("a", "moved");
  drafts.set("b", "there");
  const remove = storage.removeItem.bind(storage);
  storage.removeItem = (key) => {
    remove(key);
    if (key === "kit-ui:draft:comments:a") other.set("a", "newer");
  };
  const moved = drafts.move("a", "b");
  expect(other.get("a")).toBe("newer");
  expect(other.get("b")).toBe("there");
  expect(moved).toBe(true);
  expect(drafts.get("b")).toBe("moved\nthere");
  expect(drafts.inMemoryOnly("b")).toBe(true);
});

test("a codec writing during a merge cannot take the saved draft's space", () => {
  const other = new Drafts("other");
  const drafts = new Drafts("comments", {
    codec: {
      parse: (text) => text,
      format: (text) => text,
      isEmpty: (text) => !text,
      merge: (first, second) => {
        other.set("c", "c");
        return first + "\n" + second;
      },
    },
  });
  limitStorage(2);
  drafts.set("a", "a");
  drafts.set("b", "b");
  drafts.set("a", "long");
  expect(drafts.move("a", "b")).toBe(false);
  expect(new Drafts("comments").get("a")).toBe("a");
});

test("a move waits until the last saved text fits alongside the destination draft", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "a");
  drafts.set("b", "b");
  limitStorage(2);
  drafts.set("a", "long");
  expect(drafts.move("a", "b")).toBe(false);
  const before = new Drafts("comments");
  expect(before.get("a")).toBe("a");
  expect(before.get("b")).toBe("b");
  limitStorage(3);
  expect(drafts.move("a", "b")).toBe(true);
  expect(drafts.get("b")).toBe("long\nb");
  const after = new Drafts("comments");
  expect(after.get("a")).toBeUndefined();
  expect(after.get("b")).toBe("a\nb");
});

test("a move leaves the saved draft in place when storage refuses writes", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "saved");
  storage.setItem = () => {
    throw new Error("blocked");
  };
  expect(drafts.move("a", "b")).toBe(false);
  expect(new Drafts("comments").get("a")).toBe("saved");
});

test("a move that storage has no room for keeps both drafts", () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "moved");
  drafts.set("b", "there");
  limitStorage(10);
  expect(drafts.move("a", "b")).toBe(false);
  for (const store of [drafts, new Drafts("comments")]) {
    expect(store.get("a")).toBe("moved");
    expect(store.get("b")).toBe("there");
  }
});

test("inMemoryOnly tells that a reload would lose the draft", async () => {
  const drafts = new Drafts("comments");
  drafts.set("a", "sent text");
  expect(drafts.inMemoryOnly("a")).toBe(false);
  limitStorage(10);
  const send = drafts.send("a", async () => {
    drafts.set("a", "newer");
    throw new Error("offline");
  });
  await expect(send).rejects.toThrow("offline");
  expect(drafts.get("a")).toBe("sent text\nnewer");
  expect(drafts.inMemoryOnly("a")).toBe(true);
  drafts.set("a", "short");
  expect(drafts.inMemoryOnly("a")).toBe(false);
  expect(drafts.inMemoryOnly("missing")).toBe(false);
});

test("a move and a failed send leave a draft that the codec cannot read", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const newerFormat = '{"version":2,"body":"from a newer app"}';
  drafts.set("a", { text: "old app", images: [] });
  storage.setItem("kit-ui:draft:chat:b", newerFormat);
  expect(drafts.move("a", "b")).toBe(false);
  expect(drafts.get("a")).toEqual({ text: "old app", images: [] });
  expect(values.get("kit-ui:draft:chat:b")).toBe(newerFormat);

  const send = drafts.send("a", async () => {
    storage.setItem("kit-ui:draft:chat:a", newerFormat);
    throw new Error("offline");
  });
  await expect(send).rejects.toThrow("offline");
  expect(values.get("kit-ui:draft:chat:a")).toBe(newerFormat);
  expect(drafts.get("a")).toEqual({ text: "old app", images: [] });
  expect(drafts.inMemoryOnly("a")).toBe(true);

  // Typing over the recovered draft in a failed send does not either.
  storage.setItem = () => {
    throw new Error("quota");
  };
  const again = drafts.send("a", async () => {
    drafts.set("a", { text: "typed", images: [] });
    storage.setItem = (key, value) => void values.set(key, value);
    throw new Error("offline");
  });
  await expect(again).rejects.toThrow("offline");
  expect(values.get("kit-ui:draft:chat:a")).toBe(newerFormat);
  expect(drafts.get("a")).toEqual({ text: "old app\ntyped", images: [] });
  drafts.discard("d");

  // Nor does moving the recovered draft, moving onto it, or sending it again.
  drafts.set("c", { text: "another", images: [] });
  expect(drafts.move("a", "d")).toBe(false);
  expect(drafts.move("c", "a")).toBe(false);
  expect(drafts.get("c")).toEqual({ text: "another", images: [] });
  expect(drafts.get("a")).toEqual({ text: "old app\ntyped", images: [] });
  expect(await drafts.send("a", () => {})).toBe(true);
  expect(drafts.get("a")).toBeUndefined();
  expect(values.get("kit-ui:draft:chat:a")).toBe(newerFormat);
});

test("discarding a recovered draft leaves one that the codec cannot read", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const newerFormat = '{"version":2,"body":"from a newer app"}';
  drafts.set("a", { text: "old app", images: [] });
  const send = drafts.send("a", async () => {
    storage.setItem("kit-ui:draft:chat:a", newerFormat);
    throw new Error("offline");
  });
  await expect(send).rejects.toThrow("offline");
  drafts.discard("a");
  expect(drafts.get("a")).toBeUndefined();
  expect(values.get("kit-ui:draft:chat:a")).toBe(newerFormat);
});

test("a pending send does not move onto a draft that the codec cannot read", async () => {
  const drafts = new Drafts<Chat>("chat", { codec });
  const newerFormat = '{"version":2,"body":"from a newer app"}';
  drafts.set("a", { text: "sent", images: [] });
  storage.setItem("kit-ui:draft:chat:b", newerFormat);
  let reject!: (error: Error) => void;
  const send = drafts.send("a", () => new Promise((_, fail) => (reject = fail)));
  expect(drafts.move("a", "b")).toBe(false);
  reject(new Error("offline"));
  await expect(send).rejects.toThrow("offline");
  expect(drafts.get("a")).toEqual({ text: "sent", images: [] });
  expect(values.get("kit-ui:draft:chat:b")).toBe(newerFormat);
});

function checkDraftTypes() {
  // @ts-expect-error Structured drafts require a codec.
  new Drafts<Chat>("chat");
  // @ts-expect-error Narrow string drafts require a codec.
  new Drafts<"a" | "b">("narrow");
}
void checkDraftTypes;
