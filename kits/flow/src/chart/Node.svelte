<script lang="ts">
  import { fadeIn, land, minHit, shrink } from "@explore/kit-core";
  import { Icon } from "@explore/kit-core/ui";
  import { ICON_PX, ICON_ROW, type NodeBox, type Placed } from "./shapes.ts";
  import type { ChartNode } from "./spec.ts";

  interface Props {
    node: ChartNode;
    at: Placed;
    box: NodeBox;
    s: number;
    /** 0–1: a token arriving or passing through. */
    glow: number;
    /** The tone of the token lighting it, if it's a warning or a success. */
    glowTone: string | undefined;
    lit: boolean;
    up: boolean;
    value: string | undefined;
    clickable: boolean;
    toggle: () => void;
    delay: number;
    wordDelay: number;
  }
  let { node, at, box, s, glow, glowTone, lit, up, value, clickable, toggle, delay, wordDelay }: Props = $props();

  const hw = $derived(box.w / 2);
  const hh = $derived(box.h / 2);
  const cap = 5;
  const outline = $derived.by(() => {
    switch (node.shape) {
      case "diamond":
        return `M0 ${-hh}L${hw} 0L0 ${hh}L${-hw} 0Z`;
      case "store":
        return `M${-hw} ${-hh + cap}L${-hw} ${hh - cap}A${hw} ${cap} 0 0 0 ${hw} ${hh - cap}L${hw} ${-hh + cap}A${hw} ${cap} 0 0 0 ${-hw} ${-hh + cap}Z`;
      default: {
        const r = node.shape === "box" ? 10 : node.shape === "circle" ? hw : hh;
        return `M${-hw + r} ${-hh}H${hw - r}A${r} ${r} 0 0 1 ${hw} ${-hh + r}V${hh - r}A${r} ${r} 0 0 1 ${hw - r} ${hh}H${-hw + r}A${r} ${r} 0 0 1 ${-hw} ${hh - r}V${-hh + r}A${r} ${r} 0 0 1 ${-hw + r} ${-hh}Z`;
      }
    }
  });
  // Words stack in the middle: the icon, label lines, then the sub-label, then the value.
  const rows = $derived([...(box.icon && node.icon ? [{ t: node.icon, k: "icon" }] : []), ...box.lines.map((t) => ({ t, k: "label" })), ...(box.sub ? [{ t: node.sub!, k: "sub" }] : []), ...(box.value && value !== undefined ? [{ t: value, k: "value" }] : [])]);
  const heights: Record<string, number> = { icon: ICON_ROW, label: 16, sub: 14, value: 17 };
  const total = $derived(rows.reduce((h, r) => h + heights[r.k]!, 0));
  const shift = $derived(node.shape === "store" ? cap / 2 : 0);
  const rowY = (i: number) => -total / 2 + shift + rows.slice(0, i).reduce((h, r) => h + heights[r.k]!, 0) + heights[rows[i]!.k]! / 2;
  const glowColour = $derived.by(() => {
    const tone = glowTone === "warn" || glowTone === "ok" ? glowTone : node.tone === "warn" || node.tone === "ok" ? node.tone : "accent";
    return `var(--exa-${tone})`;
  });
  const lift = $derived(Math.max(glow, lit ? 1 : 0));

  function key(e: KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  }
</script>

<g class="node t-{node.tone}" class:down={!up} transform="translate({at.x.toFixed(2)} {at.y.toFixed(2)}) scale({s.toFixed(4)})" style:--glow={glowColour}>
  <g class="leave" data-part={node.id} out:shrink>
    <g use:land={{ delay }}>
      <path class="halo" class:on={lit} d={outline} data-halo />
      <path class="halo live" d={outline} style:opacity={(glow * 0.18).toFixed(3)} />
      <path class="body" class:lit={lift > 0.5} d={outline} style:--mix="{Math.round(lift * 100)}%" />
      {#if node.shape === "store"}<path class="rim" d="M{-hw} {-hh + cap}A{hw} {cap} 0 0 0 {hw} {-hh + cap}" />{/if}
      <g use:fadeIn={{ delay: wordDelay }}>
        {#each rows as r, i (r.k + i)}
          {#if r.k === "icon"}
            <g class="icon"><Icon name={r.t} x={0} y={rowY(i) - 1} size={ICON_PX} /></g>
          {:else}
            <text class={r.k} y={rowY(i)} dy="0.35em">{r.t}</text>
          {/if}
        {/each}
      </g>
      {#if clickable}
        <g
          class="handle"
          transform="translate({hw - 4} {-hh + 4})"
          role="button"
          tabindex="0"
          aria-label="{up ? 'Take down' : 'Bring back'} {node.label}"
          onclick={toggle}
          onkeydown={key}
        >
          <circle class="hit" use:minHit={11} />
          <circle class="ring" r="6.5" />
          <circle class="dot" r={up ? 2.5 : 0} />
        </g>
      {/if}
    </g>
  </g>
</g>

<style>
  .leave { transform-box: fill-box; transform-origin: center; }

  /* Restrained by default: a hairline in the node's tone over a faint tint of it, so the
     words carry the box. Lit (or a token passing) turns the line and tint toward the glow
     colour and thickens it one step; the halo is a soft, unblurred ring, not a bloom. */
  .body {
    fill: color-mix(in srgb, var(--glow) calc(var(--mix) * 0.12), color-mix(in srgb, var(--tone) 4%, var(--exa-surface)));
    stroke: color-mix(in srgb, var(--glow) var(--mix), color-mix(in srgb, var(--tone) 72%, var(--exa-surface)));
    stroke-width: 1.5px;
    stroke-linejoin: round;
    transition: opacity 0.3s var(--exa-ease), stroke-width 0.25s var(--exa-ease);
  }
  .body.lit { stroke-width: var(--exa-stroke-2); }
  .t-muted .body { stroke: color-mix(in srgb, var(--glow) var(--mix), var(--exa-faint)); fill: color-mix(in srgb, var(--glow) calc(var(--mix) * 0.12), var(--exa-surface)); }
  .rim { fill: none; stroke: color-mix(in srgb, var(--glow) var(--mix), var(--tone)); stroke-width: var(--exa-stroke-1); opacity: 0.5; }
  .halo { fill: none; stroke: var(--glow); stroke-width: 7px; stroke-linejoin: round; opacity: 0; pointer-events: none; }
  .halo:not(.live) { transition: opacity 0.35s var(--exa-ease); }
  .halo.on { opacity: 0.16; }
  .down .body { stroke-dasharray: 5 4; opacity: 0.55; }
  .down text { opacity: 0.55; }

  text { font-family: var(--exa-f-ui); text-anchor: middle; pointer-events: none; }
  .label { font-size: 13px; font-weight: 600; fill: var(--exa-text); }
  .t-muted .label { fill: var(--exa-body); }
  .icon { color: var(--tone); }
  .t-muted .icon { color: var(--exa-muted); }
  .down .icon { opacity: 0.55; }
  .sub { font-size: 11.5px; font-weight: 500; fill: var(--exa-muted); }
  .value { font-family: var(--exa-f-num); font-variant-numeric: tabular-nums; font-size: 12.5px; font-weight: 650; fill: var(--tone); }
  .t-ink .value, .t-muted .value { fill: var(--exa-accent); }

  .handle { cursor: pointer; outline: none; }
  .handle .hit { fill: transparent; }
  .handle .ring { fill: var(--exa-surface); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); transition: r 0.15s var(--exa-ease), stroke-width 0.15s; }
  .handle .dot { fill: var(--exa-accent); transition: r 0.2s var(--exa-ease); }
  .down .handle .ring { stroke: var(--exa-warn); }
  .handle:hover .ring, .handle:focus-visible .ring { r: 7.5; stroke-width: var(--exa-stroke); }
</style>
