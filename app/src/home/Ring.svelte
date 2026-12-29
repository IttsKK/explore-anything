<script lang="ts">
  import type { LessonSummary } from "@explore/protocol";
  import Glyph from "./Glyph.svelte";

  /** How far into a lesson the learner got, at a glance: a ring that fills, a check once finished. */
  let { lesson }: { lesson: LessonSummary } = $props();

  const R = 10;
  const C = 2 * Math.PI * R;
  const share = $derived(lesson.lastActive ? Math.min(1, Math.max(0.08, (lesson.at - 0.5) / lesson.steps)) : 0);
</script>

{#if lesson.finished}
  <span class="mark done"><Glyph name="check" size={14} /></span>
{:else if lesson.figures}
  <span class="mark figures" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
{:else}
  <svg class="mark" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
    <circle class="track" cx="14" cy="14" r={R} />
    {#if share > 0}<circle class="fill" cx="14" cy="14" r={R} stroke-dasharray="{share * C} {C}" transform="rotate(-90 14 14)" />{/if}
  </svg>
{/if}

<style>
  .mark { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; }
  .track { fill: none; stroke: var(--exa-rule); stroke-width: 3; }
  .fill { fill: none; stroke: var(--exa-accent); stroke-width: 3; stroke-linecap: round; transition: stroke-dasharray 0.4s var(--exa-ease-out); }
  .done { background: var(--exa-ok-soft); color: var(--exa-ok); }
  .figures { background: var(--exa-accent-soft); grid-template-columns: 5px 5px; grid-template-rows: 5px 5px; gap: 2px; place-content: center; }
  .figures i { display: block; width: 5px; height: 5px; border-radius: 1.5px; background: var(--exa-accent); }
</style>
