# Benchmarks

`bun run bench` measures kit-ui in a real Chromium. Each case builds a page
the consuming apps have, such as an agent chat or a pull request with many
files, and drives it with real wheel, pointer, and keyboard input.

```bash
bun run bench                                  # this checkout
bun run bench --baseline origin/main           # against another commit
bun run bench --only "diffs|table" --runs 9    # some cases, more runs
bun run bench --throttle 4                     # a CPU four times slower
bun bench/trace.ts "log: scroll 5,000 lines"   # where the time goes
```

Both sides are production builds. The runner takes each case's builds in turn
and reports medians from the browser's own counters
(`Performance.getMetrics`). Raw results go to `output/bench/results.json`.
Close other heavy programs first, and treat a difference under about 20% as
noise until more runs repeat it.

CI does not run these, because shared runners make timings unreliable. When a
fix has an effect a test can count, such as whether finished blocks stay in
the DOM, cover that in `tests/`.

## Reading a row

- **Before**, **After**: main-thread time for the whole interaction. It
  includes the browser's own frame, paint, and input work, which no library
  change removes.
- **Script**: time in event handlers and timers. Chromium leaves out promise
  callbacks and calls from the test driver, so it can be far below the total.
- **Layouts**: how often the browser laid out the page. More layouts than
  frames means code read a size after changing the page.

## Adding a case

Add a component to `bench/scenarios/` and an entry to `bench/cases.ts`. Leave
out `run` to time the first render. Actions that a component exports can run
once per frame with `frames("name", count)`.

## Results: December 2026

Compared with `abd05cef`, on an Apple silicon Mac, medians of 5 runs, in
milliseconds.

| Case                                  | Before | After | Faster |     Script |    Layout |     Style |    Layouts |
| ------------------------------------- | -----: | ----: | -----: | ---------: | --------: | --------: | ---------: |
| feed: open 1,000 events               |     95 |    95 |   1.0x |  0.2 → 2.4 |   25 → 25 |   15 → 16 |  3.0 → 2.0 |
| feed: scroll 5,000 events             |    448 |   452 |   1.0x |  2.9 → 3.3 | 0.0 → 0.0 | 2.2 → 2.2 |  0.0 → 0.0 |
| feed: clock ticks, 5,000 events       |    490 |   511 |   1.0x |  105 → 124 | 256 → 258 | 0.0 → 0.0 |  9.0 → 9.0 |
| chat: open 200 messages               |    141 |    89 |   1.6x |  4.1 → 4.0 |   94 → 55 | 7.6 → 2.7 | 1203 → 2.0 |
| chat: stream 60 chunks                |     87 |    84 |   1.0x |  8.5 → 8.0 |   17 → 16 | 2.0 → 2.0 |    60 → 60 |
| chat: scroll                          |    159 |   142 |   1.1x |  4.5 → 4.8 | 7.5 → 0.0 | 8.7 → 8.6 |   60 → 0.0 |
| log: stream 100 lines onto 5,000      |    557 |   420 |   1.3x |   113 → 74 | 272 → 145 |   15 → 29 |  500 → 100 |
| log: scroll 5,000 lines               |    102 |  1058 |   0.1x |  3.4 → 3.3 |  34 → 0.0 | 3.6 → 7.8 |   60 → 0.0 |
| diffs: open 300 files                 |    125 |    91 |   1.4x |  4.6 → 3.3 |   69 → 42 | 9.0 → 4.9 |  902 → 2.0 |
| diffs: move the pointer               |    107 |    60 |   1.8x |  4.4 → 1.7 | 1.1 → 0.0 | 4.8 → 4.7 |   12 → 0.0 |
| diffs: resize the window              |    324 |    91 |   3.5x |    41 → 17 |  199 → 19 |   45 → 18 |  9616 → 16 |
| diffs: scroll 5,000-line files        |   3871 |   145 |  26.7x |  3806 → 68 | 6.5 → 7.0 | 4.6 → 4.4 |  9.0 → 9.0 |
| chat: stream 40 chunks of Markdown    |   1555 |   129 |  12.1x |   154 → 48 |  86 → 6.4 |  56 → 1.8 |    39 → 39 |
| diffs: open a 400-block Markdown diff |    195 |    75 |   2.6x |  0.3 → 0.2 |   15 → 11 | 2.5 → 1.4 |  1.0 → 1.0 |
| list: open 20,000 measured rows       |     43 |    32 |   1.3x |  8.8 → 1.6 | 7.5 → 7.4 | 0.5 → 0.3 |   27 → 5.0 |
| list: scroll 20,000 measured rows     |    228 |   107 |   2.1x |   150 → 24 |  14 → 8.8 |  13 → 6.7 |   255 → 60 |
| list: hold ArrowDown                  |     79 |    57 |   1.4x |    43 → 18 | 4.0 → 3.9 | 5.1 → 5.1 |   158 → 52 |
| list: append 20 rows                  |     46 |    49 |   0.9x |    35 → 39 | 1.0 → 0.8 | 1.4 → 0.5 |    57 → 19 |
| table: open 20,000 rows               |     48 |    43 |   1.1x |  3.2 → 1.4 |   14 → 13 | 3.9 → 4.0 |    11 → 11 |
| table: scroll 20,000 measured rows    |    799 |   826 |   1.0x |    78 → 31 |   15 → 16 |   24 → 24 |    30 → 30 |
| table: scroll 20,000 fixed rows       |    171 |   168 |   1.0x |    33 → 33 |   19 → 19 |   29 → 29 |    30 → 30 |
| table: hold ArrowDown                 |    108 |    92 |   1.2x |    49 → 26 | 3.9 → 4.6 |   12 → 14 |    18 → 18 |
| multi picker: hold ArrowDown          |    134 |    50 |   2.7x |    94 → 12 | 0.0 → 0.0 | 4.5 → 4.2 |  0.0 → 0.0 |
| multi picker: choose 10 options       |   9324 |   692 |  13.5x | 9245 → 623 |   13 → 12 | 5.2 → 4.5 |    10 → 10 |
| multi picker: type a query            |   6680 |   385 |  17.4x | 6517 → 234 |   73 → 70 |   17 → 17 |    27 → 27 |
| multi picker: type a remote query     |   6169 |   366 |  16.9x | 6006 → 223 |   74 → 70 |   16 → 17 |    27 → 27 |
| picker: hold ArrowDown                |     55 |    31 |   1.8x |   35 → 6.3 | 0.0 → 0.0 | 1.3 → 1.4 |  0.0 → 0.0 |
| picker: choose an option              |     17 |    11 |   1.6x |   13 → 7.0 | 0.6 → 0.6 | 0.7 → 0.7 |  4.0 → 4.0 |
| picker: type a query                  |    120 |   124 |   1.0x |    69 → 69 |   24 → 24 | 5.2 → 5.1 |    27 → 27 |
| palette: hold ArrowDown               |     37 |    50 |   0.7x |    15 → 19 | 0.0 → 0.0 | 2.6 → 2.9 |  0.0 → 0.0 |
| palette: type a query                 |    104 |   104 |   1.0x |    71 → 71 |   12 → 12 | 3.6 → 3.7 |    15 → 15 |
| dock: resize the window               |     98 |    33 |   3.0x |   60 → 2.6 |  17 → 5.6 | 2.5 → 2.4 |    64 → 16 |
| sidebar: footer text ticks            |     81 |    76 |   1.1x |  5.5 → 4.9 |   15 → 10 | 3.0 → 1.6 |   117 → 79 |
| title: unread count changes           |    543 |   5.9 |  92.5x |  1.7 → 0.6 | 177 → 0.0 | 246 → 0.0 |   39 → 0.0 |

Holding ArrowDown in the palette did not get slower: 11 runs gave 45 and 48.

What made the slow cases slow:

- **Work for the whole file on each render.** `PierreFileDiff` searched the
  rendered rows for every line of the file each time a virtualized diff
  scrolled. It now labels the rendered rows from the numbers they carry.
- **Redoing finished work.** `Markdown` highlighted and sanitized every code
  fence and replaced the whole document for each streamed chunk. Fences are
  now highlighted once, and blocks that did not change stay in the page.
- **A list search per row.** `Typeahead` looked each option up in the array of
  chosen values. It now uses a set.
- **Reading sizes between writes.** Each overlay scrollbar measured itself
  after the previous one had moved, and measured again on each scroll event.
  All scrollbars on a page now measure together, once per frame. `VirtualList`
  rows and `BottomDock` had the same problem.
- **Adding up every row above the view.** `VirtualList` and `VirtualTable`
  summed row heights from the top for each scroll. They now keep a tree of
  sums, so a lookup in 20,000 rows takes about 15 steps.
- **Watching too much.** A changed page title made the theme store check the
  host's theme again.

The activity feed cases barely move. Their time is spent painting and laying
out 5,000 rows that are all in the page, so an app gets that back by using
`VirtualList`, not from a faster scrollbar.

### Sources

- [Avoid large, complex layouts and layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)
- [What forces layout](https://gist.github.com/paulirish/5d52fb081b3570c81e3a)
- [One ResizeObserver for many elements](https://github.com/WICG/resize-observer/issues/59)
- [The cost of observing characterData in a subtree](https://github.com/salesforce/lwc/pull/3729)
- [The cost of mounting many Svelte component instances](https://github.com/sveltejs/svelte/issues/11576)
