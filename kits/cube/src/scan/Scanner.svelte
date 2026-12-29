<script lang="ts">
  import { onMount } from "svelte";
  import type { Cube, Face } from "../model/cube.ts";
  import { OVER_VIDEO, TILE } from "../stage/palette.ts";
  import { lost, words, type Words } from "./coach.ts";
  import { at } from "./grid.ts";
  import { Reader, type Wish } from "./reader.ts";
  import type { Reading } from "./solve.ts";
  import type { Tape } from "./tape.svelte.ts";
  import { Outline } from "./outline.svelte.ts";

  /**
   * The camera, with the cube outlined and what it can read drawn on it, and an arrow round it for which way to turn it next.
   * Pictures are read here and never sent; the last minute stays in memory in case the learner wants
   * to save it.
   */
  interface Props {
    /** The last minute of it, for the learner to save if it goes wrong. */
    tape: Tape;
    onsee(now: Seen): void;
    ondone(reading: Reading, sure: boolean): void;
    onfail(why: "none" | "denied" | "busy"): void;
  }
  export interface Seen { sides: Partial<Record<Face, { squares: Cube; done: boolean }>>; front?: Face; wish: Wish; words: Words }
  let { tape, onsee, ondone, onfail }: Props = $props();

  let video: HTMLVideoElement;
  let cw = $state(1);
  let ch = $state(1);
  /** The picture's own size. */
  let size = $state({ w: 1280, h: 720 });
  let flash = $state(0);
  let live = $state(false);
  let gone = false;
  const drawn = new Outline();
  /** The side to bring round, when it's known which that is. */
  let wanted = $state<Face | undefined>();

  /** What's read: the part of the picture that shows, though not all of a very wide one. */
  const crop = $derived.by(() => {
    const k = Math.min(size.w / cw, size.h / ch);
    const [w, h] = [cw * k, ch * k];
    const [cutW, cutH] = [Math.min(w, h * 1.5), Math.min(h, w * 1.5)];
    return { w: cutW, h: cutH, x: (size.w - cutW) / 2, y: (size.h - cutH) / 2 };
  });
  const SHORT = 400;
  const scale = $derived(Math.min(crop.w, crop.h) / SHORT);
  const put = (map: number[], x: number, y: number) => { const p = at(map, x, y); return `${(crop.x + p[0] * scale).toFixed(1)} ${(crop.y + p[1] * scale).toFixed(1)}`; };
  /** A square on a side, its corners rounded. */
  function tile(map: number[], x: number, y: number, r: number, soft: number): string {
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]] as [number, number][];
    return c.map(([u, v], i) => { const [a, b] = c[(i + 1) % 4]!; const [p, q] = [u + (a - u) * soft, v + (b - v) * soft]; const [s, t] = [u + (a - u) * (1 - soft), v + (b - v) * (1 - soft)]; const [m, n] = c[(i + 2) % 4]!; return `${i ? "L" : "M"}${put(map, x + p, y + q)}L${put(map, x + s, y + t)}Q${put(map, x + a, y + b)} ${put(map, x + a + (m - a) * soft, y + b + (n - b) * soft)}`; }).join("") + "Z";
  }
  const px = ([x, y]: [number, number]) => `${(crop.x + x * scale).toFixed(1)} ${(crop.y + y * scale).toFixed(1)}`;
  const path = (points: [number, number][]) => `M${points.map(px).join("L")}`;

  /** Forgets every side read so far, with the camera still on. */
  export function restart(): void { again(); }
  let again = () => {};

  onMount(() => {
    let stream: MediaStream | undefined;
    let timer = 0;
    let reader = new Reader();
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d", { willReadFrequently: true })!;
    /** Words change when what would help has been the same for a moment, so they can be read. */
    let said: Words = words({ do: "show" });
    let wish: Wish = { do: "show" };
    let next = { title: "", since: 0 };
    let saidAt = 0;
    let blind = performance.now();
    let begun = false;
    again = () => {
      reader = new Reader();
      [wish, begun, blind] = [{ do: "show" }, false, performance.now()];
      drawn.clear();
      said = words(wish);
      tape.note({ restarted: true });
      onsee({ sides: {}, wish, words: said });
    };

    const tick = () => {
      if (gone) return;
      const began = performance.now();
      if (video.readyState >= 2 && video.videoWidth) {
        if (video.videoWidth !== size.w || video.videoHeight !== size.h) size = { w: video.videoWidth, h: video.videoHeight };
        const [w, h] = [Math.round(crop.w / scale), Math.round(crop.h / scale)];
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        pen.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
        const pic = pen.getImageData(0, 0, w, h);
        const look = reader.look(pic, began);
        tape.add(video, crop, { sides: look.shown.map(({ flat, face, done }) => ({ ...flat, face, done })), wish: look.wish });
        const seen = drawn.follow(look, began, wish.do === "turn");
        const sides = reader.soFar();
        if (look.took.length) { flash++; begun = true; tape.note({ took: look.took, sides }); }
        if (seen) blind = began;
        const mean = began - blind > 2600 && look.wish.do !== "wait" ? lost(pic, begun) : words(look.wish);
        if (next.title !== mean.title) next = { title: mean.title, since: began };
        // Long enough on screen to be read, unless something has really happened.
        const settled = began - next.since > 500 && began - saidAt > 1400;
        if (look.took.length || mean.title === said.title || settled) { if (mean.title !== said.title) saidAt = began; said = mean; wish = look.wish; }
        wanted = look.wish.do === "turn" ? look.wish.way.to : undefined;
        onsee({ sides, ...(look.front && { front: look.front }), wish, words: said });
        if (look.reading) {
          gone = true; stop();
          tape.note({ reading: look.reading.cube, unsure: look.reading.unsure, cost: Math.round(look.reading.cost), sure: look.sure });
          ondone(look.reading, Boolean(look.sure));
          return;
        }
      }
      // Room to breathe between looks, so the picture stays smooth.
      timer = window.setTimeout(tick, Math.max(16, 60 - (performance.now() - began)));
    };
    const stop = () => { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };

    onsee({ sides: {}, wish, words: said });
    if (!navigator.mediaDevices?.getUserMedia) { onfail("none"); return; }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } }).then(async (s) => {
      if (gone) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      // Unplugged, or taken by another app.
      s.getVideoTracks()[0]?.addEventListener("ended", () => { if (!gone) onfail("busy"); });
      video.srcObject = s;
      await video.play().catch(() => undefined);
      live = true;
      blind = performance.now() + 2500;
      tick();
    }, (e: DOMException) => { if (!gone) onfail(e.name === "NotFoundError" || e.name === "OverconstrainedError" ? "none" : e.name === "NotReadableError" ? "busy" : "denied"); });
    return () => { gone = true; stop(); };
  });
</script>

<!-- Mirrored, like a mirror: moving left moves left. -->
<div class="camera" class:live style={OVER_VIDEO} bind:clientWidth={cw} bind:clientHeight={ch}>
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} playsinline muted></video>
  <svg viewBox="0 0 {size.w} {size.h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g class="cube" class:away={drawn.away}>
      {#each drawn.sides as s (s.id)}<path class="edge" class:hid={!s.shows} d={tile(s.map, 0, 0, 1.5, 0.04)} />{/each}
      {#each drawn.sides as s (s.id)}
        <g class="flat" class:hid={!s.shows} class:done={s.done}>
          <path class="line" d={tile(s.map, 0, 0, 1.5, 0.04)} />
          {#each s.names as name, i (i)}
            {#if name}<path class="dot" d={tile(s.map, (i % 3) - 1, Math.floor(i / 3) - 1, 0.17, 0.3)} style="fill: {TILE[name]}" />{/if}
          {/each}
        </g>
      {/each}
    </g>
    {#if drawn.arrow}
      {@const a = drawn.arrow}
      <g class="turn" style="--w: {(a.size * scale * 0.3).toFixed(1)}">
        {#each ["under", "over"] as c (c)}<g class={c}><path class="way" pathLength="1" d={path(a.line)} /><path class="head" d="{path(a.head)}Z" /></g>{/each}
        {#if wanted}<circle class="from" cx={crop.x + a.line[0]![0] * scale} cy={crop.y + a.line[0]![1] * scale} r={a.size * scale * 0.42} style="fill: {TILE[wanted]}" />{/if}
      </g>
    {/if}
  </svg>
  {#key flash}{#if flash}<span class="flash"></span>{/if}{/key}
  {#if !live}<span class="wait">Starting the camera…</span>{/if}
</div>

<style>
  .camera { position: absolute; inset: 0; overflow: hidden; border-radius: 16px; background: var(--dark); }
  video, svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: scaleX(-1); }
  video { object-fit: cover; opacity: 0; transition: opacity 0.4s var(--exa-ease); }
  .live video { opacity: 1; }
  path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .cube { transition: opacity 0.3s var(--exa-ease); animation: come 0.25s var(--exa-ease-out); }
  .flat, .edge { transition: opacity 0.25s var(--exa-ease); }
  .cube.away, .hid { opacity: 0; }
  .edge { stroke: var(--edge); stroke-width: 6; }
  .line { stroke: var(--clear); stroke-width: 2.5; transition: stroke 0.3s var(--exa-ease); }
  .done .line { stroke: var(--got); stroke-width: 4; }
  /* The colour it reads on each square, so a wrong one is plain to see. */
  .dot { stroke: var(--clear); stroke-width: 2; }
  /* Sized with the cube, so not in screen pixels like the rest. */
  .turn { animation: come 0.3s var(--exa-ease-out); }
  .way, .head, .from { vector-effect: none; stroke: var(--clear); }
  .way { stroke-width: calc(var(--w) * 1px); stroke-dasharray: 1; animation: along 1.9s infinite var(--exa-ease); }
  .head { fill: var(--clear); stroke-width: calc(var(--w) * 0.5px); animation: land 1.9s infinite var(--exa-ease); }
  .under .way, .under .head { stroke: var(--shade); }
  .under .way { stroke-width: calc(var(--w) * 1px + var(--w) * 0.5px); }
  .under .head { fill: none; stroke-width: calc(var(--w) * 1px); }
  .from { stroke-width: calc(var(--w) * 0.45px); }
  .flash { position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 5px var(--got); opacity: 0; animation: flash 0.7s var(--exa-ease-out); pointer-events: none; }
  @keyframes come { from { opacity: 0; } }
  @keyframes along { 0% { stroke-dashoffset: 1; } 45%, 100% { stroke-dashoffset: 0; } }
  @keyframes land { 0%, 28% { opacity: 0; } 45%, 100% { opacity: 1; } }
  @keyframes flash { from { opacity: 1; } }
  .wait { position: absolute; inset: 0; display: grid; place-items: center; color: var(--clear); font-size: 13px; }
  @media (prefers-reduced-motion: reduce) { .flash, .cube, .turn, .way, .head { animation: none; } }
</style>
