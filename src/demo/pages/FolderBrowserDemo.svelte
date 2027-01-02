<script lang="ts">
  import { Button, Checkbox, FolderBrowser, type FolderBrowserEntry } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const ROOT = "/home/demo";
  const SLOW_MS = 600;
  const tree: Record<string, string[]> = {
    [ROOT]: [
      "code",
      "Documents",
      "slow",
      "flaky",
      "locked",
      "offline",
      "space ",
      ".cache",
      ".config",
    ],
    [`${ROOT}/code`]: ["kata", "forge"],
    [`${ROOT}/code/kata`]: [],
    [`${ROOT}/code/forge`]: [],
    [`${ROOT}/Documents`]: ["Invoices", "Notes"],
    [`${ROOT}/Documents/Invoices`]: [],
    [`${ROOT}/Documents/Notes`]: [],
    [`${ROOT}/slow`]: ["delayed-child"],
    [`${ROOT}/flaky`]: ["recovered"],
    [`${ROOT}/flaky/recovered`]: [],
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
  let loading = $state(false);
  let error = $state("");
  let locked = $state(false);
  let offline = $state(false);
  let lastRequest = $state("none");
  let submitCount = $state(0);
  // Only the latest request may apply, and typing during a load survives it.
  let request = 0;
  let edits = 0;
  let flakyFailed = false;

  function browse(requested: string): void {
    lastRequest = requested;
    error = "";
    const current = ++request;
    const editsAtRequest = edits;
    const target = normalize(requested);
    const names = tree[target];
    // `flaky` fails its first read, then loads on Retry.
    const failFlaky = target === `${ROOT}/flaky` && !flakyFailed;
    const isOffline = target === `${ROOT}/offline`;
    if (!names || failFlaky || isOffline || target === `${ROOT}/locked`) {
      if (failFlaky) flakyFailed = true;
      locked = target === `${ROOT}/locked`;
      offline = isOffline;
      error = locked
        ? `Permission denied: ${target}`
        : isOffline
          ? `Folder is offline: ${target}`
          : failFlaky
            ? `Could not read ${target}. Try again.`
            : `No such folder: ${target}`;
      return;
    }
    const apply = () => {
      if (current !== request) return;
      locked = false;
      offline = false;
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

{#snippet lockedContent(message: string)}
  <div class="demo__locked" data-testid="folder-browser-locked">
    <p>{message}</p>
    <Button size="sm" label="Go to home" onclick={() => browse(ROOT)} />
  </div>
{/snippet}

<DemoSection
  title="Folder browser"
  description="A path field, Up, Refresh, and a folder list. The app loads folders and sets the shown path; dot-folders stay out of the list until Show hidden is ticked. Type a path and press Enter to browse it."
  code={`<FolderBrowser
  {path}
  {parent}
  {folders}
  bind:text={() => text, (value) => ((text = value), edits++)}
  bind:showHidden
  {error}
  onretry={() => browse(lastRequest)}
  onnavigate={(next) => browse(next)}
/>`}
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
      {loading}
      bind:text={
        () => text,
        (value) => {
          text = value;
          edits++;
        }
      }
      bind:showHidden
      {error}
      onretry={offline ? undefined : () => browse(lastRequest)}
      errorContent={locked ? lockedContent : undefined}
      onnavigate={browse}
    />
    <div class="demo__readouts">
      <span>shown: <code data-testid="folder-browser-path">{path}</code></span>
      <span>text: <code data-testid="folder-browser-text">{text}</code></span>
      <span>last request: <code data-testid="folder-browser-request">{lastRequest}</code></span>
      <span>form submits: <code data-testid="folder-browser-submits">{submitCount}</code></span>
    </div>
  </form>
  <div class="demo__controls">
    <Checkbox bind:checked={loading} label="Simulate loading" />
  </div>
</DemoSection>

<style>
  .demo {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    max-width: 520px;
  }

  .demo__locked {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .demo__locked p {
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
