<script lang="ts">
  import { FolderBrowser, type FolderBrowserEntry } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const ROOT = "/home/demo";
  const SLOW_MS = 600;
  const tree: Record<string, string[]> = {
    [ROOT]: ["code", "Documents", "slow", "space ", ".cache", ".config"],
    [`${ROOT}/code`]: ["kata", "forge"],
    [`${ROOT}/code/kata`]: [],
    [`${ROOT}/code/forge`]: [],
    [`${ROOT}/Documents`]: ["Invoices", "Notes"],
    [`${ROOT}/Documents/Invoices`]: [],
    [`${ROOT}/Documents/Notes`]: [],
    [`${ROOT}/slow`]: ["delayed-child"],
    [`${ROOT}/slow/delayed-child`]: [],
    [`${ROOT}/space `]: [],
    [`${ROOT}/.cache`]: [],
    [`${ROOT}/.config`]: [],
  };

  /** Resolve `..` and `.` segments and trailing slashes. */
  function normalize(input: string): string {
    const parts: string[] = [];
    for (const part of input.split("/")) {
      if (part === "" || part === ".") continue;
      if (part === "..") parts.pop();
      else parts.push(part);
    }
    return `/${parts.join("/")}`;
  }

  function parentOf(path: string): string | undefined {
    if (path === ROOT) return undefined;
    return normalize(`${path}/..`);
  }

  let path = $state(ROOT);
  let parent = $state<string | undefined>(undefined);
  let folders = $state<FolderBrowserEntry[]>(
    (tree[ROOT] ?? []).map((name) => ({ name, path: `${ROOT}/${name}` })),
  );
  let text = $state(ROOT);
  let showHidden = $state(false);
  let error = $state("");
  let lastRequest = $state("none");
  let submitCount = $state(0);
  // Only the latest request may apply, and typing during a load survives it.
  let request = 0;
  let edits = 0;

  function browse(requested: string): void {
    lastRequest = requested;
    const current = ++request;
    const editsAtRequest = edits;
    const target = normalize(requested);
    const names = tree[target];
    if (!names) {
      error = `No such folder: ${target}`;
      return;
    }
    error = "";
    const apply = () => {
      if (current !== request) return;
      path = target;
      parent = parentOf(target);
      folders = names.map((name) => ({ name, path: `${target}/${name}` }));
      if (edits === editsAtRequest) text = target;
    };
    // `slow` answers late, so a spec can watch focus during a pending load.
    if (target === `${ROOT}/slow`) setTimeout(apply, SLOW_MS);
    else apply();
  }
</script>

<DemoSection
  title="Folder browser"
  description="A path field, Up, Refresh, and a folder list. The app loads folders and sets the shown path; dot-folders stay out of the list until Show hidden is ticked. Type a path and press Enter to browse it."
  code={`<FolderBrowser
  {path}
  {parent}
  {folders}
  bind:text={() => text, (value) => ((text = value), edits++)}
  bind:showHidden
  onnavigate={(next) => browse(next)}
/>
{#if error}<p role="alert">{error}</p>{/if}`}
>
  <form
    class="demo"
    data-testid="folder-browser-demo"
    onsubmit={(event) => {
      event.preventDefault();
      submitCount += 1;
    }}
  >
    <FolderBrowser
      {path}
      {parent}
      {folders}
      bind:text={
        () => text,
        (value) => {
          text = value;
          edits++;
        }
      }
      bind:showHidden
      onnavigate={browse}
    />
    {#if error}
      <p class="demo__error" role="alert" data-testid="folder-browser-error">{error}</p>
    {/if}
    <div class="demo__readouts">
      <span>shown: <code data-testid="folder-browser-path">{path}</code></span>
      <span>text: <code data-testid="folder-browser-text">{text}</code></span>
      <span>last request: <code data-testid="folder-browser-request">{lastRequest}</code></span>
      <span>form submits: <code data-testid="folder-browser-submits">{submitCount}</code></span>
    </div>
  </form>
</DemoSection>

<style>
  .demo {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    max-width: 520px;
  }

  .demo__error {
    margin: 0;
    color: var(--accent-red);
    font-size: var(--font-size-sm);
  }

  .demo__readouts {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }
</style>
