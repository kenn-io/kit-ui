<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import IconButton from "../../../src/lib/components/IconButton.svelte";

  // A form inside a row that stops clicks with its own DOM listener, as an
  // attachment or action on a clickable row does.
  let submits = $state(0);
  let rowClicks = $state(0);

  function row(node: HTMLElement) {
    const listener = (event: MouseEvent) => {
      rowClicks++;
      event.stopPropagation();
    };
    node.addEventListener("click", listener);
    return () => node.removeEventListener("click", listener);
  }
</script>

<form
  onsubmit={(event) => {
    event.preventDefault();
    submits++;
  }}
>
  <div {@attach row}>
    <input aria-label="Note" />
    <Button type="submit" label="Issue invoice" busy={submits > 0} />
    <IconButton type="reset" ariaLabel="Clear form" ariaDisabled>x</IconButton>
  </div>
</form>
<output data-testid="inactive-submits">{submits}</output>
<output data-testid="inactive-row-clicks">{rowClicks}</output>
