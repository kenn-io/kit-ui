<script module lang="ts">
  import type { RadioGroupOption } from "./radio-group.js";

  export type { RadioGroupOption };
</script>

<script lang="ts">
  import { tick, untrack } from "svelte";

  interface Props {
    options: RadioGroupOption[];
    /** Chosen option value (bindable); undefined leaves every option unchosen. */
    value?: string | undefined;
    /** The group's visible name, rendered as the fieldset's legend. */
    legend: string;
    /** Shared input name: it groups the radios for arrow keys and form
     * submission. Defaults to an id unique to this instance. */
    name?: string;
    /** Id of the fieldset. */
    id?: string;
    /** Disables every option. */
    disabled?: boolean;
    /** A change is being saved: presses do nothing, and the keyboard focus
     * stays. Wins over `disabled`. */
    busy?: boolean;
    /** Native constraint validation: the form won't submit with no choice. */
    required?: boolean;
    /** Points at hint/error text elsewhere in the form. */
    ariaDescribedby?: string;
    /** Called with the newly chosen value. A form reset also calls it, with
     * undefined when the reset leaves no option chosen. */
    onchange?: (value: string | undefined) => void;
    class?: string;
  }

  let {
    options,
    value = $bindable(undefined),
    legend,
    name = undefined,
    id = undefined,
    disabled = false,
    busy = false,
    required = false,
    ariaDescribedby = undefined,
    onchange = undefined,
    class: className = "",
  }: Props = $props();

  const uid = $props.id();
  // Radios with an empty name form no group.
  const groupName = $derived(name || uid);
  // The value at mount is the default a form reset returns to, as the
  // `checked` attribute is for native radios.
  const initialValue = untrack(() => value);

  // Until the page's code runs, nothing can stop a change, so the server sends
  // a busy control disabled.
  const inertOnServer = $derived(typeof window === "undefined" && busy);

  // What bind:group reads and writes. It also takes over a choice made in
  // server-rendered markup before hydration.
  let justChosen: string | undefined;
  const chosen = {
    get value(): string | null | undefined {
      return value;
    },
    set value(next) {
      // A form reset writes null; syncOnReset reads the restored choice. An
      // early choice in another group of the same name writes undefined.
      if (next === null || next === undefined || next === value) return;
      // Each radio that an early choice changed writes it, one right after the
      // other, and the app may have corrected the first.
      if (next === justChosen) return;
      justChosen = next;
      queueMicrotask(() => (justChosen = undefined));
      value = next;
      onchange?.(value);
      void tick().then(showChoice);
    },
  };

  // The browser has already moved the choice. When the app's binding refuses
  // it, the value stays the same and nothing else would put the radios back.
  let fieldsetEl = $state<HTMLFieldSetElement>();
  function showChoice(): void {
    const radios = fieldsetEl?.querySelectorAll<HTMLInputElement>(".kit-radio-group__input") ?? [];
    for (const radio of radios) {
      const checked = radio.value === value;
      if (radio.checked !== checked) radio.checked = checked;
    }
  }

  // An arrow key moves the focus before the click that `busy` ignores.
  function holdChoice(event: KeyboardEvent): void {
    if (!busy || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.startsWith("Arrow")) event.preventDefault();
  }

  // A form reset restores the radios without a change event, so read the
  // restored choice back. The reset event fires before the inputs change,
  // hence the timeout.
  function syncOnReset(fieldset: HTMLFieldSetElement) {
    const form = fieldset.form;
    if (!form) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // No cancelled-reset check: a cancelled reset changes no radio, so the
    // read finds nothing new, and the last pending read covers every reset.
    const onReset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const next = fieldset.querySelector<HTMLInputElement>(
          ".kit-radio-group__input:checked",
        )?.value;
        if (next === value) return;
        value = next;
        onchange?.(next);
      });
    };
    form.addEventListener("reset", onReset);
    return () => {
      // A reset can also remove the group; its pending read must not write
      // into the app's state afterwards.
      clearTimeout(timer);
      form.removeEventListener("reset", onReset);
    };
  }
</script>

<fieldset
  bind:this={fieldsetEl}
  class={["kit-radio-group", busy && "kit-radio-group--busy", className]}
  {id}
  disabled={(disabled && !busy) || inertOnServer}
  aria-busy={busy || undefined}
  aria-describedby={ariaDescribedby}
  {@attach syncOnReset}
>
  <legend class="kit-radio-group__legend">{legend}</legend>
  {#each options as option (option.value)}
    <label
      class="kit-radio-group__option"
      class:kit-radio-group__option--disabled={(!disabled || busy) && option.disabled}
    >
      <input
        class="kit-radio-group__input"
        type="radio"
        name={groupName}
        value={option.value}
        bind:group={chosen.value}
        defaultChecked={option.value === initialValue}
        disabled={option.disabled}
        {required}
        aria-disabled={busy || undefined}
        onclickcapture={(event) => {
          // Before the change, so the browser puts the choice back at once, and
          // before a parent, such as a clickable row, can stop the click.
          if (busy) event.preventDefault();
        }}
        onmousedowncapture={(event) => {
          // Or the next arrow key would step from an option that is not chosen.
          if (busy) event.preventDefault();
        }}
        onkeydowncapture={holdChoice}
      />
      <span class="kit-radio-group__mark" aria-hidden="true"></span>
      <span class="kit-radio-group__label">{option.label}</span>
    </label>
  {/each}
</fieldset>

<style>
  .kit-radio-group {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .kit-radio-group:disabled {
    opacity: var(--opacity-disabled);
  }

  /* Matches FormField's label so a radio group reads as one more field. */
  .kit-radio-group__legend {
    padding: 0;
    margin-bottom: var(--space-2);
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    line-height: 1.4;
  }

  /* Each option is Checkbox's row: the drawn mark, then the label. */
  .kit-radio-group__option {
    display: inline-flex;
    align-items: center;
    gap: var(--space-4);
    cursor: pointer;
    position: relative;
  }

  .kit-radio-group--busy .kit-radio-group__option {
    cursor: progress;
  }

  .kit-radio-group:disabled .kit-radio-group__option,
  .kit-radio-group .kit-radio-group__option--disabled {
    cursor: not-allowed;
  }

  .kit-radio-group__option--disabled {
    opacity: var(--opacity-disabled);
  }

  /* As in Checkbox: the real input is invisible but stretched over the
   * whole label as the hit target, so test drivers' hit-target checks
   * land on it. The drawn mark carries the focus ring. */
  .kit-radio-group__input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
    z-index: 1;
  }

  /* Checkbox's 16px box and edge, drawn round. */
  .kit-radio-group__mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    box-sizing: border-box;
    background: var(--bg-surface);
    border: max(1.5px, var(--border-width)) solid var(--edge-field, var(--border-choice));
    border-radius: 50%;
    transition:
      background-color var(--transition-fast) var(--transition-ease, ease),
      border-color var(--transition-fast) var(--transition-ease, ease),
      transform var(--transition-fast) var(--transition-ease, ease);
  }

  /* The centre dot is surface-colored so it contrasts against the accent
   * fill in both modes, like Checkbox's check. */
  .kit-radio-group__mark::after {
    content: "";
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--bg-surface);
    opacity: 0;
    transform: scale(0.5);
    transition:
      opacity var(--transition-fast) var(--transition-ease, ease),
      transform var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-radio-group__option:hover
    .kit-radio-group__input:not(:disabled, [aria-disabled="true"])
    + .kit-radio-group__mark {
    border-color: var(--accent-blue);
  }

  .kit-radio-group__option:active
    .kit-radio-group__input:not(:disabled, [aria-disabled="true"])
    + .kit-radio-group__mark {
    transform: var(--press-transform);
  }

  .kit-radio-group__input:checked + .kit-radio-group__mark {
    background: var(--accent-blue);
    border-color: var(--accent-blue);
  }

  .kit-radio-group__input:checked + .kit-radio-group__mark::after {
    opacity: 1;
    transform: scale(1);
  }

  .kit-radio-group__input:focus-visible + .kit-radio-group__mark {
    outline: var(--focus-ring);
    outline-offset: 1px;
  }

  /* Delegated-focus exception to the global ring rule, as in Checkbox:
   * the invisible input's own outline is never seen, so the drawn mark
   * mirrors the high-contrast widening of :focus-visible. */
  :global(:root.high-contrast) .kit-radio-group__input:focus-visible + .kit-radio-group__mark {
    outline-width: 3px;
    outline-offset: 2px;
  }

  @media (forced-colors: active) {
    .kit-radio-group__mark {
      forced-color-adjust: none;
      background: Canvas;
      border-color: ButtonText;
    }

    .kit-radio-group__option:hover
      .kit-radio-group__input:not(:disabled, [aria-disabled="true"])
      + .kit-radio-group__mark {
      border-color: Highlight;
    }

    .kit-radio-group__input:checked + .kit-radio-group__mark,
    .kit-radio-group__option:hover
      .kit-radio-group__input:checked:not(:disabled, [aria-disabled="true"])
      + .kit-radio-group__mark {
      background: SelectedItem;
      border-color: SelectedItem;
    }

    .kit-radio-group__input:checked + .kit-radio-group__mark::after {
      background: SelectedItemText;
    }

    .kit-radio-group:disabled,
    .kit-radio-group__option--disabled {
      opacity: 1;
    }

    .kit-radio-group:disabled .kit-radio-group__label,
    .kit-radio-group__option--disabled .kit-radio-group__label {
      color: GrayText;
    }

    .kit-radio-group:disabled .kit-radio-group__mark,
    .kit-radio-group__option--disabled .kit-radio-group__mark {
      border-color: GrayText;
    }

    .kit-radio-group:disabled .kit-radio-group__input:checked + .kit-radio-group__mark,
    .kit-radio-group__option--disabled .kit-radio-group__input:checked + .kit-radio-group__mark {
      background: GrayText;
      border-color: GrayText;
    }

    .kit-radio-group:disabled .kit-radio-group__input:checked + .kit-radio-group__mark::after,
    .kit-radio-group__option--disabled
      .kit-radio-group__input:checked
      + .kit-radio-group__mark::after {
      background: Canvas;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .kit-radio-group__mark,
    .kit-radio-group__mark::after {
      transition: none;
    }
  }

  .kit-radio-group__label {
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    min-width: 0;
  }
</style>
