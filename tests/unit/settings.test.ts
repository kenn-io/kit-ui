import { afterEach, beforeEach, expect, test } from "bun:test";
import { Setting, jsonCodec } from "../../src/lib/utils/settings.svelte";

Reflect.set(
  globalThis,
  "$state",
  Object.assign((value: unknown) => value, { raw: (v: unknown) => v }),
);
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const originalSession = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
let values: Map<string, string>;

function install(storage: Partial<Storage>) {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
}

beforeEach(() => {
  values = new Map();
  install({
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  });
});

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
  if (originalSession) Object.defineProperty(globalThis, "sessionStorage", originalSession);
  else Reflect.deleteProperty(globalThis, "sessionStorage");
});

const sizes = ["small", "large"] as const;
type Size = (typeof sizes)[number];
const isSize = (value: unknown): value is Size => sizes.some((size) => size === value);
const open = () => new Setting<Size>("size", "small", jsonCodec(isSize));

test("a saved value comes back in a new setting, and reset returns the default", () => {
  const setting = open();
  expect(setting.value).toBe("small");
  setting.set("large");
  expect(open().value).toBe("large");
  setting.reset();
  expect(setting.value).toBe("small");
  expect(values.has("size")).toBe(false);
});

test.each(['"huge"', "large", "{", "7", ""])("a stored %p shows the default", (text) => {
  values.set("size", text);
  expect(open().value).toBe("small");
});

test("a stored null survives when it is a valid value and the default is not null", () => {
  const nullable = () =>
    new Setting<string | null>(
      "sort",
      "name",
      jsonCodec((value): value is string | null => value === null || typeof value === "string"),
    );
  nullable().set(null);
  expect(nullable().value).toBeNull();
});

test("a plain-text codec reads and writes the text as is", () => {
  const codec = {
    parse: (text: string) => (text === "on" ? true : text === "off" ? false : undefined),
  };
  values.set("flag", "on");
  const setting = new Setting<boolean | null>("flag", null, {
    ...codec,
    format: (value) => (value ? "on" : "off"),
  });
  expect(setting.value).toBe(true);
  setting.set(false);
  expect(values.get("flag")).toBe("off");
});

test("blocked storage keeps the choice for the visit", () => {
  const blocked = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  install({ getItem: blocked, setItem: blocked, removeItem: blocked });
  const setting = open();
  expect(setting.value).toBe("small");
  setting.set("large");
  expect(setting.value).toBe("large");
  setting.reset();
  expect(setting.value).toBe("small");
});

test("no storage at all keeps the choice for the visit", () => {
  Reflect.deleteProperty(globalThis, "localStorage");
  const setting = open();
  setting.set("large");
  expect(setting.value).toBe("large");
});

test("a per-tab setting lives in session storage and leaves local storage alone", () => {
  const tab = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => tab.get(key) ?? null,
      removeItem: (key: string) => {
        tab.delete(key);
      },
      setItem: (key: string, value: string) => {
        tab.set(key, value);
      },
    },
  });
  const tabSetting = () =>
    new Setting<Size>("size", "small", jsonCodec(isSize), { storage: "session" });
  values.set("size", '"large"');
  const setting = tabSetting();
  expect(setting.value).toBe("small");
  setting.set("large");
  setting.set("small");
  expect(tab.get("size")).toBe('"small"');
  expect(values.get("size")).toBe('"large"');
  tab.set("size", '"large"');
  expect(tabSetting().value).toBe("large");
  setting.reset();
  expect(tab.has("size")).toBe(false);
  expect(values.has("size")).toBe(true);
});

test("blocked session storage keeps a per-tab choice for the visit", () => {
  const blocked = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: blocked, setItem: blocked, removeItem: blocked },
  });
  const setting = new Setting<Size>("size", "small", jsonCodec(isSize), { storage: "session" });
  setting.set("large");
  expect(setting.value).toBe("large");
  expect(values.has("size")).toBe(false);
});

function otherTab(key: string | null, newValue: string | null) {
  const event = new Event("storage");
  Object.assign(event, { key, newValue, storageArea: globalThis.localStorage });
  globalThis.dispatchEvent(event);
}

test("a change in another tab updates the value and tells the owner", () => {
  const seen: Size[] = [];
  const setting = new Setting<Size>("size", "small", jsonCodec(isSize), {
    onExternalChange: () => seen.push(setting.value),
  });
  values.set("size", '"large"');
  otherTab("size", '"large"');
  expect(setting.value).toBe("large");
  values.set("size", '"huge"');
  otherTab("size", '"huge"');
  expect(setting.value).toBe("small");
  expect(seen).toEqual(["large", "small"]);
});

test("a delayed change event does not overwrite a newer save in this tab", () => {
  const setting = open();
  setting.set("large");
  otherTab("size", '"small"');
  expect(setting.value).toBe("large");
});

test("a delayed clear event does not overwrite a newer save in this tab", () => {
  const setting = open();
  setting.set("large");
  otherTab(null, null);
  expect(setting.value).toBe("large");
});

test("a delayed removal event does not overwrite a newer save in this tab", () => {
  const setting = open();
  setting.set("large");
  otherTab("size", null);
  expect(setting.value).toBe("large");
});

test("a failed write keeps the choice through an event, until another tab stores something new", () => {
  const full = () => {
    throw new DOMException("full", "QuotaExceededError");
  };
  values.set("size", '"small"');
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: full,
  };
  install(storage);
  const seen: string[] = [];
  const setting = new Setting<string>(
    "size",
    "small",
    jsonCodec((value): value is string => typeof value === "string"),
    { onExternalChange: () => seen.push(setting.value) },
  );
  expect(setting.set("large")).toBe(false);
  otherTab("size", '"small"');
  expect(setting.value).toBe("large");
  expect(seen).toEqual([]);
  values.set("size", '"medium"');
  otherTab("size", '"medium"');
  expect(setting.value).toBe("medium");
  expect(seen).toEqual(["medium"]);
});

test("a failed reset keeps the default through an event, until another tab stores something new", () => {
  values.set("size", '"large"');
  const setting = open();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: () => {
      throw new DOMException("blocked", "SecurityError");
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  install(storage);
  setting.reset();
  expect(setting.value).toBe("small");
  otherTab("size", '"large"');
  expect(setting.value).toBe("small");
});

test("another tab's change to a different key or to session storage is ignored", () => {
  const setting = open();
  setting.set("large");
  values.set("size", '"small"');
  otherTab("other", "x");
  const event = new Event("storage");
  Object.assign(event, { key: "size", newValue: '"small"', storageArea: {} });
  globalThis.dispatchEvent(event);
  expect(setting.value).toBe("large");
});

test("clearing storage in another tab returns every setting to its default", () => {
  const a = open();
  const b = new Setting<Size>("size-b", "large", jsonCodec(isSize));
  a.set("large");
  b.set("small");
  values.clear();
  otherTab(null, null);
  expect(a.value).toBe("small");
  expect(b.value).toBe("large");
});

test("a per-tab setting ignores other tabs", () => {
  const tab = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => tab.get(key) ?? null,
      removeItem: (key: string) => tab.delete(key),
      setItem: (key: string, value: string) => tab.set(key, value),
    },
  });
  const setting = new Setting<Size>("size", "small", jsonCodec(isSize), { storage: "session" });
  values.set("size", '"large"');
  otherTab("size", '"large"');
  expect(setting.value).toBe("small");
});

test("a blocked-storage choice survives events for other keys", () => {
  const blocked = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  install({ getItem: blocked, setItem: blocked, removeItem: blocked });
  const setting = open();
  setting.set("large");
  const event = new Event("storage");
  Object.assign(event, { key: "other", newValue: "x", storageArea: globalThis.localStorage });
  globalThis.dispatchEvent(event);
  expect(setting.value).toBe("large");
});

test("a replaced setting can be collected while the listener stays shared", async () => {
  let adds = 0;
  const add = globalThis.addEventListener.bind(globalThis);
  globalThis.addEventListener = ((...args: Parameters<typeof add>) => {
    if (args[0] === "storage") adds++;
    return add(...args);
  }) as typeof add;
  try {
    for (let i = 0; i < 50; i++) open();
    expect(adds).toBeLessThanOrEqual(1);
    Bun.gc(true);
    await Promise.resolve();
    otherTab("size", '"large"');
  } finally {
    globalThis.addEventListener = add;
  }
});

function spyOnWeakRefs() {
  const Real = globalThis.WeakRef;
  const made: { dead: boolean; derefs: number }[] = [];
  class Spy<T extends WeakKey> {
    #inner: WeakRef<T>;
    #state = { dead: false, derefs: 0 };
    constructor(target: T) {
      this.#inner = new Real(target);
      made.push(this.#state);
    }
    deref(): T | undefined {
      this.#state.derefs++;
      return this.#state.dead ? undefined : this.#inner.deref();
    }
  }
  globalThis.WeakRef = Spy as unknown as typeof WeakRef;
  return { made, restore: () => (globalThis.WeakRef = Real) };
}

test("a server has no storage events, so settings are not tracked", () => {
  const spy = spyOnWeakRefs();
  const add = Object.getOwnPropertyDescriptor(globalThis, "addEventListener");
  Reflect.deleteProperty(globalThis, "addEventListener");
  try {
    open();
    expect(spy.made).toHaveLength(0);
  } finally {
    if (add) Object.defineProperty(globalThis, "addEventListener", add);
    spy.restore();
  }
});

test("registering a setting drops the references to collected ones", () => {
  const spy = spyOnWeakRefs();
  try {
    open();
    const [first] = spy.made;
    first!.dead = true;
    const before = first!.derefs;
    open();
    expect(first!.derefs).toBeGreaterThan(before);
    const after = first!.derefs;
    otherTab("size", '"large"');
    expect(first!.derefs).toBe(after);
  } finally {
    spy.restore();
  }
});
