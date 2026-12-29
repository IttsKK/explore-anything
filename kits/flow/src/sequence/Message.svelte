<script lang="ts">
  import { fadeIn, fadeOut } from "@explore/kit-core";
  import { arrowHead, length, pointAt, slice, toPath, type Pt } from "../chart/geometry.ts";
  import { messageWords } from "./layout.ts";
  import type { SequenceMessage } from "./spec.ts";

  interface Props {
    message: SequenceMessage;
    /** Its id, for beats. */
    part_id: string;
    points: Pt[];
    /** How much of it has travelled, 0–1: 1 is delivered. */
    part: number;
  }
  let { message: m, part_id, points, part }: Props = $props();

  const total = $derived(length(points));
  const drawn = $derived(part >= 1 ? points : slice(points, 0, total * part));
  const tip = $derived(pointAt(points, total * part));
  const self = $derived(m.from === m.to);
  const words = $derived(messageWords(points, self));
  const deg = (r: number) => ((r * 180) / Math.PI).toFixed(1);
</script>

<g class="message t-{m.tone}" data-part={part_id} class:flying={part < 1} class:reply={m.style === "reply"} use:fadeIn={{ duration: 160 }} out:fadeOut>
  <path class="line" d={toPath(drawn)} />
  {#if part >= 1}
    <path class="head" d={arrowHead(points)} />
  {:else}
    <g class="packet" transform="translate({tip.x.toFixed(2)} {tip.y.toFixed(2)}) rotate({deg(tip.angle)})">
      <rect class="glow" x="-14" y="-9.5" width="28" height="19" rx="9.5" />
      <rect class="mark" x="-9.5" y="-5.5" width="19" height="11" rx="5.5" />
      <circle class="spark" cx="4.5" r="1.8" />
    </g>
  {/if}
  <text class="words" x={words.x.toFixed(1)} y={words.y.toFixed(1)} style:text-anchor={words.anchor}>{m.label}</text>
</g>

<style>
  /* In flight a message is live, so accent; a second-kind (accent-2) message keeps its own colour, so a reply reads as a reply from send to land. */
  .message { --line: color-mix(in srgb, var(--tone) 70%, var(--exa-stock)); --fly: var(--exa-accent); }
  .message.t-accent-2 { --fly: var(--exa-accent-2); }
  .message.flying { --line: var(--fly); }
  .line { fill: none; stroke: var(--line); stroke-width: var(--exa-stroke-2); stroke-linecap: round; stroke-linejoin: round; transition: stroke 0.3s var(--exa-ease); }
  .reply .line { stroke-dasharray: 5 5; }
  .head { fill: var(--line); stroke: var(--line); stroke-width: 1; stroke-linejoin: round; }
  .packet .glow { fill: var(--fly); opacity: 0.22; filter: blur(3px); }
  .packet .mark { fill: var(--fly); }
  .packet .spark { fill: var(--exa-surface); opacity: 0.85; }
  .words {
    font-family: var(--exa-f-ui);
    font-size: 12px;
    font-weight: 600;
    fill: var(--exa-body);
    paint-order: stroke;
    stroke: var(--exa-stock);
    stroke-width: 4px;
    stroke-linejoin: round;
    pointer-events: none;
    transition: fill 0.3s var(--exa-ease);
  }
  .flying .words { fill: var(--fly); }
</style>
