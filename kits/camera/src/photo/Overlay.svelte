<script lang="ts">
  import { fadeIn } from "@explore/kit-core";
  import { Glide } from "@explore/kit-core/ui";
  import type { Box, Placed } from "./project.ts";

  /**
   * What sits on top of the picture, in the UI's colours: the AF bracket on what's
   * in focus, and, when focus can be set, a tap target on each subject.
   */
  let {
    W,
    H,
    bracket,
    targets,
    tappable,
    delay,
    onfocus,
    names,
  }: {
    W: number;
    H: number;
    bracket: (Box & { id: string }) | undefined;
    targets: { at: Placed; box: Box }[];
    tappable: boolean;
    delay: number;
    onfocus: (id: string, keyboard: boolean) => void;
    names: Record<string, string>;
  } = $props();

  // The bracket glides from subject to subject; its first appearance lands in place.
  const glide = new Glide(420);
  let shown = false;
  $effect(() => {
    if (!bracket) return;
    glide.to({ l: bracket.l, t: bracket.t, r: bracket.r, b: bracket.b }, shown);
    shown = true;
  });
  $effect(() => () => glide.destroy());
  const b = $derived(glide.current);
  const corner = (x: number, y: number, dx: number, dy: number, len: number) => `M${x + dx * len} ${y}L${x} ${y}L${x} ${y + dy * len}`;
  const brackets = (q: Box) => {
    const len = Math.max(5, Math.min(10, (q.r - q.l) * 0.28));
    return corner(q.l, q.t, 1, 1, len) + corner(q.r, q.t, -1, 1, len) + corner(q.l, q.b, 1, -1, len) + corner(q.r, q.b, -1, -1, len);
  };

  let hover = $state<string | undefined>(undefined);
  const hovered = $derived(targets.find((t) => t.at.id === hover));
  const preview = (t: { at: Placed; box: Box }): Box => {
    const side = Math.max(22, Math.min(0.12 * W, (t.box.r - t.box.l) * 0.7));
    const cx = (t.box.l + t.box.r) / 2;
    const cy = Math.min(Math.max((t.box.t + t.box.b) / 2, side / 2 + 6), H - side / 2 - 6);
    return { l: cx - side / 2, t: cy - side / 2, r: cx + side / 2, b: cy + side / 2 };
  };

  // Arrow keys step focus nearer or farther, through the subjects in the picture.
  const order = $derived([...targets].sort((a, c) => a.at.distance - c.at.distance));
  function key(e: KeyboardEvent, id: string) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onfocus(id, true);
      return;
    }
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = order.findIndex((t) => t.at.id === id);
    const next = order[Math.max(0, Math.min(order.length - 1, i + step))];
    if (!next || next.at.id === id) return;
    (e.currentTarget as SVGElement).parentElement?.querySelector<SVGElement>(`[data-subject="${next.at.id}"]`)?.focus();
    onfocus(next.at.id, true);
  }
</script>

<svg class="overlay" viewBox="0 0 {W} {H}" width={W} height={H}>
  {#if tappable}
    {#each targets as t (t.at.id)}
      <rect
        class="hit"
        data-subject={t.at.id}
        x={t.box.l}
        y={t.box.t}
        width={t.box.r - t.box.l}
        height={t.box.b - t.box.t}
        role="button"
        tabindex="0"
        aria-label="Focus on the {names[t.at.id]}"
        onclick={() => onfocus(t.at.id, false)}
        onkeydown={(e) => key(e, t.at.id)}
        onpointerenter={() => (hover = t.at.id)}
        onpointerleave={() => (hover = undefined)}
        onfocus={() => (hover = t.at.id)}
        onblur={() => (hover = undefined)}
      />
    {/each}
    {#if hovered && hovered.at.id !== bracket?.id}
      <path class="preview" d={brackets(preview(hovered))} />
    {/if}
  {/if}
  {#if bracket && b.l !== undefined && b.t !== undefined && b.r !== undefined && b.b !== undefined}
    <g use:fadeIn={{ delay }}>
      <path class="bracket" d={brackets({ l: b.l, t: b.t, r: b.r, b: b.b })} />
    </g>
  {/if}
</svg>

<style>
  .overlay { position: absolute; left: 0; top: 0; display: block; overflow: hidden; }
  .hit { fill: transparent; cursor: pointer; outline: none; }
  .bracket { fill: none; stroke: var(--exa-ok); stroke-width: var(--exa-stroke-2); stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 1.5px var(--exa-deep)); }
  .preview { fill: none; stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); stroke-dasharray: 3 4; stroke-linecap: round; pointer-events: none; filter: drop-shadow(0 0 1.5px var(--exa-deep)); }
</style>
