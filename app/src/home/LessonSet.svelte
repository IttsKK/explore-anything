<script lang="ts">
  import type { LessonSummary } from "@explore/protocol";
  import type { HomeState } from "./home.svelte.ts";
  import LessonCard from "./LessonCard.svelte";
  import LessonRow from "./LessonRow.svelte";

  /** Some lessons, as cards in a grid or rows in a list, as the learner chose (`rows`: always rows). */
  let { lessons, home, narrow, rows = false }: { lessons: LessonSummary[]; home: HomeState; narrow: boolean; rows?: boolean } = $props();
</script>

{#if rows || home.settings.homeView === "list"}
  <div class="list">
    {#each lessons as lesson (lesson.id)}<LessonRow {lesson} {home} {narrow} />{/each}
  </div>
{:else}
  <div class="grid">
    {#each lessons as lesson (lesson.id)}<LessonCard {lesson} {home} />{/each}
  </div>
{/if}

<style>
  .list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; padding: 4px; border-radius: var(--exa-radius-lg); background: var(--exa-stock); }
  /* As many columns as fit at ~180px or more; two at the narrowest window. */
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(176px, calc(50% - 7px)), 1fr)); gap: 18px 14px; }
</style>
