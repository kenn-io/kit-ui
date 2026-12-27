<script lang="ts">
  // An app that caps the quantity at 25 in the binding.
  import TextInput from "../../../src/lib/components/TextInput.svelte";

  interface Props {
    oninput?: (value: string) => void;
  }

  const { oninput = () => {} }: Props = $props();

  let quantity = $state("2");
</script>

<form>
  <TextInput
    ariaLabel="Quantity"
    name="quantity"
    {oninput}
    bind:value={() => quantity, (text) => (quantity = text && String(Math.min(25, Number(text))))}
  />
</form>
<output data-testid="quantity">{quantity}</output>
