<script lang="ts">
  import Checkbox from "../../../src/lib/components/Checkbox.svelte";
  import RadioGroup from "../../../src/lib/components/RadioGroup.svelte";
  import Toggle from "../../../src/lib/components/Toggle.svelte";

  // Settings that show only what was saved: each control is bound to the saved
  // value, and a change is a request to save it.
  let accept = $state(false);
  let requests = $state<string[]>([]);
  let paused = $state(false);
  let dark = $state(false);
  let savedDark = false;
  let task = $state<{ done: boolean } | undefined>({ done: false });
  let alarm = $state<{ on: boolean } | undefined>({ on: false });
  let digest = $state(false);
  let speed = $state<string | undefined>("ground");

  function save(name: string, apply: () => void): void {
    requests.push(name);
    if (accept) apply();
  }
</script>

<button onclick={() => (accept = true)}>Accept changes</button>
<Toggle
  label="Pause reviews"
  bind:checked={() => paused, (next) => save(`paused ${next}`, () => (paused = next))}
/>
<Toggle
  label="Dark mode"
  bind:checked={dark}
  onchange={async (next) => {
    await Promise.resolve();
    if (accept) savedDark = next;
    else dark = savedDark;
  }}
/>
<Checkbox
  label="Weekly digest"
  indeterminate
  bind:checked={() => digest, (next) => save(`digest ${next}`, () => (digest = next))}
/>
<RadioGroup
  legend="Shipping"
  options={[
    { value: "ground", label: "Ground" },
    { value: "express", label: "Express" },
  ]}
  bind:value={() => speed, (next) => save(`speed ${next}`, () => (speed = next))}
/>
{#if task}
  <Checkbox label="Water plants" bind:checked={task.done} onchange={() => (task = undefined)} />
{/if}
{#if alarm}
  <Toggle label="Alarm" bind:checked={alarm.on} onchange={() => (alarm = undefined)} />
{/if}
<output data-testid="requests">{requests.join(", ")}</output>
<form>
  <RadioGroup
    legend="Plan"
    name=""
    required
    options={[
      { value: "free", label: "Free" },
      { value: "team", label: "Team" },
    ]}
  />
</form>
