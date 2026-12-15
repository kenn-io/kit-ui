<script lang="ts">
  import { ImageDiff, type ImageDiffMode } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  function dashboardSVG(variant: "before" | "after", width = 640, height = 360): string {
    const accent = variant === "before" ? "#3b82f6" : "#10b981";
    const cardX = variant === "before" ? 32 : 48;
    const badge = variant === "before" ? "Published" : "Updated";
    return (
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
          <rect width="100%" height="100%" fill="#111827"/>
          <rect x="24" y="24" width="${width - 48}" height="52" rx="8" fill="#1f2937"/>
          <text x="44" y="57" font-family="sans-serif" font-size="20" fill="#f9fafb">Dashboard · ${badge}</text>
          <rect x="${cardX}" y="100" width="${width - cardX - 32}" height="${height - 132}" rx="10" fill="${accent}"/>
          <text x="${cardX + 24}" y="152" font-family="sans-serif" font-size="22" fill="#ffffff">${badge} panel</text>
        </svg>`,
      )
    );
  }

  let mode = $state<ImageDiffMode>("swipe");
</script>

<DemoSection
  title="Comparison modes"
  description="GitHub-style image comparison with 2-up, Swipe, Onion skin, and Difference modes. Bind mode or listen to onmodechange to keep the active mode across items."
  code={`<ImageDiff
  before={{ src: beforeURL, alt: "Published dashboard", label: "Published", meta: "42 KB" }}
  after={{ src: afterURL, alt: "New dashboard", label: "New", meta: "44 KB" }}
  bind:mode
/>`}
>
  <ImageDiff
    before={{
      src: dashboardSVG("before"),
      alt: "Dashboard, published",
      label: "Published",
      meta: "42 KB",
    }}
    after={{
      src: dashboardSVG("after"),
      alt: "Dashboard, updated",
      label: "New",
      meta: "44 KB",
    }}
    bind:mode
  />
</DemoSection>

<DemoSection
  title="Different dimensions"
  description="Images with different widths or heights stay aligned 1:1 from the top-left corner without stretching in Swipe, Onion skin, and Difference modes."
  code={`<ImageDiff before={{ src: smallURL, alt: "Before" }} after={{ src: tallURL, alt: "After" }} mode="swipe" />`}
>
  <ImageDiff
    before={{
      src: dashboardSVG("before", 480, 260),
      alt: "Compact view, before",
      meta: "18 KB",
    }}
    after={{
      src: dashboardSVG("after", 600, 340),
      alt: "Expanded view, after",
      meta: "26 KB",
    }}
    mode="swipe"
  />
</DemoSection>
