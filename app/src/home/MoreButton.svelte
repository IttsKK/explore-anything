<script lang="ts">
  import type { LessonSummary } from "@explore/protocol";
  import Glyph from "./Glyph.svelte";
  import type { HomeState } from "./home.svelte.ts";

  /** The "…" that opens a lesson's menu (edit with your agent, delete). Always in the tab order; shown on hover elsewhere. */
  let { lesson, home }: { lesson: LessonSummary; home: HomeState } = $props();
  let button: HTMLButtonElement;
  const open = $derived(home.menu?.lesson.id === lesson.id);
</script>

<button
  bind:this={button}
  class="more"
  class:open
  aria-label="More for “{lesson.title}”"
  title="More"
  aria-haspopup="menu"
  aria-expanded={open}
  onclick={(e) => {
    e.stopPropagation();
    home.menu = open ? undefined : { lesson, anchor: button };
  }}><Glyph name="more" size={16} /></button
>

<style>
  .more {
    width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: 9px; background: none; color: var(--exa-muted);
    cursor: pointer; transition: background 0.15s, color 0.15s, opacity 0.15s;
  }
  .more:hover, .more.open { background: var(--exa-hover); color: var(--exa-text); }
  .more:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .more:active { transform: scale(0.94); }
</style>
