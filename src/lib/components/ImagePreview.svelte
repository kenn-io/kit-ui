<script lang="ts">
  import Maximize2Icon from "@lucide/svelte/icons/maximize-2";
  import {
    openMediaViewerGallery,
    registerMediaViewerItem,
    unregisterMediaViewerItem,
    type MediaViewerLabels,
  } from "../utils/media-gallery.js";

  interface Props {
    /** Image URL — remote, relative, or a data:/blob: URL. */
    src: string;
    alt: string;
    /** Caps the rendered image height (any CSS length). */
    maxHeight?: string;
    /** Click-to-expand into the full-viewport MediaViewer (default true),
     * which also pages through the page's other expandable media. */
    expandable?: boolean;
    /** Shown in place of the image when it fails to load. */
    errorLabel?: string;
    expandLabel?: string;
    closeLabel?: string;
    /** Other strings of the expanded view (see MediaViewer). */
    viewerLabels?: MediaViewerLabels;
  }

  let {
    src,
    alt,
    maxHeight = "70vh",
    expandable = true,
    errorLabel = "Unable to load image",
    expandLabel = "Open image in expanded view",
    closeLabel = "Close expanded image",
    viewerLabels = {},
  }: Props = $props();

  // Tracking URLs (rather than booleans) means a src change automatically
  // resets error, loaded, and fill state without an effect.
  let failedSrc = $state<string | null>(null);
  const failed = $derived(failedSrc === src);
  let loadedSrc = $state<string | null>(null);
  const loaded = $derived(loadedSrc === src);
  // An SVG that declares only a viewBox has an aspect ratio but no natural
  // size, so it lays out at zero width inside the shrink-to-fit trigger.
  // Such an image fills the panel instead; tracked per URL like failedSrc.
  let fillSrc = $state<string | null>(null);
  const fill = $derived(fillSrc === src);

  function measureNaturalSize(img: HTMLImageElement): void {
    if (!img.complete || img.naturalWidth === 0 || img.clientWidth > 0) return;
    // A zero-width image only means "no natural size" when it had room to
    // grow; a hidden or zero-width panel squeezes every image to nothing.
    const panel = img.closest<HTMLElement>(".kit-image-preview");
    if (!panel || panel.getClientRects().length === 0) return;
    const style = getComputedStyle(panel);
    const room =
      panel.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight);
    if (room > 0) fillSrc = src;
  }

  function watchImage(url: string) {
    return (img: HTMLImageElement) => {
      if (img.complete && img.naturalWidth > 0) {
        loadedSrc = url;
        measureNaturalSize(img);
      }
    };
  }

  function handleLoad(url: string, img: HTMLImageElement): void {
    loadedSrc = url;
    measureNaturalSize(img);
  }

  // An image that loads while hidden cannot be measured on load, and showing
  // it fires no new load event. The panel gains a size when it is shown, so
  // measure again then.
  function remeasureWhenShown(panel: HTMLElement) {
    const observer = new ResizeObserver(() => {
      const img = panel.querySelector<HTMLImageElement>(".kit-image-preview__img");
      if (img) measureNaturalSize(img);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }

  const triggerLabel = $derived(alt.trim() ? `${expandLabel}: ${alt}` : expandLabel);

  // Close function of a viewer this preview opened; the viewer lives on
  // document.body, so it must not outlive the preview.
  let closeOwnViewer: (() => void) | null = null;

  async function openViewer(trigger: HTMLElement): Promise<void> {
    // Unmounting meanwhile unregisters the trigger, and the gallery then
    // opens nothing.
    const close: () => void = await openMediaViewerGallery(trigger, {
      ...viewerLabels,
      closeLabel,
      trigger,
      onClose: () => {
        if (closeOwnViewer === close) closeOwnViewer = null;
      },
    });
    closeOwnViewer = close;
  }

  // The trigger is this preview's entry in the page gallery; the item is
  // read at open time, so it always reflects the current src/alt.
  function galleryEntry(trigger: HTMLElement) {
    registerMediaViewerItem(trigger, () => ({ kind: "image", src, alt }));
    return () => {
      unregisterMediaViewerItem(trigger);
      closeOwnViewer?.();
    };
  }
</script>

<div class="kit-image-preview" class:kit-image-preview--fill={fill} {@attach remeasureWhenShown}>
  {#if failed}
    <p class="kit-image-preview__error">{errorLabel}</p>
  {:else if expandable}
    <button
      type="button"
      class="kit-image-preview__trigger kit-control-states"
      aria-label={triggerLabel}
      title={triggerLabel}
      onclick={(event) => void openViewer(event.currentTarget)}
      {@attach galleryEntry}
    >
      {#key src}
        <img
          class={["kit-image-preview__img", !loaded && "kit-image-preview__img--loading"]}
          {src}
          {alt}
          style:max-height={maxHeight}
          {@attach watchImage(src)}
          onload={(event) => handleLoad(src, event.currentTarget as HTMLImageElement)}
          onerror={() => (failedSrc = src)}
        />
      {/key}
      <span class="kit-image-preview__hint" aria-hidden="true">
        <Maximize2Icon size="14" strokeWidth="2" />
      </span>
    </button>
  {:else}
    {#key src}
      <img
        class={["kit-image-preview__img", !loaded && "kit-image-preview__img--loading"]}
        {src}
        {alt}
        style:max-height={maxHeight}
        {@attach watchImage(src)}
        onload={(event) => handleLoad(src, event.currentTarget as HTMLImageElement)}
        onerror={() => (failedSrc = src)}
      />
    {/key}
  {/if}
</div>

<style>
  .kit-image-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 240px;
    padding: var(--space-7);
    /* Checkerboard backdrop marks the surface as an image preview. */
    background:
      linear-gradient(45deg, var(--bg-inset) 25%, transparent 25%),
      linear-gradient(-45deg, var(--bg-inset) 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, var(--bg-inset) 75%),
      linear-gradient(-45deg, transparent 75%, var(--bg-inset) 75%);
    background-color: var(--bg-surface);
    background-position:
      0 0,
      0 10px,
      10px -10px,
      -10px 0;
    background-size: 20px 20px;
  }

  .kit-image-preview__trigger {
    position: relative;
    display: block;
    max-width: 100%;
    margin: 0;
    padding: 0;
    border: none;
    background: none;
    line-height: 0;
    cursor: zoom-in;
  }

  .kit-image-preview__trigger:global([data-kit-media-loading="true"]) {
    cursor: progress;
  }

  .kit-image-preview__trigger:focus-visible {
    outline: var(--focus-ring);
    outline-offset: 2px;
  }

  .kit-image-preview__img {
    max-width: min(100%, 960px);
    object-fit: contain;
    border: var(--border-width) solid var(--border-muted);
    background: var(--bg-surface);
  }

  .kit-image-preview__img--loading {
    opacity: 0;
  }

  .kit-image-preview--fill .kit-image-preview__trigger {
    width: min(100%, 960px);
  }

  .kit-image-preview--fill .kit-image-preview__img {
    width: min(100%, 960px);
  }

  /* Decorative affordance only — the whole trigger is the control. */
  .kit-image-preview__hint {
    position: absolute;
    top: var(--space-4);
    right: var(--space-4);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    color: var(--text-secondary);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--border-muted);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sm);
    opacity: 0;
  }

  .kit-image-preview__trigger:hover .kit-image-preview__hint,
  .kit-image-preview__trigger:focus-visible .kit-image-preview__hint,
  .kit-image-preview__trigger:global([data-kit-media-loading="true"]) .kit-image-preview__hint {
    opacity: 1;
  }

  .kit-image-preview__trigger:global([data-kit-media-loading="true"])
    .kit-image-preview__hint
    :global(svg) {
    opacity: 0;
  }

  .kit-image-preview__trigger:global([data-kit-media-loading="true"])
    .kit-image-preview__hint::after {
    content: "";
    position: absolute;
    width: 14px;
    height: 14px;
    border: 2px solid var(--border-default);
    border-top-color: var(--text-primary);
    border-radius: 50%;
    animation: kit-spin 0.7s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .kit-image-preview__trigger:global([data-kit-media-loading="true"])
      .kit-image-preview__hint::after {
      animation: none;
    }
  }

  .kit-image-preview__error {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }
</style>
