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
- **Longest task**: the longest single block of the main thread in any run, not
  the median, so that an occasional freeze shows. It is 0 when no task reached
  50 ms, the shortest Chromium reports.

Before timing, each run scrolls a throwaway box under the pointer. The first
time content moves under it, Chromium on macOS asks the system which modifier
keys are held, and in a new page's process that call blocked for up to 1.3
seconds. A change that only moves the call into the timed part would otherwise
look like a freeze.

## Adding a case

Add a component to `bench/scenarios/` and an entry to `bench/cases.ts`. Leave
out `run` to time the first render. Actions that a component exports can run
once per frame with `frames("name", count)`.

## Results: December 2026

Compared with `abd05cef`, on an Apple silicon Mac, medians of 7 runs, in
milliseconds. The longest task is the worst of the 7.

| Case                                  | Before | After | Faster |     Script |    Layout |     Style |    Layouts | Longest task |
| ------------------------------------- | -----: | ----: | -----: | ---------: | --------: | --------: | ---------: | -----------: |
| feed: open 1,000 events               |    121 |   117 |   1.0x |  0.3 → 0.7 |   26 → 25 |   18 → 17 |  3.0 → 2.0 |     115 → 68 |
| feed: scroll 5,000 events             |    398 |   394 |   1.0x |  2.6 → 3.0 | 0.0 → 0.0 | 2.1 → 2.1 |  0.0 → 0.0 |    0.0 → 0.0 |
| feed: clock ticks, 5,000 events       |    499 |   517 |   1.0x |   96 → 113 | 248 → 246 | 0.0 → 0.0 |  9.0 → 9.0 |      59 → 63 |
| chat: open 200 messages               |    154 |   103 |   1.5x |  4.1 → 4.8 |  104 → 66 | 7.5 → 2.9 | 1205 → 2.0 |     120 → 79 |
| chat: stream 60 chunks                |    134 |   106 |   1.3x |  9.0 → 7.4 |   18 → 15 | 3.1 → 3.0 |    64 → 60 |    0.0 → 0.0 |
| chat: scroll                          |    197 |   131 |   1.5x |  6.4 → 5.7 |  11 → 0.0 |  11 → 9.9 |   60 → 0.0 |    0.0 → 0.0 |
| log: stream 100 lines onto 5,000      |    568 |   421 |   1.3x |   123 → 66 | 279 → 132 |   12 → 27 |  500 → 100 |    0.0 → 0.0 |
| log: scroll 5,000 lines               |    182 |   141 |   1.3x |  5.5 → 6.1 |  71 → 0.0 |  5.9 → 22 |   60 → 0.0 |    0.0 → 0.0 |
| diffs: open 300 files                 |    137 |   104 |   1.3x |  3.0 → 4.6 |   72 → 47 | 9.8 → 6.3 |  904 → 2.0 |     115 → 64 |
| diffs: move the pointer               |    148 |   105 |   1.4x |  7.2 → 2.6 | 2.3 → 0.0 | 7.2 → 6.8 |   12 → 0.0 |    0.0 → 0.0 |
| diffs: resize the window              |    324 |    85 |   3.8x |    39 → 15 |  197 → 17 |   43 → 17 |  9616 → 16 |    0.0 → 0.0 |
| diffs: scroll 5,000-line files        |   3845 |   115 |  33.5x |  3809 → 78 | 6.3 → 8.6 | 4.6 → 5.3 |  9.0 → 9.0 |    449 → 0.0 |
| chat: stream 40 chunks of Markdown    |   1512 |   139 |  10.9x |   151 → 51 |  85 → 6.5 |  55 → 1.9 |    39 → 39 |     52 → 0.0 |
| diffs: open a 400-block Markdown diff |    225 |   103 |   2.2x |  0.4 → 0.2 |   15 → 11 | 2.5 → 1.3 |  1.0 → 1.0 |     207 → 90 |
| list: open 20,000 measured rows       |     56 |    45 |   1.2x |  9.8 → 1.7 | 9.1 → 9.0 | 0.6 → 0.5 |   29 → 5.0 |    0.0 → 0.0 |
| list: scroll 20,000 measured rows     |    207 |    73 |   2.8x |   140 → 23 |  12 → 8.6 |  11 → 5.9 |   255 → 60 |    0.0 → 0.0 |
| list: hold ArrowDown                  |     88 |    69 |   1.3x |    49 → 21 | 4.1 → 4.6 | 4.5 → 5.4 |   158 → 52 |    0.0 → 0.0 |
| list: append 20 rows                  |     56 |    57 |   1.0x |    43 → 45 | 1.3 → 0.9 | 1.8 → 0.6 |    57 → 19 |    0.0 → 0.0 |
| table: open 20,000 rows               |     63 |    58 |   1.1x |  3.6 → 1.7 |   18 → 18 | 5.0 → 5.1 |    11 → 11 |      52 → 50 |
| table: scroll 20,000 measured rows    |    208 |   173 |   1.2x |   100 → 44 |   20 → 22 |   30 → 31 |    30 → 30 |    0.0 → 0.0 |
| table: scroll 20,000 fixed rows       |    157 |   165 |   1.0x |    39 → 40 |   22 → 24 |   33 → 34 |    30 → 30 |    0.0 → 0.0 |
| table: hold ArrowDown                 |    115 |    97 |   1.2x |    52 → 26 | 3.7 → 4.4 |   13 → 16 |    18 → 18 |    0.0 → 0.0 |
| multi picker: hold ArrowDown          |    115 |    51 |   2.3x |    82 → 11 | 0.0 → 0.0 | 3.7 → 3.8 |  0.0 → 0.0 |    0.0 → 0.0 |
| multi picker: choose 10 options       |   7892 |   587 |  13.4x | 7833 → 536 |   11 → 10 | 5.6 → 3.7 |    10 → 10 |   1246 → 276 |
| multi picker: type a query            |   5950 |   325 |  18.3x | 5802 → 201 |   70 → 62 |   15 → 15 |    27 → 27 |    3669 → 98 |
| multi picker: type a remote query     |   5937 |   328 |  18.1x | 5780 → 202 |   69 → 62 |   15 → 15 |    27 → 27 |   3517 → 106 |
| picker: hold ArrowDown                |     57 |    35 |   1.6x |   36 → 6.5 | 0.0 → 0.0 | 1.0 → 1.5 |  0.0 → 0.0 |    0.0 → 0.0 |
| picker: choose an option              |     18 |    11 |   1.6x |   14 → 7.3 | 0.6 → 0.6 | 0.6 → 0.7 |  4.0 → 4.0 |    0.0 → 0.0 |
| picker: type a query                  |    117 |   118 |   1.0x |    68 → 68 |   23 → 23 | 4.9 → 4.9 |    27 → 27 |    0.0 → 0.0 |
| palette: hold ArrowDown               |     57 |    58 |   1.0x |    22 → 21 | 0.0 → 0.0 | 3.1 → 3.1 |  0.0 → 0.0 |    0.0 → 0.0 |
| palette: type a query                 |    105 |   111 |   0.9x |    71 → 78 |   12 → 12 | 3.7 → 3.7 |    15 → 15 |    0.0 → 0.0 |
| dock: resize the window               |    106 |    40 |   2.7x |   64 → 2.9 |  17 → 6.7 | 2.5 → 2.6 |    64 → 16 |    0.0 → 0.0 |
| sidebar: footer text ticks            |    102 |    91 |   1.1x |  6.7 → 5.5 |   18 → 12 | 3.6 → 2.0 |   117 → 79 |    0.0 → 0.0 |
| title: unread count changes           |    525 |   8.0 |  66.0x |  0.9 → 0.7 | 169 → 0.0 | 240 → 0.0 |   39 → 0.0 |    0.0 → 0.0 |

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
