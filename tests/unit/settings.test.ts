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
