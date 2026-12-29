<script lang="ts">
  import type { LessonSummary } from "@explore/protocol";
  import Glyph from "./Glyph.svelte";

  /**
   * A lesson's picture on a grid card: its visual as the learner left it, with
   * how far they got along the bottom. A lesson without one (saved before
   * thumbnails, or one that won't draw) gets a quiet tile with its initial.
   * `dim`: a picture taken in the light theme, on a dark home (until the lesson is seen dark).
   */
  let { lesson, src, dim = false, onbroken }: { lesson: LessonSummary; src: string | undefined; dim?: boolean; onbroken: () => void } = $props();

  const initial = $derived([...lesson.title.trim()][0]?.toLocaleUpperCase() ?? "");
  const share = $derived(lesson.figures || lesson.finished || !lesson.lastActive ? 0 : Math.min(1, Math.max(0.06, (lesson.at - 0.5) / lesson.steps)));
  let loaded = $state(false);
</script>

<span class="thumb" class:picture={src && loaded} class:dim>
  {#if src}
    <img {src} alt="" decoding="async" draggable="false" onload={() => (loaded = true)} onerror={onbroken} />
  {/if}
  {#if !src || !loaded}<span class="tile" class:under={!!src} aria-hidden="true">{initial}</span>{/if}
  {#if lesson.finished}<span class="done" title="Finished"><Glyph name="check" size={12} /></span>{/if}
  {#if share > 0}<span class="bar" aria-hidden="true"><i style:width="{share * 100}%"></i></span>{/if}
</span>

<style>
  .thumb { position: relative; display: block; aspect-ratio: 16 / 10; border-radius: 12px; overflow: hidden; background: var(--exa-stock); isolation: isolate; container-type: inline-size; }
  /* A hairline over the picture, so a white or dark visual keeps its edge on the page. */
  .thumb::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--exa-rule); pointer-events: none; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.25s var(--exa-ease); }
  .picture img { opacity: 1; }
  .dim img { filter: brightness(0.72) contrast(0.9); }
  .tile {
    position: absolute; inset: 0; display: grid; place-items: center; font-size: clamp(22px, 15cqw, 32px); font-weight: 650; letter-spacing: -0.02em;
    color: var(--exa-faint); user-select: none;
  }
  .tile.under { z-index: -1; }
  .done {
    position: absolute; left: 8px; bottom: 8px; width: 20px; height: 20px; display: grid; place-items: center; border-radius: 50%;
    background: var(--exa-ok); color: #fff; box-shadow: 0 1px 3px color-mix(in srgb, var(--exa-ink) 20%, transparent);
  }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: color-mix(in srgb, var(--exa-ink) 10%, transparent); }
  .bar i { display: block; height: 100%; background: var(--exa-accent); border-radius: 0 2px 2px 0; }
  @media (prefers-reduced-motion: reduce) { img { transition: none; } }
</style>
