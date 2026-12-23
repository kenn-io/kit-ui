import path from "node:path";
import { fileURLToPath } from "node:url";
import { svelte, vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite-plus";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
// The kit-ui checkout to measure. The scenarios and the dependencies always
// come from this one, so two builds differ only in library source.
const lib = path.resolve(process.env["KIT_BENCH_LIB"] ?? root, "src/lib");

export default defineConfig({
  root: here,
  base: "./",
  plugins: [svelte({ configFile: false, preprocess: vitePreprocess() })],
  resolve: {
    alias: [
      { find: /^@kenn-io\/kit-ui$/, replacement: path.join(lib, "index.ts") },
      { find: /^@kenn-io\/kit-ui\/pierre-diff$/, replacement: path.join(lib, "pierre-diff.ts") },
      { find: /^@kenn-io\/kit-ui\/utils\/(.*)$/, replacement: path.join(lib, "utils/$1.ts") },
      { find: /^@kenn-io\/kit-ui\/(.*\.css)$/, replacement: path.join(lib, "$1") },
    ],
    // A baseline checkout has no node_modules of its own.
    dedupe: ["svelte", "@lucide/svelte", "marked", "dompurify", "shiki", "mermaid"],
  },
  build: {
    outDir: process.env["KIT_BENCH_OUT"] ?? path.join(root, "output/bench/build"),
    emptyOutDir: true,
    target: "esnext",
    // Function names stay readable in profiles.
    minify: false,
    chunkSizeWarningLimit: 4000,
  },
});
