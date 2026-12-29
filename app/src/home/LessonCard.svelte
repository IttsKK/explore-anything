<script lang="ts">
  import { progressOf } from "@explore/engine";
  import type { LessonSummary } from "@explore/protocol";
  import type { HomeState } from "./home.svelte.ts";
  import MoreButton from "./MoreButton.svelte";
  import Thumb from "./Thumb.svelte";
  import { pictureFor } from "./thumbs.ts";
  import { when } from "./when.ts";

  /** One lesson in the grid: its picture, title, how far you got and when. Click to open it; "…" for the rest. */
  let { lesson, home }: { lesson: LessonSummary; home: HomeState } = $props();
  const picture = $derived(pictureFor(home.thumbs[lesson.id], home.theme));
  const meta = $derived(`${progressOf(lesson).replace(/ · .*/, "")} · ${when(lesson.lastActive ?? lesson.updatedAt)}`);
</script>

<div class="card" class:menu={home.menu?.lesson.id === lesson.id}>
  <button class="open" onclick={() => home.open(lesson.id)} title={lesson.title}>
    <Thumb {lesson} src={picture?.src} dim={home.theme === "dark" && picture?.theme === "light"} onbroken={() => picture && home.thumbBroken(lesson.id, picture.theme)} />
    <span class="title">{lesson.title}</span>
    <span class="meta num">{meta}</span>
  </button>
  <span class="more"><MoreButton {lesson} {home} /></span>
</div>

<style>
  .card { position: relative; min-width: 0; }
  .open {
    width: 100%; display: grid; gap: 0; padding: 0 0 4px; border: 0; background: none; text-align: left; cursor: pointer; border-radius: 14px;
    color: var(--exa-text);
  }
  .open :global(.thumb) { margin-bottom: 9px; transition: transform 0.2s var(--exa-ease), box-shadow 0.2s var(--exa-ease); }
  .open:hover :global(.thumb) { transform: translateY(-2px); box-shadow: var(--exa-shadow); }
  .open:active :global(.thumb) { transform: translateY(0) scale(0.99); box-shadow: none; }
  .open:focus-visible { outline: none; }
  .open:focus-visible :global(.thumb) { box-shadow: 0 0 0 2px var(--exa-surface), 0 0 0 4px var(--exa-accent); }
  /* Two lines of title at most, then the meta line: cards in a row stay level. */
  .title {
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere;
    padding: 0 2px; font-size: 13.5px; font-weight: 650; line-height: 1.3; letter-spacing: -0.005em;
  }
  .meta { padding: 3px 2px 0; font-size: 12px; color: var(--exa-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* "…" sits on the picture's corner, on a chip so it reads over any visual. Hover or focus shows it; touch always does. */
  .more { position: absolute; top: 6px; right: 6px; border-radius: 10px; background: var(--exa-raised); box-shadow: 0 1px 3px color-mix(in srgb, var(--exa-ink) 18%, transparent); opacity: 0; transition: opacity 0.15s, transform 0.2s var(--exa-ease); }
  .card:hover .more, .card:focus-within .more, .card.menu .more { opacity: 1; }
  .card:hover .more { transform: translateY(-2px); }
  @media (hover: none) { .more { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .open :global(.thumb), .more { transition: none; } }
</style>
