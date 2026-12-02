import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

// The markdown pipeline highlights with Shiki's JavaScript regex engine. Shiki's
// WebAssembly engine ships as a module that inlines the Oniguruma binary as a
// large base64 string; if anything on the import graph can reach it, app
// bundlers emit it as a chunk even though it never loads.
test("bundling the markdown pipeline leaves out Shiki's WebAssembly engine", async () => {
  const entry = fileURLToPath(new URL("../../src/lib/utils/markdown.ts", import.meta.url));
  const loaded: string[] = [];
  const result = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    splitting: true,
    plugins: [
      {
        name: "record-wasm-engine",
        setup(build) {
          // shiki/wasm and the inlined binary behind it, not the grammar for the
          // WebAssembly text language, which is also named wasm.mjs.
          const wasmEngine =
            /[\\/](?:shiki[\\/]dist[\\/]wasm|engine-oniguruma[\\/]dist[\\/]wasm-inlined)\.mjs$/;
          build.onLoad({ filter: wasmEngine }, (args) => {
            loaded.push(args.path);
            return undefined;
          });
        },
      },
    ],
  });

  expect(result.logs.filter((log) => log.level === "error")).toEqual([]);
  expect(result.success).toBe(true);
  expect(loaded).toEqual([]);
});
