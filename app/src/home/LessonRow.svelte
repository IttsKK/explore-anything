<script lang="ts">
  import { progressOf } from "@explore/engine";
  import type { LessonSummary } from "@explore/protocol";
  import type { HomeState } from "./home.svelte.ts";
  import MoreButton from "./MoreButton.svelte";
  import Ring from "./Ring.svelte";
  import { when } from "./when.ts";

  /**
   * One lesson in the list: open it, or (when you're on the row, and there's
   * room) copy the prompt to edit it with your agent. Everything else is in "…".
   */
  let { lesson, home, narrow }: { lesson: LessonSummary; home: HomeState; narrow: boolean } = $props();

  const meta = $derived([progressOf(lesson), lesson.chapters.length > 1 ? `${lesson.chapters.length} chapters` : "", when(lesson.lastActive ?? lesson.updatedAt)].filter(Boolean).join(" · "));
</script>

<div class="row" class:quick={lesson.quick} class:menu={home.menu?.lesson.id === lesson.id}>
  <button class="open" onclick={() => home.open(lesson.id)} title={lesson.title}>
    <Ring {lesson} />
    <span class="text">
      <span class="title">{lesson.title}</span>
      <span class="meta num">{meta}</span>
    </span>
  </button>
  <div class="actions">
    {#if !narrow}<button class="edit" onclick={() => home.copyPrompt(lesson)} title="Copies a prompt that reopens this lesson in your agent">Edit with your agent</button>{/if}
    <MoreButton {lesson} {home} />
  </div>
</div>

<style>
  .row { position: relative; display: flex; align-items: center; gap: 4px; border-radius: 12px; transition: background 0.15s; }
  .row:hover, .row:focus-within, .row.menu { background: var(--exa-hover); }
  .open {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 9px 6px 9px 10px; border: 0; border-radius: 12px; background: none;
    text-align: left; cursor: pointer;
  }
  /* Focus rings the whole row, not just the part that opens it. */
  .open:focus-visible { outline: none; }
  .row:has(.open:focus-visible) { box-shadow: inset 0 0 0 2px var(--exa-accent); }
  .text { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .title { font-size: 14px; font-weight: 650; letter-spacing: -0.005em; color: var(--exa-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { font-size: 12.5px; color: var(--exa-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quick .title { font-weight: 600; color: var(--exa-body); }
  .actions { flex: none; display: flex; align-items: center; gap: 2px; padding-right: 6px; }
  .edit {
    height: 30px; padding: 0 10px; border: 0; border-radius: 9px; background: none; font-size: 12.5px; font-weight: 650; color: var(--exa-accent);
    cursor: pointer; white-space: nowrap; transition: background 0.15s, opacity 0.15s;
  }
  .edit:hover { background: var(--exa-accent-soft); }
  .edit:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .edit:active { transform: scale(0.97); }
  /* At rest a row is its lesson: its actions wait until you're on it (touch screens always show them). */
  .actions :global(.more), .edit { opacity: 0; }
  .row:hover .actions > :global(*), .row:focus-within .actions > :global(*), .row.menu .actions > :global(*) { opacity: 1; }
  @media (hover: none) { .actions :global(.more) { opacity: 1; } }
</style>
