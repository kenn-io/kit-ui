<script lang="ts">
  import DemoSection from "../DemoSection.svelte";
  import OwnCalendarDateField from "./OwnCalendarDateField.svelte";
</script>

<DemoSection
  title="One date with your own Calendar"
  description="The single-date composition an app writes around a bare Calendar: parse, accept only kind “date”, drive month and selected, commit on Enter. Its source is the example in the DatePhraseInput docs."
>
  <div class="host" data-testid="own-calendar-host">
    <OwnCalendarDateField />
  </div>
</DemoSection>

<style>
  .host {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 280px;
  }
</style>
