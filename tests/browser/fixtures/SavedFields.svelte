<script lang="ts">
  // An app that saves its form with Ctrl+S, without leaving the field first.
  import ColorInput from "../../../src/lib/components/ColorInput.svelte";
  import NumberInput from "../../../src/lib/components/NumberInput.svelte";

  interface Props {
    /** Receives each color that is saved. */
    onsave: (color: string) => void;
    oncolor: (color: string) => void;
    onamount: (amount: number | null) => void;
    /** What the app makes of a picked color. */
    correct?: (color: string) => string;
    /** Sends the form with each color change. */
    saveOnChange?: boolean;
  }

  const {
    onsave,
    oncolor,
    onamount,
    correct = (color) => color,
    saveOnChange = false,
  }: Props = $props();

  let color = $state("#222222");
  let amount = $state<number | null>(25);
  let form = $state<HTMLFormElement>();
</script>

<form
  bind:this={form}
  aria-label="Saved"
  onsubmit={(event) => {
    event.preventDefault();
    onsave(color);
  }}
  onkeydown={(event) => {
    if (event.key !== "s" || !event.ctrlKey) return;
    event.preventDefault();
    form?.requestSubmit();
  }}
>
  <ColorInput
    bind:value={() => color, (next) => (color = correct(next))}
    onchange={(next) => {
      oncolor(next);
      if (saveOnChange) form?.requestSubmit();
    }}
  />
  <button
    type="button"
    onclick={() => {
      color = "#0072b2";
      form?.requestSubmit();
    }}
  >
    Use blue
  </button>
  <button
    type="button"
    onclick={() => {
      form?.reset();
      color = "#0072b2";
      form?.requestSubmit();
    }}
  >
    Start over in blue
  </button>
  <!-- The app allows no other amount. -->
  <NumberInput
    ariaLabel="Amount"
    bind:value={amount}
    onchange={(value) => {
      onamount(value);
      amount = 25;
    }}
  />
</form>
<output data-testid="color">{color}</output>
