<script lang="ts">
  import type { Cube, Face } from "../model/cube.ts";
  import { TILE } from "../stage/palette.ts";

  /** A small still cube, from the same corner as the big one: the top, the front and the right side. */
  let { cube }: { cube: Cube } = $props();

  const IN = 0.07;
  const flat = (x: number, y: number, z: number) => `${((x - z) * 0.866).toFixed(2)},${(-y - (6 - x - z) * 0.5).toFixed(2)}`;
  /** A square's four corners: where it starts, and the two ways it runs. */
  function square(i: number): string {
    const [side, r, c] = [(i / 9) | 0, ((i % 9) / 3) | 0, i % 3];
    const p = (a: number, b: number) => (side === 0 ? flat(c + a, 3, r + b) : side === 1 ? flat(3, 3 - r - b, 3 - c - a) : flat(c + a, 3 - r - b, 3));
    return [p(IN, IN), p(1 - IN, IN), p(1 - IN, 1 - IN), p(IN, 1 - IN)].join(" ");
  }
  const SQUARES = Array.from({ length: 27 }, (_, i) => square(i));
</script>

<svg viewBox="-2.75 -6.15 5.5 6.3" aria-hidden="true">
  {#each SQUARES as d, i (i)}<polygon points={d} class:none={cube[i] === "?"} style:fill={cube[i] === "?" ? undefined : TILE[cube[i] as Face]} />{/each}
</svg>

<style>
  svg { display: block; width: 100%; height: 100%; overflow: visible; }
  polygon { stroke: var(--exa-rule); stroke-width: 0.03; stroke-linejoin: round; }
  .none { fill: color-mix(in srgb, var(--exa-text) 13%, var(--exa-raised)); stroke: none; }
</style>
