<script module lang="ts">
  import type {
    ImageDiffLabels,
    ImageDiffMode,
    ImageDiffSide,
    ImageDimensions,
  } from "./image-diff.js";

  export type { ImageDiffLabels, ImageDiffMode, ImageDiffSide, ImageDimensions };
</script>

<script lang="ts">
  import ChevronsLeftRightIcon from "@lucide/svelte/icons/chevrons-left-right";
  import {
    alignedStageDimensions,
    DEFAULT_IMAGE_DIFF_MODE_LABELS,
    formatImageDiffMeta,
    IMAGE_DIFF_MODES,
    swipePercentFromClientX,
  } from "./image-diff.js";
  import SegmentedControl from "./SegmentedControl.svelte";

  interface Props {
    before: ImageDiffSide;
    after: ImageDiffSide;
    mode?: ImageDiffMode;
    onmodechange?: (mode: ImageDiffMode) => void;
    beforeLabel?: string;
    afterLabel?: string;
    modeLabels?: Partial<Record<ImageDiffMode, string>>;
    modeAriaLabel?: string;
    swipeAriaLabel?: string;
    opacityAriaLabel?: string;
    errorLabel?: string;
    class?: string;
  }

  let {
    before,
    after,
    mode = $bindable<ImageDiffMode>("two-up"),
    onmodechange = undefined,
    beforeLabel = "Before",
    afterLabel = "After",
    modeLabels = {},
    modeAriaLabel = "Diff mode",
    swipeAriaLabel = "Swipe position",
    opacityAriaLabel = "Onion skin opacity",
    errorLabel = "Unable to load image",
    class: className = "",
  }: Props = $props();

  let swipe = $state(50);
  let opacity = $state(50);
  let dragging = $state(false);
  let dimensions = $state<Record<string, ImageDimensions>>({});
  let beforeFailedSrc = $state<string | null>(null);
  let afterFailedSrc = $state<string | null>(null);
  let beforeLoadedSrc = $state<string | null>(null);
  let afterLoadedSrc = $state<string | null>(null);
  // Resets whenever mode or either image URL changes so a white-pass error
  // only affects Difference mode and retries cleanly when returning.
  let lightPassFailed = $derived.by(() => {
    void mode;
    void before.src;
    void after.src;
    return false;
  });

  // Clear a remembered failure when a side moves to another URL so returning
  // to the earlier URL later tries loading it again.
  $effect(() => {
    if (beforeFailedSrc !== null && beforeFailedSrc !== before.src) beforeFailedSrc = null;
  });
  $effect(() => {
    if (afterFailedSrc !== null && afterFailedSrc !== after.src) afterFailedSrc = null;
  });

  const leftLabel = $derived(before.label ?? beforeLabel);
  const rightLabel = $derived(after.label ?? afterLabel);
  const beforeDim = $derived(dimensions[before.src] ?? null);
  const afterDim = $derived(dimensions[after.src] ?? null);
  const beforeFailed = $derived(beforeFailedSrc === before.src);
  const afterFailed = $derived(afterFailedSrc === after.src);
  const beforeLoaded = $derived(beforeLoadedSrc === before.src);
  const afterLoaded = $derived(afterLoadedSrc === after.src);
  const stageDims = $derived(alignedStageDimensions(beforeDim, afterDim));
  const dimensionsDiffer = $derived(
    !!beforeDim &&
      !!afterDim &&
      (beforeDim.width !== afterDim.width || beforeDim.height !== afterDim.height),
  );
  const beforeMeta = $derived(formatImageDiffMeta(beforeDim, before.meta));
  const afterMeta = $derived(formatImageDiffMeta(afterDim, after.meta));
  const modeOptions = $derived(
    IMAGE_DIFF_MODES.map((value) => ({
      value,
      label: modeLabels[value] ?? DEFAULT_IMAGE_DIFF_MODE_LABELS[value],
    })),
  );

  function failLightPass(): void {
    lightPassFailed = true;
  }

  function selectMode(next: string): void {
    const picked = next as ImageDiffMode;
    if (picked === mode) return;
    mode = picked;
    onmodechange?.(picked);
  }

  function trackImage(url: string, side: "before" | "after") {
    return (img: HTMLImageElement) => {
      const recordSize = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          if (side === "before") beforeLoadedSrc = url;
          else afterLoadedSrc = url;
          const prev = dimensions[url];
          if (!prev || prev.width !== img.naturalWidth || prev.height !== img.naturalHeight) {
            dimensions = {
              ...dimensions,
              [url]: { width: img.naturalWidth, height: img.naturalHeight },
            };
          }
        }
      };
      const recordError = () => {
        if (side === "before") beforeFailedSrc = url;
        else afterFailedSrc = url;
      };
      if (img.complete && img.naturalWidth > 0) recordSize();
      img.addEventListener("load", recordSize);
      img.addEventListener("error", recordError);
      return () => {
        img.removeEventListener("load", recordSize);
        img.removeEventListener("error", recordError);
      };
    };
  }

  function layerBoxStyle(dim: ImageDimensions | null): string | undefined {
    if (!stageDims || !dim) return undefined;
    return `width: ${(dim.width / stageDims.width) * 100}%; height: ${(dim.height / stageDims.height) * 100}%;`;
  }

  function swipeDrag(node: HTMLElement) {
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      dragging = true;
      try {
        node.setPointerCapture?.(event.pointerId);
      } catch {
        // Synthetic pointers cannot be captured.
      }
      swipe = swipePercentFromClientX(event.clientX, node.getBoundingClientRect());
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      swipe = swipePercentFromClientX(event.clientX, node.getBoundingClientRect());
    };
    const onPointerEnd = () => {
      dragging = false;
    };
    node.addEventListener("pointerdown", onPointerDown);
    node.addEventListener("pointermove", onPointerMove);
    node.addEventListener("pointerup", onPointerEnd);
    node.addEventListener("pointercancel", onPointerEnd);
    return () => {
      dragging = false;
      node.removeEventListener("pointerdown", onPointerDown);
      node.removeEventListener("pointermove", onPointerMove);
      node.removeEventListener("pointerup", onPointerEnd);
      node.removeEventListener("pointercancel", onPointerEnd);
    };
  }
</script>

<div class={["kit-image-diff", className]}>
  <div class="kit-image-diff__toolbar">
    <SegmentedControl
      ariaLabel={modeAriaLabel}
      value={mode}
      onchange={selectMode}
      options={modeOptions}
    />
  </div>

  {#if mode === "two-up"}
    <div class="kit-image-diff__two-up">
      <figure class="kit-image-diff__side kit-image-diff__side--before">
        <figcaption class="kit-image-diff__caption">
          <span class="kit-image-diff__side-label">{leftLabel}</span>
          {#if beforeMeta}<span class="kit-image-diff__meta">{beforeMeta}</span>{/if}
        </figcaption>
        <div class="kit-image-diff__frame">
          {#if beforeFailed}
            <p class="kit-image-diff__error">{errorLabel}</p>
          {:else}
            {#key before.src}
              <img
                class={["kit-image-diff__img", !beforeLoaded && "kit-image-diff__img--loading"]}
                src={before.src}
                alt={before.alt}
                {@attach trackImage(before.src, "before")}
              />
            {/key}
          {/if}
        </div>
      </figure>
      <figure class="kit-image-diff__side kit-image-diff__side--after">
        <figcaption class="kit-image-diff__caption">
          <span class="kit-image-diff__side-label">{rightLabel}</span>
          {#if afterMeta}
            <span
              class="kit-image-diff__meta"
              class:kit-image-diff__meta--changed={dimensionsDiffer}
            >
              {afterMeta}
            </span>
          {/if}
        </figcaption>
        <div class="kit-image-diff__frame">
          {#if afterFailed}
            <p class="kit-image-diff__error">{errorLabel}</p>
          {:else}
            {#key after.src}
              <img
                class={["kit-image-diff__img", !afterLoaded && "kit-image-diff__img--loading"]}
                src={after.src}
                alt={after.alt}
                {@attach trackImage(after.src, "after")}
              />
            {/key}
          {/if}
        </div>
      </figure>
    </div>
  {:else if beforeFailed || afterFailed || lightPassFailed}
    <div class="kit-image-diff__frame">
      <p class="kit-image-diff__error">{errorLabel}</p>
    </div>
  {:else}
    <div class="kit-image-diff__overlay-wrap">
      <div
        class="kit-image-diff__stage"
        class:kit-image-diff__stage--sized={!!stageDims}
        class:kit-image-diff__stage--swipe={mode === "swipe"}
        class:kit-image-diff__stage--dragging={dragging}
        class:kit-image-diff__stage--difference={mode === "difference"}
        style:aspect-ratio={stageDims ? `${stageDims.width} / ${stageDims.height}` : undefined}
        style:width={stageDims ? `min(100%, ${stageDims.width}px)` : undefined}
        {@attach mode === "swipe" && swipeDrag}
      >
        <div
          class="kit-image-diff__plane kit-image-diff__plane--before"
          style:clip-path={mode === "swipe" ? `inset(0 ${100 - swipe}% 0 0)` : undefined}
        >
          {#key before.src}
            <img
              class={[
                "kit-image-diff__layer",
                "kit-image-diff__layer--before",
                !beforeLoaded && "kit-image-diff__layer--loading",
              ]}
              src={before.src}
              alt={before.alt}
              draggable="false"
              style={layerBoxStyle(beforeDim)}
              {@attach trackImage(before.src, "before")}
            />
          {/key}
        </div>
        <div
          class="kit-image-diff__plane kit-image-diff__plane--after"
          style:clip-path={mode === "swipe" ? `inset(0 0 0 ${swipe}%)` : undefined}
          style:opacity={mode === "onion-skin" ? opacity / 100 : undefined}
        >
          {#key after.src}
            <img
              class={[
                "kit-image-diff__layer",
                "kit-image-diff__layer--after",
                !afterLoaded && "kit-image-diff__layer--loading",
              ]}
              src={after.src}
              alt={after.alt}
              draggable="false"
              style={layerBoxStyle(afterDim)}
              {@attach trackImage(after.src, "after")}
            />
          {/key}
        </div>
        {#if mode === "difference"}
          <div class="kit-image-diff__light-pass" aria-hidden="true">
            <div class="kit-image-diff__light-plane">
              {#key before.src}
                <img
                  class={[
                    "kit-image-diff__layer",
                    "kit-image-diff__layer--before",
                    !beforeLoaded && "kit-image-diff__layer--loading",
                  ]}
                  src={before.src}
                  alt=""
                  draggable="false"
                  style={layerBoxStyle(beforeDim)}
                  onerror={failLightPass}
                />
              {/key}
            </div>
            <div class="kit-image-diff__light-plane kit-image-diff__light-plane--after">
              {#key after.src}
                <img
                  class={[
                    "kit-image-diff__layer",
                    "kit-image-diff__layer--after",
                    !afterLoaded && "kit-image-diff__layer--loading",
                  ]}
                  src={after.src}
                  alt=""
                  draggable="false"
                  style={layerBoxStyle(afterDim)}
                  onerror={failLightPass}
                />
              {/key}
            </div>
          </div>
        {:else if mode === "swipe"}
          <div class="kit-image-diff__divider" style:left={`${swipe}%`} aria-hidden="true">
            <span class="kit-image-diff__handle">
              <ChevronsLeftRightIcon size="14" strokeWidth="2" />
            </span>
          </div>
        {/if}
      </div>

      {#if mode === "swipe"}
        <div class="kit-image-diff__slider-bar">
          <span class="kit-image-diff__slider-label">{leftLabel}</span>
          <input
            class="kit-image-diff__range"
            type="range"
            min="0"
            max="100"
            value={swipe}
            aria-label={swipeAriaLabel}
            aria-valuetext={`${swipe}% ${leftLabel}`}
            oninput={(event) => {
              swipe = Number(event.currentTarget.value);
            }}
          />
          <span class="kit-image-diff__slider-label">{rightLabel}</span>
        </div>
      {:else if mode === "onion-skin"}
        <div class="kit-image-diff__slider-bar">
          <span class="kit-image-diff__slider-label">{leftLabel}</span>
          <input
            class="kit-image-diff__range"
            type="range"
            min="0"
            max="100"
            value={opacity}
            aria-label={opacityAriaLabel}
            aria-valuetext={`${opacity}% ${rightLabel}`}
            oninput={(event) => {
              opacity = Number(event.currentTarget.value);
            }}
          />
          <span class="kit-image-diff__slider-label">{rightLabel}</span>
          <span class="kit-image-diff__slider-value">{opacity}%</span>
        </div>
      {/if}

      {#if beforeMeta || afterMeta}
        <div class="kit-image-diff__meta-bar">
          {#if beforeMeta}
            <span class="kit-image-diff__meta-pair">
              <span class="kit-image-diff__meta-side">{leftLabel}</span>
              <span>{beforeMeta}</span>
            </span>
          {/if}
          {#if beforeMeta && afterMeta}
            <span class="kit-image-diff__meta-sep" aria-hidden="true">→</span>
          {/if}
          {#if afterMeta}
            <span
              class="kit-image-diff__meta-pair"
              class:kit-image-diff__meta--changed={dimensionsDiffer}
            >
              <span class="kit-image-diff__meta-side">{rightLabel}</span>
              <span>{afterMeta}</span>
            </span>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .kit-image-diff {
    display: grid;
    gap: var(--space-5);
    min-width: 0;
    width: 100%;
    container-type: inline-size;
  }

  .kit-image-diff__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
  }

  .kit-image-diff__two-up {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-5);
    min-width: 0;
  }

  .kit-image-diff__side {
    display: grid;
    gap: var(--space-2);
    align-content: start;
    min-width: 0;
    margin: 0;
  }

  .kit-image-diff__caption {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2) var(--space-3);
    font-size: var(--font-size-xs);
  }

  .kit-image-diff__side-label {
    color: var(--text-secondary);
    font-weight: var(--font-weight-medium, 500);
  }

  .kit-image-diff__meta {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .kit-image-diff__meta--changed {
    color: var(--text-primary);
  }

  .kit-image-diff__frame,
  .kit-image-diff__stage {
    border: var(--border-width) solid var(--border-default);
    border-radius: var(--radius-md);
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

  .kit-image-diff__frame {
    display: grid;
    place-items: center;
    min-height: 160px;
    padding: var(--space-4);
  }

  .kit-image-diff__side--before .kit-image-diff__frame {
    border-color: color-mix(in srgb, var(--accent-red) 40%, var(--border-default));
  }

  .kit-image-diff__side--after .kit-image-diff__frame {
    border-color: color-mix(in srgb, var(--accent-green) 40%, var(--border-default));
  }

  .kit-image-diff__img {
    display: block;
    max-width: 100%;
    height: auto;
    user-select: none;
    -webkit-user-drag: none;
  }

  .kit-image-diff__img--loading,
  .kit-image-diff__layer--loading {
    opacity: 0;
  }

  .kit-image-diff__error {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }

  .kit-image-diff__overlay-wrap {
    display: grid;
    gap: var(--space-4);
    justify-items: center;
    min-width: 0;
  }

  .kit-image-diff__stage {
    position: relative;
    width: 100%;
    overflow: hidden;
    user-select: none;
  }

  .kit-image-diff__plane {
    pointer-events: none;
  }

  .kit-image-diff__layer {
    display: block;
    max-width: none;
    pointer-events: none;
    user-select: none;
    -webkit-user-drag: none;
  }

  .kit-image-diff__stage:not(.kit-image-diff__stage--sized) .kit-image-diff__plane--before {
    position: relative;
    width: 100%;
  }

  .kit-image-diff__stage:not(.kit-image-diff__stage--sized) .kit-image-diff__layer--before {
    width: 100%;
    height: auto;
  }

  .kit-image-diff__stage:not(.kit-image-diff__stage--sized) .kit-image-diff__plane--after {
    position: absolute;
    inset: 0;
  }

  .kit-image-diff__stage:not(.kit-image-diff__stage--sized) .kit-image-diff__layer--after {
    width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: top left;
  }

  .kit-image-diff__stage--sized .kit-image-diff__plane {
    position: absolute;
    inset: 0;
  }

  .kit-image-diff__stage--sized .kit-image-diff__layer {
    position: absolute;
    top: 0;
    left: 0;
  }

  .kit-image-diff__stage--swipe {
    cursor: ew-resize;
    touch-action: pan-y;
  }

  .kit-image-diff__divider {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--accent-blue);
    pointer-events: none;
    z-index: 2;
  }

  .kit-image-diff__handle {
    position: sticky;
    top: 50%;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin-left: -13px;
    transform: translateY(-50%);
    color: var(--text-primary);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--accent-blue);
    border-radius: var(--radius-dot, 50%);
    box-shadow: var(--shadow-sm);
  }

  .kit-image-diff__stage--dragging .kit-image-diff__handle {
    background: var(--bg-surface-hover);
  }

  /* Compare both images on opaque black and on opaque white, then take the
   * per-channel maximum with `lighten`:
   * - identical pixels (opaque, semitransparent, or transparent) cancel to 0
   * - opaque changes keep their exact |C1 - C2| RGB difference
   * - any color added or removed over transparency stays visible at every
   *   pixel (max(C, 1 - C) >= 0.5 for opaque additions) without canvas CORS */
  .kit-image-diff__stage--difference {
    isolation: isolate;
    background: color-mix(in srgb, transparent 0%, #000);
  }

  .kit-image-diff__stage--difference .kit-image-diff__plane {
    background: color-mix(in srgb, transparent 0%, #000);
  }

  .kit-image-diff__stage--difference .kit-image-diff__plane--after,
  .kit-image-diff__light-plane--after {
    mix-blend-mode: difference;
  }

  .kit-image-diff__light-pass {
    position: absolute;
    inset: 0;
    pointer-events: none;
    mix-blend-mode: lighten;
  }

  .kit-image-diff__light-plane {
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, transparent 0%, #fff);
  }

  .kit-image-diff__slider-bar {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: min(100%, 28rem);
  }

  .kit-image-diff__range {
    flex: 1;
    min-width: 0;
    margin: 0;
    accent-color: var(--accent-blue);
    cursor: pointer;
  }

  .kit-image-diff__slider-label {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium, 500);
    white-space: nowrap;
  }

  .kit-image-diff__slider-value {
    min-width: 4ch;
    color: var(--text-secondary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .kit-image-diff__meta-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-2) var(--space-3);
    color: var(--text-secondary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .kit-image-diff__meta-pair {
    display: inline-flex;
    align-items: baseline;
    gap: var(--space-2);
  }

  .kit-image-diff__meta-side {
    color: var(--text-muted);
    font-weight: var(--font-weight-medium, 500);
  }

  .kit-image-diff__meta-sep {
    color: var(--text-muted);
  }

  @container (max-width: 40rem) {
    .kit-image-diff__two-up {
      grid-template-columns: 1fr;
    }
  }
</style>
