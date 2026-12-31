<script lang="ts">
  import { onMount } from "svelte";
  import Checkbox from "../../../src/lib/components/Checkbox.svelte";
  import RadioGroup from "../../../src/lib/components/RadioGroup.svelte";
  import SegmentedControl from "../../../src/lib/components/SegmentedControl.svelte";
  import Toggle from "../../../src/lib/components/Toggle.svelte";

  interface Props {
    /** Gets the function that ends the save. */
    onready: (finish: () => void) => void;
    /** Also disables the controls during a save, as apps did before `busy`. */
    disables?: boolean;
    /** Starts each save on `input`, which comes before `change`. */
    early?: boolean;
  }
  const { onready, disables = true, early = false }: Props = $props();
  onMount(() => onready(() => (saving = false)));

  // Settings that are busy during each save.
  let saving = $state(false);
  let saves = $state<string[]>([]);
  let paused = $state(false);
  let digest = $state(false);
  let speed = $state<string | undefined>("ground");
  let density = $state("cozy");

  function save(value: string): void {
    saving = true;
    saves.push(value);
  }

  function keepInside(row: HTMLElement): void {
    for (const type of ["click", "keydown"])
      row.addEventListener(type, (event) => event.stopPropagation());
  }

  const state = $derived({ busy: saving, disabled: saving && disables });
</script>

<!-- As in a clickable row, which keeps the clicks and keys inside it. -->
<div {@attach keepInside} oninput={() => (saving = early)}>
  <Toggle {...state} label="Pause reviews" bind:checked={paused} onchange={(on) => save(`${on}`)} />
  <Checkbox
    {...state}
    label="Weekly digest"
    bind:checked={digest}
    onchange={(on) => save(`${on}`)}
  />
  <RadioGroup
    {...state}
    legend="Shipping"
    options={[
      { value: "ground", label: "Ground" },
      { value: "express", label: "Express" },
      { value: "pickup", label: "Pickup" },
    ]}
    bind:value={speed}
    onchange={(value) => save(`${value}`)}
  />
</div>
<SegmentedControl
  {...state}
  ariaLabel="Density"
  options={[
    { value: "cozy", label: "Cozy" },
    { value: "compact", label: "Compact" },
    { value: "dense", label: "Dense" },
    { value: "none", label: "None", disabled: true },
  ]}
  value={density}
  onchange={(value) => {
    density = value;
    save(value);
  }}
/>
<output data-testid="saves">{saves.join(", ")}</output>
