<script lang="ts">
  import { draggable, drawIn, fadeIn, fadeOut, land, type ComponentProps, type Point } from "@explore/kit-core";
  import { canvasMeasure } from "../chart/measure.ts";
  import { FONT } from "../chart/shapes.ts";
  import { atOfY, layoutSequence, markSpot, messagePath, messageWords, partOf, yOfAt, yOfTime } from "./layout.ts";
  import Message from "./Message.svelte";
  import { describeSequence, moveSummary, sequenceModel, timeText } from "./model.ts";
  import type { SequenceState } from "./spec.ts";
  import { Zoom } from "./zoom.svelte.ts";

  let { state: s, ctx }: ComponentProps<SequenceState, Record<string, never>> = $props();

  let w = $state(0);
  let h = $state(0);
  let fonts = $state(0);
  const measure = canvasMeasure();
  if (typeof document !== "undefined") document.fonts?.ready.then(() => fonts++);

  const model = $derived(sequenceModel(s));
  let published = "";
  $effect(() => {
    const json = JSON.stringify(model.values);
    if (json === published) return;
    published = json;
    ctx.publish(model.values);
  });

  // The axis fits the whole exchange and every mark; it zooms out at once and back in only when far too big.
  const zoom = new Zoom();
  $effect(() => zoom.set(Math.max(model.timing.total, ...s.marks.map((m) => m.time))));
  $effect(() => () => zoom.destroy());

  const L = $derived.by(() => {
    void fonts;
    if (w <= 0 || h <= 0) return undefined;
    return layoutSequence({ actors: s.actors, takes: s.messages.map((m) => m.takes), span: Math.max(0, zoom.span), w, h, measure });
  });

  const n = $derived(s.messages.length);
  const paths = $derived(L ? s.messages.map((m, i) => (L.x[m.from] !== undefined && L.x[m.to] !== undefined ? messagePath(L, i, m.from, m.to) : [])) : []);
  const spoken = $derived(
    s.messages.flatMap((m, i) => {
      const p = paths[i];
      if (!p?.length) return [];
      const at = messageWords(p, m.from === m.to);
      const w = measure(m.label, FONT.word, 600);
      return [{ x: at.anchor === "start" ? at.x : at.x - w, y: at.y, w }];
    }),
  );
  const now = $derived(L ? yOfAt(L, model.at) : 0);
  const clock = $derived(timeText(model.elapsed, s, Math.max(model.timing.total, zoom.span)));
  const clockW = $derived(Math.max(42, measure(clock, FONT.word, 650) + 16));
  const timed = $derived(model.timing.total > 0 || s.marks.length > 0);

  const live = $derived(ctx.isLive("at") && ctx.writable("at"));
  function move(p: Point) {
    if (!L) return;
    ctx.change({ at: Math.round(atOfY(L, p.y) * 100) / 100 });
  }
  const release = () => ctx.change({ at: s.at }, moveSummary(s, model));
  function key(e: KeyboardEvent) {
    const by = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const at = Math.max(0, Math.min(n, by > 0 ? Math.floor(model.at + 1e-6) + 1 : Math.ceil(model.at - 1e-6) - 1));
    ctx.change({ at }, moveSummary({ ...s, at }, sequenceModel({ ...s, at })));
  }

  const base = $derived(ctx.enterDelay);
</script>

{#snippet pill()}
  <rect class="pill" x="4" y={-11} width={clockW} height={22} rx="11" />
  <text x={4 + clockW / 2} dy="0.35em">{timed ? clock : `${Math.min(n, model.delivered + (model.at < n ? 1 : 0))} / ${n}`}</text>
{/snippet}

<div class="sequence" bind:clientWidth={w} bind:clientHeight={h}>
  {#if L}
    <svg viewBox="0 0 {w} {h}" role="img" aria-label={describeSequence(s, model)}>
      {#each L.actors as a, i (a.id)}
        {@const actor = s.actors.find((x) => x.id === a.id)}
        <g class="actor t-{actor?.tone ?? 'ink'}" data-part={a.id}>
          <line class="life" x1={a.x} x2={a.x} y1={12 + a.h} y2={L.bottom} use:drawIn={{ delay: base + 260 + i * 70, duration: 500 }} />
          <g use:land={{ delay: base + 120 + i * 70 }}>
            <rect class="box" x={a.x - a.w / 2} y={12 + L.head - a.h} width={a.w} height={a.h} rx="8" />
            {#each a.lines as line, j (j)}
              <text class="name" x={a.x} y={12 + L.head - a.h + 7 + (a.size + 3) * (j + 0.5)} dy="0.35em" style:font-size="{a.size}px">{line}</text>
            {/each}
          </g>
        </g>
      {/each}

      {#each s.marks as m, i (i)}
        {@const y = Math.min(L.bottom + 6, yOfTime(L, m.time))}
        {@const text = `${m.label} · ${timeText(m.time, s, Math.max(model.timing.total, zoom.span))}`}
        {@const spot = markSpot(L, paths, spoken, y, measure(text, FONT.word, 600))}
        <g class="mark t-{m.tone}" use:fadeIn={{ delay: base + 500 }} out:fadeOut>
          <line x1={L.left - 6} x2={L.right} y1={y} y2={y} />
          <text x={spot.x} y={spot.y} style:text-anchor={spot.anchor}>{text}</text>
        </g>
      {/each}

      {#each s.messages as m, i (m.id ?? i)}
        {@const part = partOf(L, i, model.at)}
        {#if part > 0 && L.x[m.from] !== undefined && L.x[m.to] !== undefined}
          <Message message={m} part_id={m.id ?? `m${i + 1}`} points={paths[i]!} {part} />
        {/if}
      {/each}

      <g use:fadeIn={{ delay: base + 600 }}>
      <g class="now" class:live transform="translate(0 {now.toFixed(2)})">
        <line x1={4 + clockW} x2={L.right} y1="0" y2="0" />
        {#if live}
          <g
            class="grip"
            role="slider"
            tabindex="0"
            aria-label="Playhead"
            aria-valuemin={0}
            aria-valuemax={n}
            aria-valuenow={model.at}
            aria-valuetext={moveSummary(s, model)}
            use:draggable={{ move, end: release }}
            onkeydown={key}
          >
            <rect class="hit" x={0} y={-14} width={L.right} height={28} />
            {@render pill()}
          </g>
        {:else}
          {@render pill()}
        {/if}
      </g>
      </g>
    </svg>
  {/if}
</div>

<style>
  .sequence { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
  text { font-family: var(--exa-f-ui); text-anchor: middle; pointer-events: none; }

  .box { fill: var(--exa-surface); stroke: var(--tone); stroke-width: var(--exa-stroke-2); }
  .t-muted .box { stroke: var(--exa-faint); }
  .name { font-size: 13px; font-weight: 600; fill: var(--exa-text); }
  .life { stroke: var(--exa-faint); stroke-width: var(--exa-stroke-1); stroke-dasharray: 3 4; }

  .mark line { stroke: var(--tone); stroke-width: var(--exa-stroke-1); stroke-dasharray: 6 5; opacity: 0.8; }
  .mark text { font-size: 12px; font-weight: 600; fill: var(--tone); font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }

  .now line { stroke: var(--exa-accent); stroke-width: var(--exa-stroke-1); opacity: 0.55; }
  .now .pill { fill: var(--exa-surface); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-1); }
  .now text { font-size: 12px; font-weight: 650; fill: var(--exa-accent); font-variant-numeric: tabular-nums; }
  .grip { cursor: ns-resize; outline: none; }
  .grip .hit { fill: transparent; }
  .grip:hover .pill, .grip:focus-visible .pill { stroke-width: var(--exa-stroke-2); }
  .grip:focus-visible .pill { stroke: var(--exa-accent); }
</style>
