<script lang="ts">
  import { LoadError, showFlash } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let serverCode = $state(500);
</script>

<DemoSection
  title="Server error"
  description="The server answered with a failure. The message is copied with the code, never shown. Try again fails once more with 503."
  code={`<LoadError
  title="Can't load activity"
  code={500}
  message="internal error"
  onretry={reload}
/>`}
>
  <div class="host" data-testid="load-error-server">
    <LoadError
      title="Can't load activity"
      code={serverCode}
      message="internal error"
      onretry={() => {
        showFlash("Would reload");
        serverCode = 503;
      }}
    />
  </div>
</DemoSection>

<DemoSection
  title="No response"
  description="The server never answered: the code reads &quot;network&quot;."
  code={`<LoadError title="Can't load activity" unreachable onretry={reload} />`}
>
  <div class="host" data-testid="load-error-unreachable">
    <LoadError title="Can't load activity" unreachable onretry={() => showFlash("Would reload")} />
  </div>
</DemoSection>

<DemoSection
  title="No code"
  description="A failure with no code reads &quot;unknown&quot;."
  code={`<LoadError title="Can't load activity" onretry={reload} />`}
>
  <div class="host host--short" data-testid="load-error-unknown">
    <LoadError title="Can't load activity" onretry={() => showFlash("Would reload")} />
  </div>
</DemoSection>

<style>
  .host {
    display: flex;
    width: 100%;
    min-height: 260px;
    border: 1px dashed var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-primary);
  }

  .host--short {
    min-height: 200px;
  }
</style>
