<script lang="ts">
  import { Button, FormField, TextInput, type FieldState } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let email = $state<FieldState>({
    id: "form-field-demo-email",
    label: "Work email",
    value: "name@",
    error: "Enter a complete email address.",
  });
  let inputCallbacks = $state(0);
  let blurCallbacks = $state(0);

  let argValues = $state(["--port", "8080"]);
  const args = $derived<FieldState>({
    id: "form-field-demo-args",
    label: "Arguments",
    value: "",
    error: argValues.some((value) => value === "")
      ? "Fill in or remove empty arguments."
      : undefined,
  });

  let branch = $state("feat/layout");
  const branchError = $derived(
    branch.includes(" ") ? "Branch names cannot contain spaces." : undefined,
  );

  function updateEmail(value: string) {
    inputCallbacks += 1;
    email = { ...email, value, error: undefined };
  }
</script>

<DemoSection
  title="FormField"
  description="A persistent label and accessible error message around the shared large TextInput control. Applications own validation and field state."
  code={`<FormField field={email} type="email" required oninput={updateEmail} />`}
>
  <div class="form-field-demo">
    <FormField
      field={email}
      type="email"
      required
      autocomplete="email"
      oninput={updateEmail}
      onblur={() => (blurCallbacks += 1)}
    />
    <div class="form-field-demo__readout" aria-live="polite">
      <span data-testid="auth-field-value">{email.value}</span>
      <span data-testid="auth-input-callbacks">{inputCallbacks}</span>
      <span data-testid="auth-blur-callbacks">{blurCallbacks}</span>
    </div>
  </div>
</DemoSection>

<DemoSection
  title="Scalar props and hint"
  description="Pass label, bind:value, hint, and error directly without constructing a FieldState object. Scalar fields default to the dense md input size and generate a stable id automatically."
  code={`<FormField
  label="Branch"
  bind:value={branch}
  hint="Lowercase letters, digits, and slashes."
  error={branchError}
/>`}
>
  <div class="form-field-demo" data-testid="form-field-scalar-demo">
    <FormField
      label="Branch"
      bind:value={branch}
      hint="Lowercase letters, digits, and slashes."
      error={branchError}
    />
    <div class="form-field-demo__readout" aria-live="polite">
      <span data-testid="scalar-field-value">{branch}</span>
    </div>
  </div>
</DemoSection>

<DemoSection
  title="Label action and own controls"
  description="An action snippet puts a control that acts on the whole field at the end of the label's line. A children snippet replaces the text input with the field's own controls; the label names the group and the error describes it."
  code={`<FormField field={args}>
  {#snippet action()}
    <Button size="sm" label="Add argument" onclick={() => values.push("")} />
  {/snippet}
  {#each values as value, index (index)}
    <TextInput id={index === 0 ? args.id : undefined} {value} block ariaLabel="Argument {index + 1}" />
  {/each}
</FormField>`}
>
  <div class="form-field-demo" data-testid="form-field-action-demo">
    <FormField field={args}>
      {#snippet action()}
        <Button size="sm" label="Add argument" onclick={() => argValues.push("")} />
      {/snippet}
      {#each argValues as value, index (index)}
        <TextInput
          id={index === 0 ? args.id : undefined}
          {value}
          block
          ariaLabel="Argument {index + 1}"
          oninput={(next) => (argValues[index] = next)}
        />
      {/each}
    </FormField>
  </div>
</DemoSection>

<style>
  .form-field-demo {
    width: min(100%, 420px);
  }

  .form-field-demo__readout {
    display: none;
  }
</style>
