<script lang="ts">
  import { setContext, tick, type Snippet } from "svelte";
  import {
    menuContextKey,
    type MenuAlign,
    type MenuAnchorPoint,
    type MenuContext,
    type MenuInitialFocus,
    type MenuItemRegistration,
  } from "./menu.js";
  import { foldText } from "../utils/text-match.js";

  interface Props {
    open?: boolean;
    align?: MenuAlign;
    /** Opens the content at a viewport point instead of below a trigger (context menus). */
    anchor?: MenuAnchorPoint | undefined;
    /** Receives focus when a trigger-less menu closes, such as the right-clicked row. */
    returnFocus?: HTMLElement | undefined;
    onopenchange?: (open: boolean) => void;
    class?: string;
    children: Snippet;
  }

  let {
    open = $bindable(false),
    align = "start",
    anchor,
    returnFocus,
    onopenchange,
    class: className = "",
    children,
  }: Props = $props();

  const id = $props.id();
  let triggerElement = $state<HTMLButtonElement>();
  let contentElement = $state<HTMLElement>();
  let initialFocus = $state<MenuInitialFocus>("first");
  const items = new Set<MenuItemRegistration>();

  function setOpen(next: boolean): void {
    if (open === next) return;
    open = next;
    onopenchange?.(next);
  }

  function orderedItems(): MenuItemRegistration[] {
    return [...items]
      .filter((item) => item.element()?.isConnected)
      .sort((left, right) => {
        const leftElement = left.element();
        const rightElement = right.element();
        if (!leftElement || !rightElement) return 0;
        return leftElement.compareDocumentPosition(rightElement) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1;
      });
  }

  // focus() would also scroll every scroller around the menu, such as the page
  // behind a sticky header. Only the menu's own list scrolls to the item.
  function focusItem(item: MenuItemRegistration | undefined): void {
    const element = item?.element();
    if (!element) return;
    element.focus({ preventScroll: true });
    const list = contentElement;
    if (!list) return;
    const box = element.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    // Rects are zoomed pixels and scrollTop is unzoomed CSS pixels. Engines
    // without currentCSSZoom (WebKit's Linux ports) report no zoom.
    const zoom = list.currentCSSZoom ?? 1;
    if (box.top < view.top) list.scrollTop -= (view.top - box.top) / zoom;
    else if (box.bottom > view.bottom) list.scrollTop += (box.bottom - view.bottom) / zoom;
    // A long label can scroll the list sideways; bring the item's start back.
    if (box.left < view.left) list.scrollLeft -= (view.left - box.left) / zoom;
    else if (box.right > view.right) list.scrollLeft += (box.right - view.right) / zoom;
  }

  // The item with focus and the items around it, for when it is removed.
  let focused: { item: MenuItemRegistration; ordered: MenuItemRegistration[] } | undefined;

  // An update that removes the focused item drops focus to the page, where the
  // menu's keys do nothing. The item after it takes it, else the one before.
  // When the update replaced them all, the new item in its place does.
  async function focusReplacement(
    removed: MenuItemRegistration,
    before: MenuItemRegistration[],
  ): Promise<void> {
    await tick();
    if (!open || !contentElement || document.activeElement !== document.body) return;
    const ordered = orderedItems();
    const index = before.indexOf(removed);
    const item =
      before.slice(index + 1).find((other) => ordered.includes(other)) ??
      before
        .slice(0, index)
        .reverse()
        .find((other) => ordered.includes(other)) ??
      ordered[Math.min(index, ordered.length - 1)];
    if (item) focusItem(item);
    else contentElement.focus({ preventScroll: true });
  }

  const context: MenuContext = {
    id,
    get open() {
      return open;
    },
    get align() {
      return align;
    },
    get anchor() {
      return anchor;
    },
    triggerElement: () => triggerElement,
    contentElement: () => contentElement,
    focusReturnElement: () => triggerElement ?? returnFocus,
    setTriggerElement: (element) => (triggerElement = element),
    setContentElement: (element) => (contentElement = element),
    openMenu(focus) {
      initialFocus = focus;
      setOpen(true);
    },
    closeMenu(restoreFocus) {
      // Synchronous, so an item whose onselect moves focus elsewhere (a
      // dialog, a field) keeps it.
      if (restoreFocus) context.focusReturnElement()?.focus({ preventScroll: true });
      setOpen(false);
    },
    registerItem(item) {
      items.add(item);
      return () => {
        items.delete(item);
        if (open && focused?.item === item) void focusReplacement(item, focused.ordered);
      };
    },
    noteFocus(element) {
      const ordered = orderedItems();
      const item = ordered.find((other) => other.element() === element);
      focused = item && { item, ordered };
    },
    focusInitialItem() {
      const ordered = orderedItems();
      focusItem(initialFocus === "last" ? ordered.at(-1) : ordered[0]);
    },
    focusRelativeItem(direction) {
      const ordered = orderedItems();
      if (ordered.length === 0) return;
      const current = ordered.findIndex((item) => item.element() === document.activeElement);
      const next = current < 0 ? (direction === 1 ? 0 : ordered.length - 1) : current + direction;
      focusItem(ordered[(next + ordered.length) % ordered.length]);
    },
    focusEdgeItem(edge) {
      const ordered = orderedItems();
      focusItem(edge === "last" ? ordered.at(-1) : ordered[0]);
    },
    focusItemByPrefix(prefix) {
      const ordered = orderedItems();
      if (ordered.length === 0) return;
      const current = ordered.findIndex((item) => item.element() === document.activeElement);
      const needle = foldText(prefix);
      for (let offset = 1; offset <= ordered.length; offset += 1) {
        const item = ordered[(Math.max(current, -1) + offset) % ordered.length];
        if (item && foldText(item.textValue().trim()).startsWith(needle)) {
          focusItem(item);
          return;
        }
      }
    },
  };

  setContext(menuContextKey, context);
</script>

<div class={["kit-menu", className]}>
  {@render children()}
</div>

<style>
  .kit-menu {
    display: inline-block;
  }
</style>
