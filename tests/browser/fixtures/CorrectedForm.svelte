<script lang="ts">
  // An app that corrects what the user enters, for hydration.spec.ts.
  import ColorInput from "../../../src/lib/components/ColorInput.svelte";
  import NumberInput from "../../../src/lib/components/NumberInput.svelte";
  import RadioGroup from "../../../src/lib/components/RadioGroup.svelte";
  import CappedTextInput from "./CappedTextInput.svelte";

  interface Props {
    /** Receives each value the components report to the app. */
    report?: (name: string, value: unknown) => void;
  }

  const { report = () => {} }: Props = $props();

  const speeds = ["ground", "express", "courier"].map((value) => ({ value, label: value }));
  let shipping = $state<string | undefined>("ground");
  let amount = $state<number | null>(25);
  let seat = $state<string | undefined>("aisle");
  let gift = $state<string | undefined>("no");
  let color = $state("#222222");
</script>

<CappedTextInput oninput={(value) => report("capped", value)} />
<form aria-label="Order">
  <NumberInput ariaLabel="Amount" name="amount" bind:value={amount} />
  <RadioGroup
    legend="Shipping"
    name="shipping"
    value={shipping}
    options={speeds}
    onchange={(value) => {
      report("shipping", value);
      shipping = value === "express" ? "courier" : value;
    }}
  />
  <ColorInput bind:value={() => color, () => {}} onchange={(value) => report("color", value)} />
  <RadioGroup
    legend="Gift"
    name="gift"
    bind:value={() => gift, () => {}}
    options={["no", "yes"].map((value) => ({ value, label: `gift ${value}` }))}
    onchange={(value) => report("gift", value)}
  />
  <!-- One choice shown as two groups. -->
  <RadioGroup
    legend="Front"
    name="seat"
    bind:value={seat}
    options={[{ value: "window", label: "window" }]}
    onchange={(value) => report("seat", value)}
  />
  <RadioGroup
    legend="Back"
    name="seat"
    bind:value={seat}
    options={[{ value: "aisle", label: "aisle" }]}
    onchange={(value) => report("seat", value)}
  />
</form>
<output data-testid="state">{JSON.stringify({ amount, shipping, seat })}</output>
