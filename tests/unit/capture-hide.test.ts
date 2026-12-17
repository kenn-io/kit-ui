import { describe, expect, test } from "bun:test";
import { plugin } from "bun";
import { readFile } from "node:fs/promises";
import type { Component } from "svelte";
import { compile } from "svelte/compiler";
import { render } from "svelte/server";

plugin({
  name: "compile-svelte-server",
  setup(build) {
    build.onLoad({ filter: /\.svelte$/ }, async (args) => {
      const source = await readFile(args.path, "utf8");
      const compiled = compile(source, { filename: args.path, generate: "server" });
      return { contents: compiled.js.code, loader: "js" };
    });
  },
});

describe("data-capture-hide", () => {
  test("RefreshControl hides only its age label from screenshots", async () => {
    const module: { default: Component<Record<string, unknown>> } =
      await import("../../src/lib/components/RefreshControl.svelte");
    const { body } = render(module.default, {
      props: { lastUpdatedAt: 0, onRefresh: () => {}, label: "Refresh sessions" },
    });
    const hidden = [...body.matchAll(/<[^>]*\bdata-capture-hide\b[^>]*>([^<]*)/g)];
    expect(hidden).toHaveLength(1);
    expect(hidden[0]?.[0]).toContain("kit-refresh-control__text");
    expect(hidden[0]?.[1]).toMatch(/^Updated /);
    expect(body).toContain('aria-label="Refresh sessions"');
  });
});
