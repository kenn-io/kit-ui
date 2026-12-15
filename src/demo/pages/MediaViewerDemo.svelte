<script lang="ts">
  import {
    Button,
    createMarkdownRenderer,
    ImagePreview,
    initMarkdownImageViewer,
    Markdown,
    MediaViewer,
    SegmentedControl,
    VideoPlayer,
    type MediaViewerItem,
  } from "../../lib/index.js";
  import {
    initMarkdownMermaidRendering,
    mermaidCodeFence,
  } from "../../lib/utils/markdown-mermaid.js";
  import demoVideo from "../assets/media-viewer-demo.webm";
  import DemoSection from "../DemoSection.svelte";

  function swatch(label: string, fill: string, width = 480, height = 280): string {
    return (
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
          <rect width="100%" height="100%" fill="${fill}"/>
          <text x="50%" y="50%" font-family="sans-serif" font-size="32" fill="#fff"
            text-anchor="middle" dominant-baseline="middle">${label}</text>
        </svg>`,
      )
    );
  }

  const direct: MediaViewerItem[] = [
    { kind: "image", src: swatch("First", "#6366f1"), alt: "First swatch" },
    { kind: "image", src: swatch("Second", "#22c55e", 280, 480), alt: "Second swatch" },
    { kind: "image", src: swatch("Third", "#f97316", 1600, 400), alt: "Third swatch" },
  ];
  let directOpen = $state(false);
  let directIndex = $state(0);

  const diffItems: MediaViewerItem[] = [
    {
      kind: "image-diff",
      label: "screenshots/dashboard.png",
      initialMode: "swipe",
      before: {
        src: swatch("Published", "#3b82f6", 640, 360),
        alt: "screenshots/dashboard.png, published",
        label: "Published",
        meta: "42 KB",
      },
      after: {
        src: swatch("New", "#10b981", 640, 360),
        alt: "screenshots/dashboard.png, generated",
        label: "New",
        meta: "44 KB",
      },
    },
    {
      kind: "image-diff",
      label: "screenshots/settings.png",
      initialMode: "difference",
      before: {
        src: swatch("Old settings", "#6366f1", 560, 320),
        alt: "screenshots/settings.png, published",
        label: "Published",
        meta: "31 KB",
      },
      after: {
        src: swatch("New settings", "#f97316", 640, 360),
        alt: "screenshots/settings.png, generated",
        label: "New",
        meta: "35 KB",
      },
    },
    {
      kind: "image",
      src: swatch("Unchanged", "#14b8a6", 480, 280),
      alt: "screenshots/unchanged.png",
    },
  ];
  let diffOpen = $state(false);
  let diffIndex = $state(0);

  const renderer = createMarkdownRenderer({ codeFence: mermaidCodeFence });
  const markdownSource = `Markdown images get an expand button on hover:

![Screenshot A](${swatch("Screenshot A", "#0ea5e9")})

A diagram sits between them:

\`\`\`mermaid
graph LR
  A[Image] --> B[Diagram] --> C[Image]
\`\`\`

![Screenshot B](${swatch("Screenshot B", "#a855f7")})
`;
  const hiddenDocument = `![Hidden tab image](${swatch("Hidden tab", "#ef4444")})`;

  let tab = $state("visible");

  // One controller per concern, both on this page's subtree; expanding
  // any item pages through every displayed item on the page.
  function markdownMedia(node: HTMLElement) {
    const images = initMarkdownImageViewer(node);
    const diagrams = initMarkdownMermaidRendering(node);
    return () => {
      images.disconnect();
      diagrams.disconnect();
    };
  }
</script>

<DemoSection
  title="Direct use"
  description="MediaViewer takes a list of items and pages between them with the arrow buttons or the Left/Right keys, wrapping at the ends. Each image's alt text is its caption. Drag to pan, wheel to zoom, reset to go back. Images never upscale; the panel is 90% of the viewport."
  code={`<MediaViewer items={[{ kind: "image", src, alt }, …]} bind:index onclose={close} />`}
>
  <Button onclick={() => (directOpen = true)}>Open viewer</Button>
  {#if directOpen}
    <MediaViewer items={direct} bind:index={directIndex} onclose={() => (directOpen = false)} />
  {/if}
</DemoSection>

<DemoSection
  title="Image diffs"
  description="Image diff items open in the same modal viewer with 2-up, Swipe, Onion skin, and Difference modes, and page alongside plain images while keeping the chosen diff mode."
  code={`<MediaViewer items={[{ kind: "image-diff", label: "dashboard.png", initialMode: "swipe", before, after }, …]} bind:index onclose={close} />`}
>
  <Button onclick={() => ((diffIndex = 0), (diffOpen = true))}>Open image diff viewer</Button>
  {#if diffOpen}
    <MediaViewer items={diffItems} bind:index={diffIndex} onclose={() => (diffOpen = false)} />
  {/if}
</DemoSection>

<DemoSection
  title="Video"
  description="VideoPlayer's expand control, beside full screen, opens the page gallery on the video. The viewer plays it from where the inline player was, and the player takes the position back when the video leaves the viewer. Paging moves to the page's other images, diagrams, and videos. Space or K plays and pauses, M mutes, F toggles full screen, and the arrow keys seek. The speed button's choice is remembered for every player."
  code={`<VideoPlayer {src} label="Test pattern video" />`}
>
  <div class="media-demo-video">
    <VideoPlayer src={demoVideo} label="Test pattern video" />
  </div>
</DemoSection>

<div class="media-demo-page" {@attach markdownMedia}>
  <DemoSection
    title="Page gallery"
    description="Markdown images (initMarkdownImageViewer), Mermaid diagrams, VideoPlayer, and ImagePreview all register with one page gallery. Expanding any of them pages through every item currently displayed, in page order. The image in the inactive tab is skipped until its tab is shown."
    code={`import "@kenn-io/kit-ui/markdown-images.css";
import { initMarkdownImageViewer } from "@kenn-io/kit-ui";

const controller = initMarkdownImageViewer(document); // once at startup`}
  >
    <Markdown {renderer} source={markdownSource} />
    <div class="media-demo-video">
      <VideoPlayer src={demoVideo} label="Second test pattern video" />
    </div>
    <ImagePreview src={swatch("ImagePreview", "#14b8a6")} alt="ImagePreview swatch" />
    <SegmentedControl
      ariaLabel="Demo tabs"
      options={[
        { value: "visible", label: "Visible tab" },
        { value: "other", label: "Other tab" },
      ]}
      value={tab}
      onchange={(value) => (tab = value)}
    />
    <div class="media-demo-tab" data-testid="tab-visible" hidden={tab !== "visible"}>
      <p>Nothing expandable in this tab.</p>
    </div>
    <div class="media-demo-tab" data-testid="tab-other" hidden={tab !== "other"}>
      <Markdown {renderer} source={hiddenDocument} />
    </div>
  </DemoSection>
</div>

<style>
  .media-demo-video {
    width: 480px;
    max-width: 100%;
    margin-block: var(--space-4);
  }

  .media-demo-tab {
    margin-top: var(--space-6);
  }
</style>
