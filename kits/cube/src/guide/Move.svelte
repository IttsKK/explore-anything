<script lang="ts">
  /** One turn as a picture: the front of the cube with the layer that moves filled in, and an arrow the way it goes. */
  interface Props { move: string }
  let { move }: Props = $props();

  type Way = "up" | "down" | "left" | "right" | "clock" | "anti";
  /** Which columns or rows move, and which way when the turn has no mark. */
  const LAYER: Record<string, { cols?: number[]; rows?: number[]; way: Way; back?: boolean }> = {
    R: { cols: [2], way: "up" }, L: { cols: [0], way: "down" }, M: { cols: [1], way: "down" }, r: { cols: [1, 2], way: "up" }, l: { cols: [0, 1], way: "down" }, x: { cols: [0, 1, 2], way: "up" },
    U: { rows: [0], way: "left" }, D: { rows: [2], way: "right" }, E: { rows: [1], way: "right" }, u: { rows: [0, 1], way: "left" }, d: { rows: [1, 2], way: "right" }, y: { rows: [0, 1, 2], way: "left" },
    F: { way: "clock" }, f: { way: "clock" }, S: { way: "clock", back: true }, z: { way: "clock" }, B: { way: "anti", back: true }, b: { way: "anti", back: true },
  };
  const FLIP: Record<Way, Way> = { up: "down", down: "up", left: "right", right: "left", clock: "anti", anti: "clock" };
  const l = $derived(LAYER[move[0]!]!);
  const way = $derived(move.endsWith("'") ? FLIP[l.way] : l.way);
  const twice = $derived(move.endsWith("2"));
  const on = (r: number, c: number) => (l.cols ? l.cols.includes(c) : l.rows ? l.rows.includes(r) : !l.back);
  const at = $derived(l.cols ? [5 + 11 * (l.cols[0]! + l.cols.at(-1)!) / 2, 16] : l.rows ? [16, 5 + 11 * (l.rows[0]! + l.rows.at(-1)!) / 2] : [16, 16]);
  const turn = { up: 0, right: 90, down: 180, left: 270 };
</script>

<svg viewBox="0 0 32 32" aria-hidden="true">
  {#each [0, 1, 2] as r (r)}{#each [0, 1, 2] as c (c)}<rect class:on={on(r, c)} x={0.5 + c * 11} y={0.5 + r * 11} width="9" height="9" rx="2" />{/each}{/each}
  {#if way === "clock" || way === "anti"}
    <path transform={way === "anti" ? "translate(32 0) scale(-1 1)" : undefined} d="M7.5 20.5A9.6 9.6 0 1 1 24.3 20.8M26.6 13.6L24.6 21.4L17 19.6" />
    {#if twice}<circle cx="16" cy="16" r="2.4" />{/if}
  {:else}
    <path transform="translate({at[0]} {at[1]}) rotate({turn[way]})" d={twice ? "M0 15V-13M-5.5 -8L0 -14L5.5 -8M-5.5 0L0 -6L5.5 0" : "M0 15V-13M-6 -7.5L0 -14L6 -7.5"} />
  {/if}
</svg>

<style>
  svg { width: 100%; height: 100%; display: block; overflow: visible; }
  rect { fill: var(--cell); }
  /* The layer that moves; a turn at the back lights nothing in front. */
  rect.on { fill: var(--moves); }
  path { fill: none; stroke: var(--arrow); stroke-width: 3.6; stroke-linecap: round; stroke-linejoin: round; }
  circle { fill: var(--arrow); }
</style>
