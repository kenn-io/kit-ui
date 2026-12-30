# kit-ui

Shared Svelte 5 component library for kenn-io frontends (Forge,
agentsview). Consumed as source: `package.json` exports point at
`src/lib/index.ts`; there is no library build step. `vite build` bundles the
demo gallery only. Type declarations are the exception: `types/` holds
generated `.d.ts` files, committed because git dependencies get no install-time
build, and every code entry in `package.json` `exports` lists a `types`
condition pointing into it. Consumers type-checking with
`svelte-check --tsgo` only transpile `.svelte` files in their own workspace,
so without these declarations kit-ui components lose their prop types there.

Keep the git-dependency install free of npm preparation. If `package.json` has
`workspaces` or a `build`, `prepare`, `prepack`, `preinstall`, `install`, or
`postinstall` script, npm runs `npm install --force` in a fresh clone of
kit-ui on every consumer install. That install ignores `bun.lock` and the
consumer's lockfile, so it fetches the whole dev toolchain at whatever versions
the registry serves that minute. The demo build is `build:demo` for this
reason, and `vercel.json` names it as the Vercel build command.

## Namespace runners

Public Namespace runner profiles use **Restricted** access, which [disables workload access to Namespace features and APIs](https://namespace.so/docs/solutions/github-actions/runner-controls/access-levels).
GitHub fork approvals, secrets, and token permissions are separate controls.
Do not infer fork eligibility or network/cache isolation from this setting.

## API stability

Breaking API changes are 100% acceptable.

Consumers pin a full commit SHA on `main`. Don't cut tags or releases.

## Git workflow

- Finish implementation tasks by running the relevant checks, committing the
  task's changes, and pushing the current branch before reporting completion.
  Do not wait for a separate request to commit or push. If the user asks to
  keep work local or uncommitted, follow that instruction. If verification,
  committing, or pushing is blocked, report the blocker and remaining work.
- Reviews, diagnoses, and discussions are read-only unless the user asks for
  changes.
- Stage only changes that belong to the task. Preserve unrelated user work.
- Do not change branches, amend commits, or force-push unless the user
  explicitly asks.
- Pull requests must have a user-facing benefit or improve the developer
  experience, and the body must say which one.
- Write issues and pull requests in English.
- Do not merge a pull request without explicit user authorization.
- Do not poll or watch CI or pull request checks after pushing unless the
  user explicitly asks. A one-time status lookup is allowed when diagnosing
  a user-identified CI failure.

## Commands

Run verification with the Bun version declared in `package.json`'s
`packageManager` field, matching CI. The system's default Bun may differ.

```bash
bun install
bun run dev      # demo gallery (Vite dev server)
bun run check    # svelte-check — must stay at 0 errors / 0 warnings
bun run generate:types     # regenerate the committed types/ declarations
bun run check:types        # CI/hook guard: declarations present, fresh, exported
bun run fmt      # vp fmt (oxfmt, .oxfmtrc.json) — same Vite+ setup as Forge
bun run fmt:check && bun run lint   # CI-enforced format + lint (vite-plus)
bun run build:demo   # builds the demo gallery
bun test         # unit tests (tests/unit/*.test.ts, checks/rules.test.ts, scripts/*.test.ts)
bun run test:browser       # Playwright suite against the demo gallery (docs/testing.md)
bun run bench --baseline origin/main   # before/after timings in three browsers (docs/benchmarks.md)
bun run check:usage        # dogfood kit-ui-check against src/demo, and rounded-side-stripe + no-math-random against src/lib (must be clean)
bun run svelte-mcp <cmd>   # Svelte 5 docs lookup / autofixer (see skills/)
```

## Layout

- `src/lib/` — the published library: `index.ts` (barrel), `theme.css`
  (design tokens), `breakpoints.ts` (shared responsive breakpoints),
  `components/`, `stores/`, `utils/`
- `bin/kit-ui-check.mjs` + `checks/` — usage checker external projects run to
  detect hand-rolled component equivalents (docs/checking.md). Rules are pure
  functions in `checks/rules.mjs` with tests alongside (`checks/rules.test.ts`)
- `src/demo/` — gallery app (`App.svelte` shell + `pages/*Demo.svelte`, one per
  component)
- `tests/unit/` — Bun unit tests for library helpers, component logic, and
  package metadata (`bun test`)
- `tests/browser/` — Playwright specs driving the demo gallery
  (docs/testing.md); specs depend on demo hooks, so a demo change may need
  its spec updated in the same commit
- `bench/` — benchmarks of component combinations the apps use, run on demand
  against another commit (docs/benchmarks.md); CI does not time anything
- `types/` — generated declarations (`bun run generate:types`); never edit
  by hand
- `docs/` — per-component reference (`docs/components/*.md`), `theming.md`,
  `utilities.md`, `escape.md` (what Escape does in every Kenn app)
- `skills/` — Svelte 5 skills replicated from Forge, symlinked into
  `.claude/skills/`

## Conventions

- **Svelte 5 runes only** — `$props()` with an explicit `interface Props`,
  `$derived` for computed values, `$effect` only as an escape hatch (event
  listeners on document/window while open). Follow
  `skills/svelte-core-bestpractices/SKILL.md`; validate non-trivial components
  with `bun run svelte-mcp svelte-autofixer <file>`.
- **Styling**: scoped `<style>` blocks, class names prefixed `kit-` with
  BEM-ish modifiers (`kit-button--solid`, `kit-chip__dot`). Components read
  only the CSS variables defined in `src/lib/theme.css` — no hard-coded
  palette colors (fallbacks like `var(--accent-green, #22c55e)` are fine).
- **Themes keep their palettes**: to make apps match a new look, add it as a
  named theme, rather than repainting an existing theme to stand in for it.
- **No app coupling**: components take data via props (e.g. StatusDot takes a
  `status` string, not a session object). i18n-able strings are props with
  English defaults.
- **Spacing**: gaps/padding from the `--space-1…8` ladder (px on purpose —
  spacing shouldn't scale with the user's font preference).
- **Breakpoints**: only 640/760/900px in `@media` rules (see
  `src/lib/breakpoints.ts`); use `MEDIA.touch` / `MEDIA.reducedMotion`
  conventions.
- **Typography**: rem tokens only (`--font-size-2xs` … `--font-size-2xl`);
  the scale redefines itself on handheld touch devices (pointer-keyed, not
  width-keyed; force with the `kit-type-touch` root class), so components
  never write type media queries and apps never pin `html { font-size }`.
- **Icons**: `@lucide/svelte` via per-icon deep imports
  (`@lucide/svelte/icons/check`), which is a peer dependency.
- **Checker parity**: when adding a component that replaces a common
  hand-rolled pattern, add a detection rule to `checks/rules.mjs` (+ test) so
  external projects get steered to it.
- **Checker rules are heuristics**: rules in `checks/rules.mjs` aim to be
  right for the common case (about 80%), not to parse Svelte, CSS, or JS
  exactly. Do not fix, or ask the user about, review findings that are edge
  cases of the matching itself (braces inside strings, unusual nesting,
  markup inside script strings, rare attribute forms). Record them as not an
  issue without asking. Do act on a rule that misfires on common, idiomatic
  code.
- **Exports**: every new component/type/util must be added to
  `src/lib/index.ts`, given a demo page in `src/demo/pages/` (and registered in
  `src/demo/App.svelte`), and documented in `docs/components/`. Any source
  change under `src/lib/` or `checks/rules.mjs` needs `bun run generate:types`;
  a new `package.json` export needs a `types` condition listed first.
- **Component types in `.ts`**: type-aware lint cannot read `.svelte`
  files, so a type or value that other modules import from a component lives
  in a sibling kebab-case module (`button.ts` beside `Button.svelte`). The
  component imports it and re-exports it from `<script module>`, and
  `index.ts` and other `.ts` files import it from the `.ts` module. Lint bans
  `any` in TypeScript and Svelte, tests included; each test directory has its
  own `tsconfig.json`. The browser tests' one maps dev-server URLs to source
  files and resolves components to their `types/` declarations, so page code
  type-checks against real props.
- **Load-time work**: `package.json`'s `sideEffects` lists the CSS, the root
  `src/lib/index.ts`, and each module that does work when it loads (such as
  `src/lib/utils/focus-trap.ts`, which adds document listeners). Add any new
  such module there, or bundlers drop it from apps. When you move a listed
  file, update its entry; `tests/unit/package-side-effects.test.ts` fails on an
  entry that names no file.

## Provenance

Components were consolidated from `../forge` (`frontend/src/lib`) and
`../agentsview` (`frontend/src/lib`). When changing a component's API, check
whether those apps have since diverged before renaming props.
