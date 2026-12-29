<script lang="ts">
  import { samplesFor, slotNow, slotSizers } from "../lesson/present.ts";
  import Slot from "../lesson/Slot.svelte";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";

  /**
   * A figure's notes: the live remark that holds now, on the figure's panel just under
   * the drawing, sized for its longest so the figure never moves when it changes.
   */
  let { rt }: { rt: WorkspaceRuntime } = $props();
  const step = $derived(rt.builtFor ? rt.workspace.steps[rt.builtFor] : undefined);
  const samples = $derived(step ? samplesFor(step, rt.entry, rt.model) : []);
  const sizers = $derived(step ? slotSizers(step, samples, rt.model) : []);
</script>

{#if step?.notes.length}
  <div class="note">
    {#key `${step.id}:${step.revision}`}<Slot shown={slotNow(rt, step)} {sizers} scope={rt.shown} model={rt.model} />{/key}
  </div>
{/if}

<style>
  .note { flex: none; padding-top: 8px; }
  /* A card on the figure's panel, in the same quiet look as a lesson's note. */
  .note :global(.callout:not(.ok):not(.warn)) { background: var(--exa-surface); }
</style>
