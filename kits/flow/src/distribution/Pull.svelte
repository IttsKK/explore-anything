<script lang="ts">
  import { draggable, type Point } from "@explore/kit-core";
  import type { Column, Layout } from "./layout.ts";

  /**
   * A recipient's column as a handle: drag it up or down to move money between it and
   * the other recipient; the arrow keys do the same in steps. The whole column takes the
   * press and moves with the pointer, from wherever it was pressed; the pill on the top of
   * its fill shows where the level is and that it can be pulled.
   */
  let {
    L,
    c,
    level,
    label,
    text,
    now,
    tone,
    move,
    end,
    nudge,
  }: {
    L: Layout;
    c: Column;
    /** The y of the top of its fill. */
    level: number;
    label: string;
    /** Both amounts, for a screen reader: "Ana $12, Ben $8". */
    text: string;
    /** Its share of the pool, 0–100. */
    now: number;
    tone: string;
    /** The level the learner wants, as a y. */
    move: (y: number) => void;
    end: () => void;
    nudge: (by: number) => void;
  } = $props();

  /** Where the pointer was pressed, relative to the level: the column moves with the hand, it doesn't jump to it. */
  let grab: number | undefined;
  let active = $state(false);
  const HIT = 44;
  const hw = $derived(Math.max(c.w, Math.min(HIT, c.w + 20)));
  const knob = $derived(Math.max(14, Math.min(30, c.w - 10)));

  function key(e: KeyboardEvent) {
    const by = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    nudge(by);
  }
</script>

<g
  class="pull t-{tone}"
  class:active
  role="slider"
  tabindex="0"
  aria-label="Money to {label}: drag the column up or down"
  aria-orientation="vertical"
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={Math.round(now)}
  aria-valuetext={text}
  use:draggable={{
    start: () => {
      grab = undefined;
      active = true;
    },
    move: (p: Point) => {
      grab ??= p.y - level;
      move(p.y - grab);
    },
    end: () => {
      grab = undefined;
      active = false;
      end();
    },
  }}
  onkeydown={key}
>
  <rect class="hit" x={c.cx - hw / 2} y={L.top - 12} width={hw} height={L.bottom - L.top + 12} />
  <rect class="ring" x={c.x - 3} y={L.top - 3} width={c.w + 6} height={L.bottom - L.top + 6} rx="8" />
  <g data-grip transform="translate({c.cx.toFixed(2)} {level.toFixed(2)})">
    <rect class="knob" x={-knob / 2} y="-5" width={knob} height="10" rx="5" />
    <line x1={-knob / 2 + 6} x2={knob / 2 - 6} y1="0" y2="0" />
  </g>
</g>

<style>
  .pull { outline: none; }
  .hit { fill: transparent; }
  .ring { fill: none; stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); opacity: 0; transition: opacity 140ms; pointer-events: none; }
  .pull:hover .ring, .pull.active .ring { opacity: 0.35; }
  .pull:focus-visible .ring { opacity: 1; }
  .knob { fill: var(--exa-surface); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); transition: stroke-width 120ms; }
  line { stroke: var(--exa-accent); stroke-width: var(--exa-stroke-1); stroke-linecap: round; }
  .pull:hover .knob, .pull:focus-visible .knob, .pull.active .knob { stroke-width: 3; }
</style>
