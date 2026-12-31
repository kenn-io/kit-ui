<script lang="ts">
  // One form that hydration.spec.ts renders on the server, edits, and hydrates.
  import Checkbox from "../../../src/lib/components/Checkbox.svelte";
  import Button from "../../../src/lib/components/Button.svelte";
  import ColorInput from "../../../src/lib/components/ColorInput.svelte";
  import FitStages from "../../../src/lib/components/FitStages.svelte";
  import IconButton from "../../../src/lib/components/IconButton.svelte";
  import NumberInput from "../../../src/lib/components/NumberInput.svelte";
  import PageHeader from "../../../src/lib/components/PageHeader.svelte";
  import RadioGroup from "../../../src/lib/components/RadioGroup.svelte";
  import SearchInput from "../../../src/lib/components/SearchInput.svelte";
  import TextInput from "../../../src/lib/components/TextInput.svelte";
  import Toggle from "../../../src/lib/components/Toggle.svelte";

  interface Props {
    /** Receives each value the components report to the app. */
    report?: (name: string, value: unknown) => void;
  }

  const { report = () => {} }: Props = $props();

  let name = $state("Ada");
  let search = $state("");
  let quantity = $state<number | null>(25);
  let shipping = $state<string | undefined>("ground");
  let color = $state("#222222");
</script>

{#snippet status()}<span>Draft, not sent</span>{/snippet}
{#snippet shortStatus()}<span>Draft</span>{/snippet}

<form>
  <FitStages stages={[status, shortStatus]} />
  <PageHeader title="Order">
    {#snippet description()}
      Showing <TextInput ariaLabel="Channel" value="stable" /> builds
    {/snippet}
  </PageHeader>
  <TextInput
    ariaLabel="Name"
    name="name"
    bind:value={name}
    oninput={(value) => report("name", value)}
  />
  <SearchInput ariaLabel="Search" bind:value={search} />
  <NumberInput
    ariaLabel="Quantity"
    bind:value={quantity}
    onchange={(value) => report("quantity", value)}
  />
  <RadioGroup
    legend="Shipping"
    bind:value={shipping}
    options={[
      { value: "ground", label: "Ground" },
      { value: "express", label: "Express" },
    ]}
    onchange={(value) => report("shipping", value)}
  />
  <ColorInput bind:value={color} />
  <Button type="submit" label="Publish" disabled focusableWhenDisabled />
  <Button type="submit" label="Saving" busy />
  <Button type="reset" label="Clear" disabled focusableWhenDisabled />
  <IconButton type="submit" ariaLabel="Send" ariaDisabled>→</IconButton>
  <Button type="submit" label="Submit" />
</form>
<Toggle busy label="Pause reviews" onchange={(on) => report("paused", on)} />
<Checkbox busy label="Weekly digest" onchange={(on) => report("digest", on)} />
<RadioGroup
  busy
  legend="Plan"
  value="free"
  options={[
    { value: "free", label: "Free" },
    { value: "team", label: "Team" },
  ]}
  onchange={(value) => report("plan", value)}
/>
<output data-testid="state">{JSON.stringify({ name, search, quantity, shipping, color })}</output>
