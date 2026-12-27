<script lang="ts">
  // An app that caps the quantity at 25 in the binding.
  import TextInput from "../../../src/lib/components/TextInput.svelte";

  let quantity = $state("2");
</script>

<form>
  <TextInput
    ariaLabel="Quantity"
    name="quantity"
    bind:value={() => quantity, (text) => (quantity = text && String(Math.min(25, Number(text))))}
  />
</form>
<output data-testid="quantity">{quantity}</output>
