# Benchmarks

`bun run bench` measures kit-ui in Chromium, Firefox, and WebKit. Each case builds a page
the consuming apps have, such as an agent chat or a pull request with many
files, and drives it with real wheel, pointer, and keyboard input.

```bash
bun run bench                                  # this checkout
bun run bench --baseline origin/main           # against another commit
bun run bench --only "diffs|table" --runs 9    # some cases, more runs
bun run bench --browser firefox,webkit         # some browsers
bun run bench --throttle 4                     # a CPU four times slower, Chromium only
bun bench/trace.ts "log: scroll 5,000 lines"   # where the time goes
```

Both sides are production builds. The runner takes each case's builds in turn
and reports medians. In Chromium they come from the browser's own counters
(`Performance.getMetrics`). Firefox and WebKit have none, so there the page
sends itself messages without a pause, and the gaps between them are the time
the main thread was busy. Tried in Chromium, the two agree on large differences,
and the gaps understate small ones. Compare a browser's rows with each other,
not with another browser's. Raw results go to `output/bench/results.json`.
Close other heavy programs first, and treat a difference under about 20% as
noise until more runs repeat it.

CI does not run these, because shared runners make timings unreliable. When a
fix has an effect a test can count, such as whether finished blocks stay in
the DOM, cover that in `tests/`.

## Reading a row

- **Before**, **After**: main-thread time for the whole interaction. It
  includes the browser's own frame, paint, and input work, which no library
  change removes.
- **Script** (Chromium): time in event handlers and timers. Chromium leaves out promise
  callbacks and calls from the test driver, so it can be far below the total.
- **Layouts** (Chromium): how often the browser laid out the page. More layouts than
  frames means code read a size after changing the page.
- **Longest task**: the longest single block of the main thread in any run, not
  the median, so that an occasional freeze shows. In Chromium it is 0 when no
  task reached 50 ms, the shortest it reports.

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

Compared with `abd05cef`, on an Apple silicon Mac, in milliseconds. Medians of
5 runs, or 7 for the Chromium cases other than pickers and the palette. The
longest task is the worst of those runs.

### Chromium 156

| Case                                  | Before | After | Faster |    Script |    Layout |     Style |    Layouts | Longest task |
| ------------------------------------- | -----: | ----: | -----: | --------: | --------: | --------: | ---------: | -----------: |
| feed: open 1,000 events               |    121 |   117 |   1.0x | 0.3 → 0.7 |   26 → 25 |   18 → 17 |  3.0 → 2.0 |     115 → 68 |
| feed: scroll 5,000 events             |    398 |   394 |   1.0x | 2.6 → 3.0 | 0.0 → 0.0 | 2.1 → 2.1 |  0.0 → 0.0 |    0.0 → 0.0 |
| feed: clock ticks, 5,000 events       |    499 |   517 |   1.0x |  96 → 113 | 248 → 246 | 0.0 → 0.0 |  9.0 → 9.0 |      59 → 63 |
| chat: open 200 messages               |    154 |   103 |   1.5x | 4.1 → 4.8 |  104 → 66 | 7.5 → 2.9 | 1205 → 2.0 |     120 → 79 |
| chat: stream 60 chunks                |    134 |   106 |   1.3x | 9.0 → 7.4 |   18 → 15 | 3.1 → 3.0 |    64 → 60 |    0.0 → 0.0 |
| chat: scroll                          |    197 |   131 |   1.5x | 6.4 → 5.7 |  11 → 0.0 |  11 → 9.9 |   60 → 0.0 |    0.0 → 0.0 |
| log: stream 100 lines onto 5,000      |    568 |   421 |   1.3x |  123 → 66 | 279 → 132 |   12 → 27 |  500 → 100 |    0.0 → 0.0 |
| log: scroll 5,000 lines               |    182 |   141 |   1.3x | 5.5 → 6.1 |  71 → 0.0 |  5.9 → 22 |   60 → 0.0 |    0.0 → 0.0 |
| diffs: open 300 files                 |    137 |   104 |   1.3x | 3.0 → 4.6 |   72 → 47 | 9.8 → 6.3 |  904 → 2.0 |     115 → 64 |
| diffs: move the pointer               |    148 |   105 |   1.4x | 7.2 → 2.6 | 2.3 → 0.0 | 7.2 → 6.8 |   12 → 0.0 |    0.0 → 0.0 |
| diffs: resize the window              |    324 |    85 |   3.8x |   39 → 15 |  197 → 17 |   43 → 17 |  9616 → 16 |    0.0 → 0.0 |
| diffs: scroll 5,000-line files        |   3845 |   115 |  33.5x | 3809 → 78 | 6.3 → 8.6 | 4.6 → 5.3 |  9.0 → 9.0 |    449 → 0.0 |
| chat: stream 40 chunks of Markdown    |   1512 |   139 |  10.9x |  151 → 51 |  85 → 6.5 |  55 → 1.9 |    39 → 39 |     52 → 0.0 |
| diffs: open a 400-block Markdown diff |    225 |   103 |   2.2x | 0.4 → 0.2 |   15 → 11 | 2.5 → 1.3 |  1.0 → 1.0 |     207 → 90 |
| list: open 20,000 measured rows       |     56 |    45 |   1.2x | 9.8 → 1.7 | 9.1 → 9.0 | 0.6 → 0.5 |   29 → 5.0 |    0.0 → 0.0 |
| list: scroll 20,000 measured rows     |    207 |    73 |   2.8x |  140 → 23 |  12 → 8.6 |  11 → 5.9 |   255 → 60 |    0.0 → 0.0 |
| list: hold ArrowDown                  |     88 |    69 |   1.3x |   49 → 21 | 4.1 → 4.6 | 4.5 → 5.4 |   158 → 52 |    0.0 → 0.0 |
| list: append 20 rows                  |     56 |    57 |   1.0x |   43 → 45 | 1.3 → 0.9 | 1.8 → 0.6 |    57 → 19 |    0.0 → 0.0 |
| table: open 20,000 rows               |     63 |    58 |   1.1x | 3.6 → 1.7 |   18 → 18 | 5.0 → 5.1 |    11 → 11 |      52 → 50 |
| table: scroll 20,000 measured rows    |    208 |   173 |   1.2x |  100 → 44 |   20 → 22 |   30 → 31 |    30 → 30 |    0.0 → 0.0 |
| table: scroll 20,000 fixed rows       |    157 |   165 |   1.0x |   39 → 40 |   22 → 24 |   33 → 34 |    30 → 30 |    0.0 → 0.0 |
| table: hold ArrowDown                 |    115 |    97 |   1.2x |   52 → 26 | 3.7 → 4.4 |   13 → 16 |    18 → 18 |    0.0 → 0.0 |
| multi picker: hold ArrowDown          |     94 |    20 |   4.8x |  67 → 4.1 | 0.0 → 0.0 | 2.6 → 1.2 |  0.0 → 0.0 |    0.0 → 0.0 |
| multi picker: choose 10 options       |   7783 |    44 | 178.0x | 7725 → 25 |  11 → 1.4 | 4.5 → 1.2 |    10 → 10 |   1161 → 0.0 |
| multi picker: type a query            |   5951 |    38 | 155.3x | 5801 → 20 |  68 → 4.5 |  15 → 1.8 |    27 → 27 |   3469 → 0.0 |
| multi picker: type a remote query     |   5759 |    47 | 123.2x | 5615 → 27 |  67 → 4.6 |  15 → 2.1 |    27 → 27 |   3383 → 0.0 |
| picker: hold ArrowDown                |     56 |    20 |   2.8x |  36 → 4.3 | 0.0 → 0.0 | 0.9 → 1.2 |  0.0 → 0.0 |    0.0 → 0.0 |
| picker: choose an option              |     16 |   5.0 |   3.3x |  13 → 2.0 | 0.5 → 0.2 | 0.6 → 0.6 |  4.0 → 4.0 |    0.0 → 0.0 |
| picker: type a query                  |    111 |    36 |   3.1x |   64 → 19 |  23 → 4.5 | 4.7 → 1.7 |    27 → 27 |    0.0 → 0.0 |
| palette: hold ArrowDown               |     51 |    38 |   1.4x |   19 → 11 | 0.0 → 0.0 | 2.7 → 3.0 |  0.0 → 0.0 |    0.0 → 0.0 |
| palette: type a query                 |     99 |    29 |   3.4x |   68 → 15 |  11 → 3.9 | 3.6 → 1.2 |    15 → 17 |    0.0 → 0.0 |
| dock: resize the window               |    106 |    40 |   2.7x |  64 → 2.9 |  17 → 6.7 | 2.5 → 2.6 |    64 → 16 |    0.0 → 0.0 |
| sidebar: footer text ticks            |    102 |    91 |   1.1x | 6.7 → 5.5 |   18 → 12 | 3.6 → 2.0 |   117 → 79 |    0.0 → 0.0 |
| title: unread count changes           |    525 |   8.0 |  66.0x | 0.9 → 0.7 | 169 → 0.0 | 240 → 0.0 |   39 → 0.0 |    0.0 → 0.0 |

### Firefox 157

| Case                                  | Before | After | Faster | Longest task |
| ------------------------------------- | -----: | ----: | -----: | -----------: |
| feed: open 1,000 events               |    158 |   136 |   1.2x |    159 → 140 |
| feed: scroll 5,000 events             |    335 |   350 |   1.0x |     282 → 49 |
| feed: clock ticks, 5,000 events       |    824 |   828 |   1.0x |    157 → 258 |
| chat: open 200 messages               |    144 |    85 |   1.7x |     159 → 84 |
| chat: stream 60 chunks                |    205 |   208 |   1.0x |      25 → 21 |
| chat: scroll                          |    221 |   181 |   1.2x |      37 → 21 |
| log: stream 100 lines onto 5,000      |    615 |   591 |   1.0x |      30 → 13 |
| log: scroll 5,000 lines               |    239 |   236 |   1.0x |      11 → 36 |
| diffs: open 300 files                 |    110 |    78 |   1.4x |     112 → 79 |
| diffs: move the pointer               |    325 |   326 |   1.0x |      29 → 20 |
| diffs: resize the window              |    405 |   123 |   3.3x |      54 → 15 |
| diffs: scroll 5,000-line files        |   2497 |   265 |   9.4x |     327 → 35 |
| chat: stream 40 chunks of Markdown    |   2574 |   244 |  10.5x |     241 → 17 |
| diffs: open a 400-block Markdown diff |    241 |    84 |   2.9x |     243 → 87 |
| list: open 20,000 measured rows       |     45 |    26 |   1.7x |      49 → 28 |
| list: scroll 20,000 measured rows     |    435 |   246 |   1.8x |      29 → 22 |
| list: hold ArrowDown                  |    194 |   146 |   1.3x |     13 → 8.3 |
| list: append 20 rows                  |    102 |   110 |   0.9x |      22 → 12 |
| table: open 20,000 rows               |     56 |    45 |   1.2x |      54 → 44 |
| table: scroll 20,000 measured rows    |    460 |   363 |   1.3x |      39 → 31 |
| table: scroll 20,000 fixed rows       |    373 |   347 |   1.1x |      41 → 37 |
| table: hold ArrowDown                 |    223 |   172 |   1.3x |      14 → 25 |
| multi picker: hold ArrowDown          |    266 |   113 |   2.4x |     48 → 5.7 |
| multi picker: choose 10 options       |  12232 |   143 |  85.7x |    1720 → 11 |
| multi picker: type a query            |  14576 |    79 | 185.2x |   10241 → 18 |
| multi picker: type a remote query     |  14792 |    88 | 168.3x |   10239 → 19 |
| picker: hold ArrowDown                |    183 |   100 |   1.8x |     19 → 4.5 |
| picker: choose an option              |     41 |    17 |   2.4x |     24 → 4.4 |
| picker: type a query                  |    182 |    63 |   2.9x |      58 → 14 |
| palette: hold ArrowDown               |    142 |    96 |   1.5x |    8.9 → 5.1 |
| palette: type a query                 |    116 |    62 |   1.9x |      33 → 14 |
| dock: resize the window               |     90 |    50 |   1.8x |    5.1 → 2.3 |
| sidebar: footer text ticks            |    121 |   116 |   1.0x |    3.6 → 3.4 |
| title: unread count changes           |    217 |    74 |   2.9x |    9.8 → 2.3 |

### WebKit 27.2

| Case                                  | Before | After | Faster | Longest task |
| ------------------------------------- | -----: | ----: | -----: | -----------: |
| feed: open 1,000 events               |    151 |   149 |   1.0x |    139 → 145 |
| feed: scroll 5,000 events             |    745 |   753 |   1.0x |      26 → 26 |
| feed: clock ticks, 5,000 events       |    834 |   845 |   1.0x |    146 → 134 |
| chat: open 200 messages               |    213 |    95 |   2.2x |     136 → 78 |
| chat: stream 60 chunks                |    315 |   297 |   1.1x |      12 → 11 |
| chat: scroll                          |    352 |   333 |   1.1x |     10 → 9.2 |
| log: stream 100 lines onto 5,000      |    622 |   495 |   1.3x |     13 → 9.4 |
| log: scroll 5,000 lines               |     95 |    86 |   1.1x |    3.4 → 3.1 |
| diffs: open 300 files                 |    242 |   107 |   2.3x |     232 → 99 |
| diffs: move the pointer               |    180 |   154 |   1.2x |    5.1 → 4.5 |
| diffs: resize the window              |   1067 |   232 |   4.6x |     132 → 32 |
| diffs: scroll 5,000-line files        |   2321 |   128 |  18.1x |     272 → 15 |
| chat: stream 40 chunks of Markdown    |   1687 |    61 |  27.5x |     95 → 3.2 |
| diffs: open a 400-block Markdown diff |    314 |    97 |   3.2x |     276 → 97 |
| list: open 20,000 measured rows       |     41 |    33 |   1.3x |      29 → 25 |
| list: scroll 20,000 measured rows     |    125 |    92 |   1.4x |    4.6 → 2.9 |
| list: hold ArrowDown                  |     77 |    62 |   1.2x |    2.7 → 2.7 |
| list: append 20 rows                  |     34 |    31 |   1.1x |    3.2 → 5.4 |
| table: open 20,000 rows               |     52 |    49 |   1.1x |      48 → 44 |
| table: scroll 20,000 measured rows    |    170 |   153 |   1.1x |    5.9 → 5.1 |
| table: scroll 20,000 fixed rows       |    159 |   164 |   1.0x |    4.7 → 5.3 |
| table: hold ArrowDown                 |    172 |   167 |   1.0x |    5.3 → 4.8 |
| multi picker: hold ArrowDown          |    324 |    21 |  15.2x |     14 → 2.2 |
| multi picker: choose 10 options       |   8307 |    29 | 290.9x |   1121 → 5.9 |
| multi picker: type a query            |   7203 |    55 | 130.8x |    4522 → 16 |
| multi picker: type a remote query     |   7283 |    54 | 134.4x |    4647 → 18 |
| picker: hold ArrowDown                |    115 |    21 |   5.6x |    5.3 → 1.6 |
| picker: choose an option              |     49 |   7.2 |   6.9x |     42 → 4.2 |
| picker: type a query                  |    154 |    42 |   3.7x |      47 → 14 |
| palette: hold ArrowDown               |     78 |    37 |   2.1x |    3.0 → 2.3 |
| palette: type a query                 |     95 |    49 |   1.9x |      29 → 16 |
| dock: resize the window               |     89 |    33 |   2.7x |    8.5 → 3.2 |
| sidebar: footer text ticks            |     44 |    27 |   1.7x |    2.4 → 2.2 |
| title: unread count changes           |    447 |   3.0 | 151.1x |     27 → 1.1 |

### Causes

What made the slow cases slow:

- **Work for the whole file on each render.** `PierreFileDiff` searched the
  rendered rows for every line of the file each time a virtualized diff
  scrolled. It now labels the rendered rows from the numbers they carry.
- **Redoing finished work.** `Markdown` highlighted and sanitized every code
  fence and replaced the whole document for each streamed chunk. Fences are
  now highlighted once, and blocks that did not change stay in the page.
- **A list search per row.** `Typeahead` looked each option up in the array of
  chosen values. It now uses a set.
- **Rendering every match.** `Typeahead` and `CommandPalette` put each matching
  option in the page on every keystroke. A long list now renders 100 rows at a
  time.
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
