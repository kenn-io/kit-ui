/*
 * Focus management for modal surfaces (Modal, DetailDrawer, custom overlays).
 *
 * `trapFocus` is a Svelte attachment ({@attach trapFocus}). While the surface
 * is mounted it:
 * - moves focus into it (the first [autofocus] descendant if present,
 *   otherwise the surface itself — give the surface tabindex="-1"),
 * - keeps Tab / Shift+Tab cycling inside it. The browser moves focus,
 *   in its own tab order (iframe content included); invisible guards just
 *   before and after the surface wrap focus to the other end,
 * - lets the scroll keys move its scrolling part while the surface itself
 *   has focus,
 * - takes focus when the element that had it is removed (the next step of a
 *   wizard replaced the button). Tab goes on from where that element was,
 * - locks body scroll (re-entrant, so stacked surfaces don't unlock early),
 * - restores focus to the previously focused element on teardown. Safari
 *   and Firefox on macOS do not focus a button on click, so when nothing
 *   is focused the trigger is the control last pressed with a pointer.
 *   When the trigger is gone or can no longer take focus (a confirmed
 *   delete removed its row), focus goes to the nearest tab stop left where
 *   it was. Focus the app already moved somewhere else stays put.
 */

export const TABBABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "details > summary:first-of-type",
  "audio[controls]",
  "video[controls]",
  "iframe",
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

// The control the last pointer press landed on: the trigger to restore
// focus to when the browser did not focus it on click. A key press clears
// it, since a keyboard-opened surface has a focused trigger (or none).
let lastPressed: WeakRef<HTMLElement> | null = null;

// Where focus came from when it moved onto each element, so a surface whose
// own field took focus while it mounted still finds the trigger.
const focusedFrom = new WeakMap<EventTarget, EventTarget>();

// Kept at startup by "sideEffects" in package.json, so a lazy dialog still sees its opening press.
if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    ({ target, relatedTarget }) => {
      if (!target) return;
      if (relatedTarget) focusedFrom.set(target, relatedTarget);
      else focusedFrom.delete(target);
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const control = target?.closest<HTMLElement>(TABBABLE_SELECTOR);
      lastPressed = control ? new WeakRef(control) : null;
    },
    true,
  );
  document.addEventListener(
    "keydown",
    () => {
      lastPressed = null;
    },
    true,
  );
}

// Focus already inside the surface is not the trigger: a field can take focus
// while it mounts, before the surface's attachment runs. Follow focus back to
// where it was before it entered the surface.
function focusTrigger(surface: HTMLElement): HTMLElement | null {
  let origin: EventTarget | null | undefined = document.activeElement;
  const inside = new Set<EventTarget>();
  while (origin instanceof Element && surface.contains(origin)) {
    inside.add(origin);
    origin = focusedFrom.get(origin);
    // Focus went round in a circle inside the surface, which hides its start.
    if (origin && inside.has(origin)) origin = null;
  }
  if (origin instanceof HTMLElement && origin !== document.body && origin.isConnected) {
    return origin;
  }
  const pressed = lastPressed?.deref();
  return pressed?.isConnected && !surface.contains(pressed) ? pressed : null;
}

let scrollLocks = 0;
let previousBodyOverflow = "";
let releaseScrollbarWidth: (() => void) | undefined;

/** Keep the space of the page's scrollbar free. In a style sheet of its own,
 * so the root's own styles stay as the app has them. On the root rather than
 * the body, which an app may center or give a width. */
function reserveScrollbarWidth(width: number): () => void {
  const root = document.documentElement;
  const padding = parseFloat(getComputedStyle(root).paddingRight) + width;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    `html { box-sizing: border-box !important; padding-right: ${padding}px !important; }`,
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
  };
}

function lockBodyScroll(): () => void {
  scrollLocks += 1;
  if (scrollLocks === 1) {
    // Remember any inline overflow the app set itself so the final unlock
    // restores it instead of wiping it.
    previousBodyOverflow = document.body.style.overflow;
    const { style } = document.body;
    const root = getComputedStyle(document.documentElement);
    const width = parseFloat(root.width);
    style.setProperty("overflow", "hidden");
    // A scrollbar that takes up space leaves with the scrolling, and the page
    // would move sideways.
    const scrollbar = parseFloat(root.width) - width;
    if (scrollbar > 0) releaseScrollbarWidth = reserveScrollbarWidth(scrollbar);
  }
  return () => {
    scrollLocks -= 1;
    if (scrollLocks === 0) {
      if (previousBodyOverflow) {
        document.body.style.setProperty("overflow", previousBodyOverflow);
      } else {
        document.body.style.removeProperty("overflow");
      }
      releaseScrollbarWidth?.();
      releaseScrollbarWidth = undefined;
    }
  };
}

/** Rendered and visible: not in a display:none subtree (a collapsed
 * section) and not visibility:hidden. */
function isShown(el: HTMLElement): boolean {
  if (typeof el.checkVisibility === "function") {
    return el.checkVisibility({ visibilityProperty: true });
  }
  // Older engines and DOMs without layout (jsdom): computed styles only.
  if (getComputedStyle(el).visibility === "hidden") return false;
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (getComputedStyle(node).display === "none") return false;
    // A closed <details> shows only its summary.
    if (node !== el && node instanceof HTMLDetailsElement && !node.open) {
      if (!node.querySelector(":scope > summary")?.contains(el)) return false;
    }
  }
  return true;
}

/** A tab stop the browser could land on: not inert, disabled, hidden, or
 * removed from the tab order with tabindex="-1". */
function isTabStop(el: HTMLElement): boolean {
  return (
    (el.tabIndex >= 0 || (!el.hasAttribute("tabindex") && el.isContentEditable)) &&
    !el.closest("[inert]") &&
    // Also catches controls inside a disabled fieldset.
    !el.matches(":disabled") &&
    isShown(el)
  );
}

/** Where a wrap lands: the first (or last) tab stop in the browser's
 * order, positive tabindex values first. A radio group is entered at
 * its checked radio. */
function edgeStop(surface: HTMLElement, last: boolean): HTMLElement | null {
  const rank = (el: HTMLElement) => (el.tabIndex > 0 ? el.tabIndex : Number.POSITIVE_INFINITY);
  const stops = Array.from(surface.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR))
    .filter(isTabStop)
    .map((el, index) => ({ el, index }))
    .sort((a, b) => rank(a.el) - rank(b.el) || a.index - b.index)
    .map(({ el }) => el);
  const stop = last ? stops[stops.length - 1] : stops[0];
  if (stop instanceof HTMLInputElement && stop.type === "radio" && stop.name && !stop.checked) {
    const checked = stops.find(
      (other) =>
        other instanceof HTMLInputElement &&
        other.type === "radio" &&
        other.name === stop.name &&
        other.form === stop.form &&
        other.checked,
    );
    if (checked) return checked;
  }
  return stop ?? null;
}

/** An invisible, focusable element at one edge of the surface. */
export function focusGuard(onFocus: (event: FocusEvent) => void): HTMLSpanElement {
  const guard = document.createElement("span");
  guard.tabIndex = 0;
  guard.setAttribute("aria-hidden", "true");
  guard.setAttribute("data-kit-focus-guard", "");
  guard.style.cssText =
    "position: fixed; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; opacity: 0; pointer-events: none;";
  guard.addEventListener("focus", onFocus);
  return guard;
}

// Surfaces with a live trap, so a fallback stays inside an outer one.
const openSurfaces = new Set<HTMLElement>();

/** Focus is on nothing a person can use: the page itself, an element that
 * left, or something inside the surface that is closing. */
function focusIsLost(surface: HTMLElement): boolean {
  const active = document.activeElement;
  return (
    !(active instanceof HTMLElement) ||
    active === document.body ||
    !active.isConnected ||
    surface.contains(active)
  );
}

/** Where the trigger was: each ancestor with its element siblings, nearest
 * first. All of them, since a close can remove the trigger's neighbors too.
 * Element siblings, since Svelte's anchor comments leave with the trigger. */
type Step = { node: Element; after: Element[]; before: Element[] };

function pathTo(el: HTMLElement | null): Step[] {
  const path: Step[] = [];
  for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
    const after: Element[] = [];
    const before: Element[] = [];
    for (let s = node.nextElementSibling; s; s = s.nextElementSibling) after.push(s);
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) before.push(s);
    path.push({ node, after, before });
  }
  return path;
}

const follows = (a: Node, b: Node) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

/** The tab stop nearest where the trigger was: the first one after that
 * spot, else the last one before it, searching outward from the closest
 * ancestor still on the page. */
function nearestStop(path: Step[], surface: HTMLElement): HTMLElement | null {
  const trigger = path[0]?.node;
  if (!trigger) return null;
  let scope: Element | null;
  let isAfter: (el: Element) => boolean;
  if (trigger.isConnected) {
    // Still on the page but disabled, hidden or inert.
    scope = trigger.parentElement;
    isAfter = (el) => follows(trigger, el) && !trigger.contains(el);
  } else {
    const kept = path.findIndex((step) => step.node.isConnected);
    const parent = path[kept]?.node ?? document.body;
    const step = path[(kept === -1 ? path.length : kept) - 1];
    const stays = (el: Element) => el.parentElement === parent;
    const next = step?.after.find(stays);
    const previous = step?.before.find(stays);
    scope = parent;
    if (next?.parentElement === parent) {
      isAfter = (el) => el === next || follows(next, el);
    } else if (previous?.parentElement === parent) {
      isAfter = (el) => follows(previous, el) && !previous.contains(el);
    } else {
      isAfter = (el) => follows(parent, el);
    }
  }
  for (; scope; scope = scope.parentElement) {
    const stops = Array.from(scope.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)).filter(
      (el) => isTabStop(el) && !surface.contains(el) && !el.hasAttribute("data-kit-focus-guard"),
    );
    const found = stops.find(isAfter) ?? stops.filter((el) => !isAfter(el)).pop();
    if (found) return found;
    // An outer trap that has nothing else to focus takes focus itself.
    if (scope instanceof HTMLElement && openSurfaces.has(scope)) return scope;
  }
  return null;
}

export const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

function scrollsDown(el: HTMLElement): boolean {
  return (
    el.scrollHeight > el.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)
  );
}

/** The part of the surface to scroll while the surface itself has focus: the
 * largest one that can, text fields and editors aside. None when the browser
 * already finds something to scroll, in the surface or in the overlay around
 * it. */
function scrollingPart(surface: HTMLElement): HTMLElement | undefined {
  for (let el: HTMLElement | null = surface; el && el !== document.body; el = el.parentElement) {
    if (scrollsDown(el)) return undefined;
    // What is around a fixed overlay scrolls the page behind it.
    if (getComputedStyle(el).position === "fixed") break;
  }
  const area = (el: HTMLElement) => el.clientWidth * el.clientHeight;
  return Array.from(surface.querySelectorAll<HTMLElement>("*"))
    .filter((el) => !el.matches("textarea, select") && !el.isContentEditable && scrollsDown(el))
    .sort((a, b) => area(b) - area(a))[0];
}

/** Focus an element that takes no focus of its own, until focus moves on. */
function focusForNow(el: HTMLElement): void {
  if (el.hasAttribute("tabindex")) {
    el.focus({ preventScroll: true });
    return;
  }
  const release = () => {
    // On blur, still focused means that the window lost focus, not the element.
    if (document.activeElement === el) return;
    el.removeEventListener("blur", release);
    el.removeAttribute("tabindex");
  };
  el.tabIndex = -1;
  el.addEventListener("blur", release);
  el.focus({ preventScroll: true });
  // It may not take focus, such as inside an inert part.
  release();
}

/** Where a removed element was: right after `previous`, or first in `parent`. */
type Gap = { parent: Node; previous: Node | null };

/** The gap that `focused` left, or where `gap` is after more removals. */
function gapAfter(records: MutationRecord[], focused: Element | null, gap?: Gap): Gap | undefined {
  for (const { target, removedNodes, previousSibling } of records) {
    const removed = (node: Node | null) =>
      Array.from(removedNodes).some((other) => other.contains(node));
    const moved = gap
      ? (gap.previous && removed(gap.previous)) || removed(gap.parent)
      : removed(focused);
    if (moved) gap = { parent: target, previous: previousSibling };
  }
  return gap;
}

/** Put focus in the gap, so the browser's own Tab goes on from there. */
function focusGap({ parent, previous }: Gap): void {
  const marker = focusGuard(() => {});
  marker.tabIndex = -1;
  marker.addEventListener("blur", () => marker.remove());
  const next = previous ? previous.nextSibling : parent.firstChild;
  parent.insertBefore(marker, next?.parentNode === parent ? next : null);
  marker.focus({ preventScroll: true });
  // The gap may be hidden by now. Tab then starts at the surface.
  if (document.activeElement !== marker) marker.remove();
}

/** The surface the user is in: the last one opened. Svelte mounts a child
 * before its parent, so one inside another is above it in any order. */
function topSurface(): HTMLElement | undefined {
  let top: HTMLElement | undefined;
  for (const surface of openSurfaces) {
    if (!top || !surface.contains(top)) top = surface;
  }
  return top;
}

/** Focus the trigger, or the nearest tab stop when it cannot take focus. */
function restoreFocus(previous: HTMLElement | null, path: Step[], surface: HTMLElement): void {
  // As with a native dialog, the page stays where the user scrolled it.
  previous?.focus({ preventScroll: true });
  if (previous && document.activeElement === previous) return;
  // The one that stands in for the trigger may be out of view, so show it.
  nearestStop(path, surface)?.focus();
}

/** First (or last) visible, enabled tab stop inside `surface`. */
export function firstTabStop(surface: HTMLElement): HTMLElement | null {
  return edgeStop(surface, false);
}

/**
 * Restore focus when a non-modal closable surface (FindBar, BottomDock)
 * unmounts. Captures the control that opened the surface on mount and returns
 * focus to it (or the nearest remaining tab stop) on teardown, unless the app
 * already moved focus somewhere else. Does not trap focus or lock body scroll.
 */
export function restoreFocusOnClose(surface: HTMLElement): () => void {
  const previous = focusTrigger(surface);
  const path = pathTo(previous);
  let surfacePath = pathTo(surface);
  let interactedInside = surface.contains(document.activeElement);

  const onEnter = () => {
    interactedInside = true;
    surfacePath = pathTo(surface);
  };
  surface.addEventListener("focusin", onEnter);
  surface.addEventListener("pointerdown", onEnter);

  const restore = () => {
    if (!focusIsLost(surface)) return;
    if (previous) {
      restoreFocus(previous, path, surface);
    } else if (interactedInside) {
      nearestStop(surfacePath, surface)?.focus({ preventScroll: true });
    }
  };

  return () => {
    surface.removeEventListener("focusin", onEnter);
    surface.removeEventListener("pointerdown", onEnter);
    restore();
    queueMicrotask(restore);
  };
}

/**
 * Keep Tab / Shift+Tab cycling inside an overlaying surface (such as
 * CollapsibleSidebar in overlay mode) without locking body scroll or stealing
 * focus from controls outside the surface. Guards at both edges wrap focus
 * back into the surface when leaving from inside, and enter at the expected
 * end when tabbing in from outside.
 */
export function containOverlayFocus(surface: HTMLElement): () => void {
  const hadTabindex = surface.hasAttribute("tabindex");
  if (!hadTabindex) surface.tabIndex = -1;
  const wrapTo = (last: boolean) => {
    const stop = edgeStop(surface, last);
    stop?.focus({ preventScroll: true });
    if (!stop || !surface.contains(document.activeElement)) {
      surface.focus({ preventScroll: true });
    }
  };
  const startGuard = focusGuard((event) => {
    const fromInside = event.relatedTarget instanceof Node && surface.contains(event.relatedTarget);
    wrapTo(fromInside);
  });
  const endGuard = focusGuard((event) => {
    const fromInside = event.relatedTarget instanceof Node && surface.contains(event.relatedTarget);
    wrapTo(!fromInside);
  });
  surface.before(startGuard);
  surface.after(endGuard);
  return () => {
    startGuard.remove();
    endGuard.remove();
    if (!hadTabindex) surface.removeAttribute("tabindex");
  };
}

export function trapFocus(surface: HTMLElement): () => void {
  const previous = focusTrigger(surface);
  const path = pathTo(previous);

  // Initial focus: the first [autofocus] descendant that can actually take
  // focus (visible, not disabled). Verify focus really moved into the
  // surface — a hidden/disabled autofocus target would otherwise leave
  // focus behind the overlay, outside the trap.
  const autofocusTarget = Array.from(surface.querySelectorAll<HTMLElement>("[autofocus]")).find(
    (el) => el.offsetParent !== null && !(el as HTMLElement & { disabled?: boolean }).disabled,
  );
  autofocusTarget?.focus();
  if (!surface.contains(document.activeElement)) {
    surface.focus();
  }

  // The browser moves focus on Tab, so the order is always its own and
  // focus can enter an iframe and come back out. Tab past either end
  // lands on a guard, which wraps focus to the other end.
  const wrapTo = (last: boolean) => {
    const stop = edgeStop(surface, last);
    stop?.focus();
    if (!stop || !surface.contains(document.activeElement)) surface.focus();
  };
  const startGuard = focusGuard(() => wrapTo(true));
  const endGuard = focusGuard(() => wrapTo(false));
  surface.before(startGuard);
  surface.after(endGuard);
  const unlockScroll = lockBodyScroll();
  openSurfaces.add(surface);

  // The element in the surface that has focus, and the gap it left once it
  // was removed and the surface took focus instead. The gap stays while the
  // user scrolls, which moves focus to the scrolling part.
  let focused: Element | null = document.activeElement;
  let gap: Gap | undefined;
  let scroller: HTMLElement | undefined;
  const onFocusIn = (event: FocusEvent) => {
    focused = event.target as Element;
    gap = undefined;
  };
  const onFocusOut = ({ relatedTarget }: FocusEvent) => {
    if (relatedTarget && !surface.contains(relatedTarget as Node)) focused = null;
  };
  surface.addEventListener("focusin", onFocusIn);
  surface.addEventListener("focusout", onFocusOut);
  const removals = new MutationObserver((records) => {
    const gone = focused;
    const lost = gone !== null && !surface.contains(gone);
    if (gap || lost) gap = gapAfter(records, gone, gap);
    if (!lost) return;
    // The app, or a component such as a menu, may move focus itself once its
    // update is done.
    setTimeout(() => {
      if (focused !== gone || topSurface() !== surface) return;
      if (document.activeElement && document.activeElement !== document.body) return;
      const left = gap;
      surface.focus({ preventScroll: true });
      gap = left;
    });
  });
  removals.observe(surface, { childList: true, subtree: true });

  const onTab = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || event.defaultPrevented) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target !== surface && event.target !== scroller) return;
    if (gap && surface.contains(gap.parent)) focusGap(gap);
  };
  surface.addEventListener("keydown", onTab);
  const onScrollKey = (event: KeyboardEvent) => {
    if (!SCROLL_KEYS.has(event.key) || event.defaultPrevented) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // The app may have moved focus for this key.
    if (event.target !== surface || document.activeElement !== surface) return;
    scroller = scrollingPart(surface);
    if (!scroller) return;
    // The browser scrolls whatever has focus once this handler is done.
    const left = gap;
    focusForNow(scroller);
    gap = left;
  };
  // Last on the window for each press, after the app's own handlers, which may
  // use the key and may have been added later than this surface.
  const listenLast = () => {
    window.removeEventListener("keydown", onScrollKey);
    window.addEventListener("keydown", onScrollKey);
  };
  window.addEventListener("keydown", listenLast, true);

  return () => {
    removals.disconnect();
    surface.removeEventListener("focusin", onFocusIn);
    surface.removeEventListener("focusout", onFocusOut);
    window.removeEventListener("keydown", listenLast, true);
    window.removeEventListener("keydown", onScrollKey);
    surface.removeEventListener("keydown", onTab);
    startGuard.remove();
    endGuard.remove();
    unlockScroll();
    openSurfaces.delete(surface);
    if (focusIsLost(surface)) restoreFocus(previous, path, surface);
    // Svelte removes a block's DOM before it runs the block's teardowns, but
    // the update that closed the surface can remove the focused element later
    // on, such as a confirmed delete that drops the trigger's row. Look again
    // once that update is done.
    queueMicrotask(() => {
      if (focusIsLost(surface)) restoreFocus(previous, path, surface);
    });
  };
}
