<script lang="ts">
  import type { Detail } from "./details.ts";

  /**
   * The parts of a drawing to explore: a row of names, and under it the open one's words.
   * Every detail's words share one spot, so the drawing above never jumps when one opens:
   * the spot is as tall as the longest. With none open it says what to do.
   */
  let {
    details,
    open,
    compact = false,
    ontoggle,
    onpoint,
    height = $bindable(0),
  }: {
    details: Detail[];
    open: number;
    /** One scrolling row of names and no words here: the view floats the open part's words over the drawing. */
    compact?: boolean;
    ontoggle: (i: number) => void;
    onpoint: (i: number) => void;
    height?: number;
  } = $props();
  const uid = `exa-detail-${Math.random().toString(36).slice(2, 8)}`;
  const current = $derived(details[open]);

  function key(e: KeyboardEvent, i: number) {
    if (e.key === "Escape" && open === i) {
      e.preventDefault();
      ontoggle(i);
    }
  }
</script>

<div class="details" class:compact bind:clientHeight={height}>
  <div class="chips" role="group" aria-label="Parts of the drawing to explore">
    {#each details as d, i (d.title)}
      <button
        type="button"
        class="chip exa-hit"
        class:on={open === i}
        aria-pressed={open === i}
        aria-controls={uid}
        onclick={() => ontoggle(i)}
        onkeydown={(e) => key(e, i)}
        onpointerenter={() => onpoint(i)}
        onpointerleave={() => onpoint(-1)}
        onfocus={() => onpoint(i)}
        onblur={() => onpoint(-1)}>{d.title}</button
      >
    {/each}
  </div>
  <!-- All the words sit in one cell, so it's as tall as the longest and nothing moves on a tap. -->
  {#if !compact}<div class="panel" aria-hidden="true">
    <p class="hint" class:shown={!current}>Tap a part of the drawing, or a name above, to see what it does.</p>
    {#each details as d, i (d.title)}
      <p class="card" class:shown={open === i}><strong>{d.title}.</strong> {d.text}</p>
    {/each}
  </div>{/if}
  <p class="sr" id={uid} aria-live="polite">{current ? `${current.title}. ${current.text}` : ""}</p>
</div>

<style>
  .details { padding: 4px 16px 6px; display: flex; flex-direction: column; gap: 8px; }
  .chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
  /* Compact: one row that scrolls sideways, edge to edge, rather than wrapping into the drawing's room. */
  .compact { padding: 4px 0 6px; }
  .compact .chips { flex-wrap: nowrap; justify-content: safe center; overflow-x: auto; padding: 0 16px; scrollbar-width: none; }
  .compact .chips::-webkit-scrollbar { display: none; }
  .chip { flex: none; }
  .chip {
    height: 26px; padding: 0 11px; border-radius: 13px; cursor: pointer;
    border: 1px solid var(--exa-rule); background: var(--exa-raised); color: var(--exa-muted);
    font: 500 12px var(--exa-f-ui); white-space: nowrap;
    transition: color 0.2s var(--exa-ease), background 0.2s var(--exa-ease), border-color 0.2s var(--exa-ease);
  }
  .chip:hover { color: var(--exa-text); border-color: color-mix(in srgb, var(--exa-accent) 40%, var(--exa-rule)); }
  .chip.on { color: var(--exa-accent); background: var(--exa-accent-soft); border-color: color-mix(in srgb, var(--exa-accent) 45%, var(--exa-rule)); font-weight: 600; }
  .chip:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--exa-accent); }
  .panel { display: grid; max-width: 560px; width: 100%; margin: 0 auto; }
  .panel > p {
    grid-area: 1 / 1; margin: 0; font-size: 13px; line-height: 18px; color: var(--exa-text); text-wrap: pretty;
    visibility: hidden; opacity: 0; transition: opacity 0.2s var(--exa-ease), visibility 0s linear 0.2s;
  }
  .panel > p.shown { visibility: visible; opacity: 1; transition: opacity 0.2s var(--exa-ease); }
  .hint { color: var(--exa-muted) !important; text-align: center; align-self: center; }
  .card strong { color: var(--exa-accent); font-weight: 600; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; margin: 0; }
  @media (prefers-reduced-motion: reduce) { .panel > p, .chip { transition: none; } }
</style>
