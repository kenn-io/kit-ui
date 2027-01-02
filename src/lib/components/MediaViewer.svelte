<script lang="ts">
  import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
  import XIcon from "@lucide/svelte/icons/x";
  import ZoomInIcon from "@lucide/svelte/icons/zoom-in";
  import ZoomOutIcon from "@lucide/svelte/icons/zoom-out";
  import { untrack } from "svelte";
  import type { MediaViewerItem, MediaViewerVideoItem } from "../utils/media-gallery.js";
  import { SCROLL_KEYS, trapFocus } from "../utils/focus-trap.js";
  import { backdropCloses } from "../utils/overlay.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { attachPanZoom, type PanZoom } from "../utils/pan-zoom.js";
  import { appShortcuts } from "../utils/shortcuts.js";
  import { IMAGE_DIFF_MODES, type ImageDiffMode } from "./image-diff.js";
  import ImageDiff from "./ImageDiff.svelte";
  import Spinner from "./Spinner.svelte";
  import VideoPlayer from "./VideoPlayer.svelte";
  import IconButton from "./IconButton.svelte";

  const ZOOM_STEP = 1.5;
  const PAN_STEP = 80;
  const DEFAULT_MAX_SCALE = 8;

  interface Props {
    /** What to show; with more than one item the viewer pages between
     * them (buttons, ArrowLeft/ArrowRight), wrapping at the ends. An
     * empty list renders nothing. */
    items: MediaViewerItem[];
    /** Index of the item on display; out-of-range values wrap. */
    index?: number;
    onclose: () => void;
    /** Suspend app-level keyboard handling while open; returns the
     * restore function. Defaults to an `appShortcuts` scope. */
    onViewerOpen?: () => () => void;
    closeLabel?: string;
    resetLabel?: string;
    zoomInLabel?: string;
    zoomOutLabel?: string;
    previousLabel?: string;
    nextLabel?: string;
    /** Shown in place of an image when it fails to load. */
    errorLabel?: string;
    /** Announced while an image is loading. */
    loadingLabel?: string;
    /** Shown in place of a video when it fails to load. */
    videoErrorLabel?: string;
    /** Accessible name when the item has none (an image with empty alt). */
    fallbackLabel?: string;
    /** Visible position counter when paging (1-based). */
    formatCounter?: (position: number, total: number) => string;
    /** Accessible name when paging, from the item's name (1-based). */
    formatLabel?: (label: string, position: number, total: number) => string;
  }

  let {
    items,
    index = $bindable(0),
    onclose,
    onViewerOpen = () => appShortcuts.pushScope("kit-media-viewer"),
    closeLabel = "Close expanded view",
    resetLabel = "Reset view",
    zoomInLabel = "Zoom in",
    zoomOutLabel = "Zoom out",
    previousLabel = "Previous item",
    nextLabel = "Next item",
    errorLabel = "Unable to load image",
    loadingLabel = "Loading image",
    videoErrorLabel = "Unable to load video",
    fallbackLabel = "Expanded view",
    formatCounter = (position, total) => `${position} / ${total}`,
    formatLabel = (label, position, total) => `${label} (${position} of ${total})`,
  }: Props = $props();

  // index wrapped into range, so the item, counter, and label agree.
  const position = $derived(
    items.length > 0 ? ((index % items.length) + items.length) % items.length : 0,
  );
  const current = $derived(items[position]);
  const paged = $derived(items.length > 1);
  const itemLabel = $derived(
    (current?.kind === "image" ? current.alt : (current?.label ?? "")).trim() || fallbackLabel,
  );
  // Visible title: the image's own alt text, or an image diff's label.
  // Element labels are often generic ("Mermaid diagram"), so they stay
  // accessible names only.
  const caption = $derived(
    current?.kind === "image"
      ? current.alt.trim()
      : current?.kind === "image-diff"
        ? current.label.trim()
        : "",
  );
  const interactive = $derived(current?.kind === "video" || current?.kind === "image-diff");
  // Rendered caption height (one line or two), so the content clears
  // exactly what the caption covers.
  let captionHeight = $state(0);
  const dialogLabel = $derived(
    paged ? formatLabel(itemLabel, position + 1, items.length) : itemLabel,
  );

  // The dialog panel and the scrolling area of an image diff.
  let panelEl = $state<HTMLElement>();
  let viewportEl = $state<HTMLElement>();
  let imageStatus = $derived.by<"loading" | "loaded" | "error">(() => {
    void position;
    void current;
    return "loading";
  });
  let hadFocusInPanel = false;

  // Set by the viewport attachment; called by zoom/pan/reset controls and keys.
  let panZoom: PanZoom | null = null;
  let updateImageLimits: (() => void) | null = null;

  // The hook itself runs untracked: an app's hook typically reads and
  // writes its own state (a modal stack), which tracked inside the
  // attachment's effect would re-run the effect in a loop. The prop read
  // stays tracked, so a replacement hook swaps in.
  function suspendShortcuts() {
    const hook = onViewerOpen;
    return untrack(hook);
  }

  function step(delta: number): void {
    index = (position + delta + items.length) % items.length;
  }

  // One open of the viewer, from items arriving to items emptying (or
  // unmount). A host may keep the viewer mounted and clear `items` to close
  // it, so this state must not carry into the next open. Not reactive.
  function newSession() {
    return {
      // Set by the viewer's own close controls, so a video leaving because
      // the viewer closed reports whether it was playing.
      closing: false,
      // Where each video was when it left, and its sound, so paging back
      // resumes there (paused) instead of with what was handed over on open.
      leftAt: new WeakMap<
        MediaViewerVideoItem,
        { currentTime: number; muted: boolean; volume: number }
      >(),
    };
  }
  let session = newSession();
  // Active diff mode persists across paged image-diff items during one open
  // session (pinning the first displayed item's initialMode) and resets on a
  // fresh open.
  let diffMode = $state<ImageDiffMode | null>(null);
  const open = $derived(items.length > 0);
  // Runs before the new open's content mounts; a video that leaves keeps
  // the session it started in.
  $effect.pre(() => {
    if (open) {
      session = newSession();
      diffMode = null;
    }
  });
  $effect.pre(() => {
    void position;
    void current;
    hadFocusInPanel = !!panelEl?.contains(document.activeElement);
  });
  // Paging to a video or image diff removes the zoom/reset controls (and
  // vice versa). Return focus to the dialog right away so Escape and arrow
  // keys keep working without waiting on a fallback timer.
  $effect(() => {
    void position;
    void current;
    if (hadFocusInPanel && panelEl && !panelEl.contains(document.activeElement)) {
      panelEl.focus({ preventScroll: true });
    }
  });
  $effect.pre(() => {
    if (open && diffMode === null && current?.kind === "image-diff") {
      diffMode = current.initialMode ?? "two-up";
    }
  });
  const activeDiffMode = $derived<ImageDiffMode>(
    diffMode ?? (current?.kind === "image-diff" ? (current.initialMode ?? "two-up") : "two-up"),
  );

  function close(): void {
    session.closing = true;
    onclose();
  }

  function onkeydown(event: KeyboardEvent): void {
    // Keys stay inside the viewer: app-level listeners on window must not
    // also act on them.
    event.stopPropagation();
    if (event.defaultPrevented) return;
    const target = event.target instanceof Element ? event.target : null;
    const unmodified = !event.metaKey && !event.ctrlKey && !event.altKey;
    const inEditable = !!target?.closest("input, textarea, select, [contenteditable]");
    // Video players, range sliders, and mode radio groups own arrow keys.
    const ownsArrows = !!target?.closest(
      '.kit-video-player, .kit-image-diff input, .kit-image-diff [role="radiogroup"]',
    );
    const zoomedIn = !interactive && (panZoom?.getView().scale ?? 1) > 1.001;
    const pages = paged && unmodified && !ownsArrows && !zoomedIn;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (
      !interactive &&
      unmodified &&
      !inEditable &&
      (event.key === "+" || event.key === "=")
    ) {
      event.preventDefault();
      panZoom?.zoomBy(ZOOM_STEP);
    } else if (
      !interactive &&
      unmodified &&
      !inEditable &&
      (event.key === "-" || event.key === "_")
    ) {
      event.preventDefault();
      panZoom?.zoomBy(1 / ZOOM_STEP);
    } else if (!interactive && unmodified && !inEditable && event.key === "0") {
      event.preventDefault();
      panZoom?.reset();
    } else if (zoomedIn && unmodified && !inEditable && event.key === "ArrowLeft") {
      event.preventDefault();
      panZoom?.panBy(PAN_STEP, 0);
    } else if (zoomedIn && unmodified && !inEditable && event.key === "ArrowRight") {
      event.preventDefault();
      panZoom?.panBy(-PAN_STEP, 0);
    } else if (zoomedIn && unmodified && !inEditable && event.key === "ArrowUp") {
      event.preventDefault();
      panZoom?.panBy(0, PAN_STEP);
    } else if (zoomedIn && unmodified && !inEditable && event.key === "ArrowDown") {
      event.preventDefault();
      panZoom?.panBy(0, -PAN_STEP);
    } else if (pages && event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (pages && event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (current?.kind === "image-diff" && unmodified && !inEditable) {
      // Focus is on the dialog, around the scrolling area. The browser scrolls
      // whatever has focus once this handler is done.
      // The app may have moved the focus for this key.
      if (
        SCROLL_KEYS.has(event.key) &&
        target === event.currentTarget &&
        document.activeElement === target
      ) {
        viewportEl?.focus({ preventScroll: true });
      }
      const picked = IMAGE_DIFF_MODES[Number(event.key) - 1];
      if (picked) {
        event.preventDefault();
        diffMode = picked;
      }
    }
  }

  function observeImage(img: HTMLImageElement) {
    const updateLimits = () => {
      if (!panZoom || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
      const width = img.offsetWidth;
      const height = img.offsetHeight;
      if (width <= 0 || height <= 0) return;
      // Raise maxScale above the default 8x when a very tall or wide image
      // was shrunk far below its natural size so the user can always zoom
      // past 1:1 CSS pixels to read small text.
      const naturalRatio = Math.max(img.naturalWidth / width, img.naturalHeight / height);
      panZoom.setLimits({ maxScale: Math.max(DEFAULT_MAX_SCALE, Math.ceil(naturalRatio * 1.5)) });
    };
    const onLoad = () => {
      imageStatus = "loaded";
      updateLimits();
    };
    const onError = () => {
      imageStatus = "error";
    };
    updateImageLimits = updateLimits;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateLimits);
    observer?.observe(img);
    img.addEventListener("load", onLoad);
    img.addEventListener("error", onError);
    if (!img.getAttribute("src")) {
      imageStatus = "error";
    } else if (img.complete) {
      if (img.naturalWidth > 0) onLoad();
      else onError();
    }
    return () => {
      if (updateImageLimits === updateLimits) updateImageLimits = null;
      observer?.disconnect();
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
    };
  }

  function panZoomViewport(viewport: HTMLElement) {
    const pan = viewport.firstElementChild as HTMLElement;
    const handle = attachPanZoom(viewport, pan, {
      onSwipe: (direction) => {
        if (paged) step(direction);
      },
    });
    panZoom = handle;
    updateImageLimits?.();
    return () => {
      handle.destroy();
      if (panZoom === handle) panZoom = null;
    };
  }

  function playVideo(item: MediaViewerVideoItem) {
    return (video: HTMLVideoElement) => {
      // This open's state, kept for the cleanup even after it ends.
      const own = untrack(() => session);
      const left = untrack(() => own.leftAt.get(item));
      const start = untrack(() => ({
        currentTime: left?.currentTime ?? item.currentTime ?? 0,
        playing: !left && (item.playing ?? false),
      }));
      // Muted and volume carry over before anything plays, so an inline
      // player the user muted does not turn audible here.
      const muted = left?.muted ?? untrack(() => item.muted);
      const volume = left?.volume ?? untrack(() => item.volume);
      if (muted !== undefined) video.muted = muted;
      if (volume !== undefined) video.volume = volume;
      // Seeking needs metadata; until then the video still reports 0.
      let ready = false;
      const begin = () => {
        ready = true;
        // The CSS sizes the video's box from this ratio, so the box is
        // the picture and the controls sit on it.
        if (video.videoWidth > 0 && video.videoHeight > 0)
          video
            .closest<HTMLElement>(".kit-video-player")
            ?.style.setProperty(
              "--kit-media-viewer-video-ratio",
              String(video.videoWidth / video.videoHeight),
            );
        if (start.currentTime > 0) video.currentTime = start.currentTime;
      };
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) begin();
      else video.addEventListener("loadedmetadata", begin, { once: true });
      // Request playback now so the native paused state includes choices
      // made before metadata loads, even before play/pause events arrive.
      // Autoplay rejection leaves the controls available.
      if (start.playing && video.paused) video.play().catch(() => {});
      return () => {
        video.removeEventListener("loadedmetadata", begin);
        const state = {
          currentTime: ready ? video.currentTime : start.currentTime,
          playing: !video.paused && !video.ended,
        };
        video.pause();
        own.leftAt.set(item, {
          currentTime: state.currentTime,
          muted: video.muted,
          volume: video.volume,
        });
        untrack(() => item.onleave)?.({
          currentTime: state.currentTime,
          playing: own.closing && state.playing,
          muted: video.muted,
          volume: video.volume,
        });
      };
    };
  }

  function cloneInto(element: Element) {
    return (host: HTMLElement) => {
      host.append(element.cloneNode(true));
      return () => host.replaceChildren();
    };
  }
</script>

{#if current}
  <div
    class="kit-media-viewer"
    role="presentation"
    {@attach backdropCloses(close)}
    {@attach suspendShortcuts}
  >
    <div
      bind:this={panelEl}
      class="kit-media-viewer__panel"
      role="dialog"
      aria-modal="true"
      aria-label={dialogLabel}
      tabindex="-1"
      class:kit-media-viewer__panel--captioned={caption}
      style:--kit-media-viewer-caption-height={caption ? `${captionHeight}px` : undefined}
      style:--kit-media-viewer-bg={current?.kind === "element" ? current.background : undefined}
      {onkeydown}
      {@attach trapFocus}
    >
      <!-- A new viewport (pan and zoom reset) when paging, and when a
        different item takes the current index. -->
      {#key position}
        {#key current}
          <!-- Video players and image diffs own their own pointer input, so they
            get no pan, zoom, double-tap zoom, or swipe paging. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            bind:this={viewportEl}
            tabindex={current?.kind === "image-diff" ? -1 : undefined}
            class={[
              "kit-media-viewer__viewport",
              current?.kind === "video" && "kit-media-viewer__viewport--video",
              current?.kind === "image-diff" && "kit-media-viewer__viewport--diff",
            ]}
            {@attach !interactive && panZoomViewport}
            {@attach current?.kind === "image-diff" && overlayScrollbars({ axis: "y" })}
          >
            <div
              class={[
                "kit-media-viewer__pan",
                current?.kind === "element" && "kit-media-viewer__pan--element",
                current?.kind === "video" && "kit-media-viewer__pan--video",
                current?.kind === "image-diff" && "kit-media-viewer__pan--diff",
                current?.kind === "element" && current.class,
              ]}
            >
              {#if current?.kind === "image"}
                {#if imageStatus === "error"}
                  <p class="kit-media-viewer__error" role="status">{errorLabel}</p>
                {:else}
                  {#if imageStatus === "loading"}
                    <div class="kit-media-viewer__loading" role="status">
                      <Spinner size={24} label={loadingLabel} />
                    </div>
                  {/if}
                  <img
                    class={[
                      "kit-media-viewer__img",
                      imageStatus === "loading" && "kit-media-viewer__img--loading",
                    ]}
                    src={current.src}
                    alt={current.alt}
                    {@attach observeImage}
                  />
                {/if}
              {:else if current?.kind === "image-diff"}
                <ImageDiff
                  before={current.before}
                  after={current.after}
                  mode={activeDiffMode}
                  onmodechange={(next) => (diffMode = next)}
                  beforeLabel={current.diffLabels?.beforeLabel}
                  afterLabel={current.diffLabels?.afterLabel}
                  modeLabels={current.diffLabels?.modeLabels}
                  modeAriaLabel={current.diffLabels?.modeAriaLabel}
                  swipeAriaLabel={current.diffLabels?.swipeAriaLabel}
                  opacityAriaLabel={current.diffLabels?.opacityAriaLabel}
                  errorLabel={current.diffLabels?.errorLabel}
                />
              {:else if current?.kind === "video"}
                <VideoPlayer
                  class="kit-media-viewer__video"
                  src={current.src || undefined}
                  sources={current.src ? [] : (current.sources ?? [])}
                  label={current.label}
                  errorLabel={videoErrorLabel}
                  expandable={false}
                  videoAttachment={playVideo(current)}
                />
              {:else if current?.kind === "element"}
                <div class="kit-media-viewer__element" {@attach cloneInto(current.element)}></div>
              {/if}
            </div>
          </div>
        {/key}
      {/key}

      <!-- Hidden from assistive tech: the dialog's name and the image's alt
        already carry this text. -->
      {#if caption}
        <p
          class="kit-media-viewer__caption"
          aria-hidden="true"
          title={caption}
          bind:offsetHeight={captionHeight}
        >
          {caption}
        </p>
      {/if}

      <IconButton class="kit-media-viewer__close" ariaLabel={closeLabel} onclick={close}>
        <XIcon size="16" strokeWidth="2" aria-hidden="true" />
      </IconButton>

      {#if paged}
        <IconButton
          class="kit-media-viewer__step kit-media-viewer__step--previous"
          ariaLabel={previousLabel}
          onclick={() => step(-1)}
        >
          <ChevronLeftIcon size="18" strokeWidth="2" aria-hidden="true" />
        </IconButton>
        <IconButton
          class="kit-media-viewer__step kit-media-viewer__step--next"
          ariaLabel={nextLabel}
          onclick={() => step(1)}
        >
          <ChevronRightIcon size="18" strokeWidth="2" aria-hidden="true" />
        </IconButton>
        <p class="kit-media-viewer__counter" aria-hidden="true">
          {formatCounter(position + 1, items.length)}
        </p>
      {/if}

      {#if !interactive}
        <div class="kit-media-viewer__zoom">
          <IconButton
            class="kit-media-viewer__zoom-out"
            ariaLabel={zoomOutLabel}
            onclick={() => panZoom?.zoomBy(1 / ZOOM_STEP)}
          >
            <ZoomOutIcon size="16" strokeWidth="2" aria-hidden="true" />
          </IconButton>
          <IconButton
            class="kit-media-viewer__zoom-in"
            ariaLabel={zoomInLabel}
            onclick={() => panZoom?.zoomBy(ZOOM_STEP)}
          >
            <ZoomInIcon size="16" strokeWidth="2" aria-hidden="true" />
          </IconButton>
          <IconButton
            class="kit-media-viewer__reset"
            ariaLabel={resetLabel}
            onclick={() => panZoom?.reset()}
          >
            <RotateCcwIcon size="16" strokeWidth="2" aria-hidden="true" />
          </IconButton>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .kit-media-viewer {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--viewer-scrim, rgba(1, 4, 9, 0.72));
  }

  /* Sized purely in viewport units: large content (long sequence
   * diagrams, full-page screenshots) is the reason to expand. dvh keeps
   * mobile browser bars from covering the bottom edge. */
  .kit-media-viewer__panel {
    --kit-media-viewer-step: 36px;
    /* Close and reset button size; the caption clears the close button. */
    --kit-media-viewer-control: 28px;
    /* Space above and below the content, kept clear of the controls. */
    --kit-media-viewer-inset-base: 64px;
    /* Top band the caption covers; the content is centered, so the
     * inset reserves it on both sides. */
    --kit-media-viewer-caption-band: 0px;
    --kit-media-viewer-inset-y: max(
      var(--kit-media-viewer-inset-base),
      2 * var(--kit-media-viewer-caption-band)
    );
    position: relative;
    width: 90vw;
    /* vh first: browsers without dvh drop that line and keep this one. */
    height: 90vh;
    height: 90dvh;
    overflow: hidden;
    background: var(--kit-media-viewer-bg, var(--bg-surface));
    border: var(--border-width) solid var(--border-default);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
  }

  /* The caption sits in the top band, so content starts below it. */
  .kit-media-viewer__panel--captioned {
    --kit-media-viewer-caption-band: calc(
      var(--space-5) + var(--kit-media-viewer-caption-height, 0px) + var(--space-5)
    );
  }

  .kit-media-viewer__panel:focus {
    outline: none;
  }

  .kit-media-viewer__viewport {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
  }

  .kit-media-viewer__viewport:global([data-panning]) {
    cursor: grabbing;
  }

  /* Inset keeps content clear of the corner and edge controls. */
  .kit-media-viewer__pan {
    position: relative;
    width: calc(100% - 128px);
    height: calc(100% - var(--kit-media-viewer-inset-y));
    display: flex;
    align-items: center;
    justify-content: center;
    transform-origin: center center;
    transition: transform 120ms ease-out;
    /* No will-change: Chromium would keep a fixed raster of vector
     * content and blur it when zoomed. */
  }

  /* Images keep their natural size when it fits; they never upscale. */
  .kit-media-viewer__img {
    display: block;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }

  .kit-media-viewer__img--loading {
    opacity: 0;
  }

  .kit-media-viewer__loading {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  .kit-media-viewer__error {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
    text-align: center;
  }

  .kit-media-viewer__pan--video {
    container-type: size;
  }

  /* A video grows or shrinks to the largest box that fits, keeping the
   * picture's aspect ratio. The box is the picture, not a letterboxed
   * area around it, so the controls sit on the picture. The ratio comes
   * from the video's metadata; 16:9 holds its place until then. */
  .kit-media-viewer__pan--video :global(.kit-media-viewer__video) {
    --kit-media-viewer-video-ratio: 1.7778;
    width: min(100cqw, 100cqh * var(--kit-media-viewer-video-ratio));
    aspect-ratio: var(--kit-media-viewer-video-ratio);
  }

  .kit-media-viewer__img {
    user-select: none;
    -webkit-user-drag: none;
  }

  .kit-media-viewer__viewport--video {
    cursor: auto;
    touch-action: auto;
  }

  .kit-media-viewer__viewport--diff {
    cursor: auto;
    touch-action: auto;
    align-items: flex-start;
    overflow-y: auto;
    outline: none;
  }

  .kit-media-viewer__pan--diff {
    box-sizing: border-box;
    max-width: 1120px;
    height: auto;
    min-height: 100%;
    padding-top: max(var(--space-6), var(--kit-media-viewer-caption-band));
    padding-bottom: var(--kit-media-viewer-inset-base);
    align-items: center;
  }

  .kit-media-viewer__element {
    display: contents;
  }

  /* Vector content (diagrams) scales to fill the space, keeping its
   * aspect ratio through the svg viewBox. !important beats the inline
   * max-width Mermaid writes (its natural width), which would otherwise
   * keep small diagrams small in the expanded view. */
  .kit-media-viewer__pan--element :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
    max-width: 100% !important;
    max-height: 100%;
  }

  .kit-media-viewer__panel :global(.kit-media-viewer__close),
  .kit-media-viewer__panel :global(.kit-media-viewer__step),
  .kit-media-viewer__zoom :global(.kit-icon-button) {
    color: var(--text-secondary);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--border-muted);
    box-shadow: var(--shadow-sm);
  }

  .kit-media-viewer__panel :global(.kit-media-viewer__close),
  .kit-media-viewer__panel :global(.kit-media-viewer__step) {
    position: absolute;
    z-index: 1;
  }

  /* Sized here rather than from an inherited --kit-control-height, so
   * the caption's inset always matches the close button. */
  .kit-media-viewer__panel :global(.kit-media-viewer__close),
  .kit-media-viewer__zoom :global(.kit-icon-button) {
    width: var(--kit-media-viewer-control);
    height: var(--kit-media-viewer-control);
  }

  .kit-media-viewer__panel :global(.kit-media-viewer__close) {
    top: var(--space-5);
    right: var(--space-5);
  }

  .kit-media-viewer__zoom {
    position: absolute;
    right: var(--space-5);
    bottom: var(--space-5);
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  /* Centered with top, not transform: .kit-control-states owns the
   * button's transform for its pressed state. */
  .kit-media-viewer__panel :global(.kit-media-viewer__step) {
    top: calc(50% - var(--kit-media-viewer-step) / 2);
    width: var(--kit-media-viewer-step);
    height: var(--kit-media-viewer-step);
  }

  .kit-media-viewer__panel :global(.kit-media-viewer__step--previous) {
    left: var(--space-5);
  }

  .kit-media-viewer__panel :global(.kit-media-viewer__step--next) {
    right: var(--space-5);
  }

  /* Centered between the panel edges, clear of the close button on
   * both sides; long alt text wraps to two lines, then truncates (the
   * title attribute has the rest). */
  .kit-media-viewer__caption {
    --kit-media-viewer-caption-inset: calc(
      var(--space-5) + var(--kit-media-viewer-control) + var(--space-4)
    );
    position: absolute;
    top: var(--space-5);
    left: var(--kit-media-viewer-caption-inset);
    right: var(--kit-media-viewer-caption-inset);
    z-index: 1;
    display: -webkit-box;
    width: fit-content;
    margin: 0 auto;
    padding: var(--space-2) var(--space-4);
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    color: var(--text-primary);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--border-muted);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sm);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-medium);
    line-height: 1.4;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .kit-media-viewer__counter {
    position: absolute;
    bottom: var(--space-5);
    left: 50%;
    z-index: 1;
    margin: 0;
    padding: var(--space-1) var(--space-3);
    transform: translateX(-50%);
    color: var(--text-secondary);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--border-muted);
    border-radius: var(--radius-md);
    font-size: var(--font-size-sm);
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .kit-media-viewer__pan {
      transition: none;
    }
  }

  /* Finger-sized controls on touch devices. */
  @media (hover: none), (pointer: coarse) {
    .kit-media-viewer__panel {
      --kit-media-viewer-step: 44px;
      --kit-media-viewer-control: 44px;
    }
  }

  @media (max-width: 640px) {
    .kit-media-viewer__panel {
      --kit-media-viewer-inset-base: 112px;
    }

    .kit-media-viewer__pan {
      width: calc(100% - 32px);
    }

    .kit-media-viewer__panel :global(.kit-media-viewer__step) {
      top: auto;
      bottom: var(--space-5);
    }

    .kit-media-viewer__panel :global(.kit-media-viewer__step--next) {
      right: auto;
      left: calc(var(--space-5) + var(--kit-media-viewer-step) + var(--space-4));
    }

    /* Stack zoom buttons vertically so they stay clear of the centered
     * counter on narrow phone screens. */
    .kit-media-viewer__zoom {
      flex-direction: column;
    }
  }
</style>
